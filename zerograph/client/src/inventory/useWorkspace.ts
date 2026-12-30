import { invoke } from "./request";
import { workspaceAction, type Plan } from "./operations";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useLocation } from "react-router-dom";
import { workspaceRoute } from "./routes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useOrganization";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  newId,
  currentYear,
  today,
  itemSchema,
  type Item,
  yearOf,
  years,
} from "./model";
import { backupText, restoreText } from "./backup";
import { demoYear, sample } from "./sample";

const storeKey = "zerograph.inventory.v1";
const localSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(80),
  rows: z.array(itemSchema),
});
type Local = z.infer<typeof localSchema>;
const registry = z.object({
  selected: z.string(),
  spaces: z.array(localSchema),
  revision: z.number(),
});
type Registry = z.infer<typeof registry>;

// A demo can be opened explicitly without making its rows the starting
// inventory. Keep edits in older demo-only browser stores accessible at /demo.
function selectLocal(registry: Registry): Registry {
  if (registry.selected !== "demo") return registry;
  const existing = registry.spaces.find((space) => space.id === "browser");
  if (existing) return { ...registry, selected: existing.id };
  const blank: Local = { id: "browser", name: "My inventory", rows: [] };
  return {
    ...registry,
    selected: blank.id,
    spaces: [...registry.spaces, blank],
  };
}

function read(): Registry {
  const raw = localStorage.getItem(storeKey);
  return selectLocal(
    raw
      ? registry.parse(JSON.parse(raw))
      : {
          selected: "demo",
          spaces: [{ id: "demo", name: "Verdant Labs", rows: sample() }],
          revision: 0,
        },
  );
}

function fromDb(row: Tables<"emissions_records">): Item {
  return itemSchema.parse({
    id: row.id,
    date: row.reporting_period_start,
    end: row.reporting_period_end,
    site: row.facility_location ?? "",
    note: row.notes ?? "",
    quantity: row.activity_data,
    kg: row.co2e_kg,
    status: row.status,
    updated: row.updated_at ?? undefined,
    factor: {
      key: row.sub_category ?? "legacy",
      label: row.source || row.category,
      scope: row.scope,
      category: row.category,
      unit: row.activity_unit,
      rate: row.emission_factor,
      source: row.emission_factor_source ?? "Unspecified",
    },
  });
}
async function fetchRows(orgId: string, signal: AbortSignal) {
  const rows: Item[] = [];
  let total = 0;
  do {
    const { data, error, count } = await supabase
      .from("emissions_records")
      .select("*", { count: "exact" })
      .eq("org_id", orgId)
      .neq("status", "rejected")
      .order("id")
      .range(rows.length, rows.length + 499)
      .abortSignal(signal);
    if (
      error ||
      count == null ||
      !data ||
      data.some((r) => r.org_id !== orgId) ||
      (!data.length && rows.length < count)
    )
      throw Error("Failed to load the complete inventory.");
    total = count;
    rows.push(...data.map(fromDb));
  } while (rows.length < total);
  if (
    rows.length !== total ||
    new Set(rows.map((row) => row.id)).size !== total
  )
    throw Error("Data changed during loading.");
  return rows;
}
function fields(item: Item) {
  return {
    category: item.factor.category,
    sub_category: item.factor.key,
    source: item.factor.label,
    scope: item.factor.scope,
    activity_data: item.quantity,
    activity_unit: item.factor.unit,
    co2e_kg: item.kg,
    emission_factor: item.factor.rate,
    emission_factor_source: item.factor.source,
    facility_location: item.site,
    notes: item.note,
    reporting_period_start: item.date,
    reporting_period_end: item.end || item.date,
    reporting_year: yearOf(item.date),
  };
}
const broken =
  "Browser storage is unavailable or the inventory cannot be read. Check storage permissions. No data was overwritten.";
export function useWorkspace() {
  const { user, loading: authLoading, signOut } = useAuth();
  const {
    organization,
    organizations,
    selectOrganization,
    membership,
    loading: orgLoading,
    error: orgError,
    verificationRequired,
    refetch,
  } = useOrganization();
  const [problem, setProblem] = useState("");
  const [local, setLocal] = useState<Registry | null>(() => {
    try {
      return read();
    } catch {
      return null;
    }
  });
  const [privateMode, setPrivateMode] = useState(false);
  // Opening a public demo must never change the selected customer workspace.
  const { pathname, search, state } = useLocation();
  const { demo: inDemo, page, link } = workspaceRoute(pathname);
  const cloud = !!user && !privateMode && !inDemo;
  const org =
    user &&
    membership?.user_id === user.id &&
    membership.org_id === organization?.id
      ? organization
      : null;
  const canView =
    !cloud ||
    (!!org && !!membership?.permissions?.includes("can_view_emissions"));
  const writer =
    !!org &&
    (membership?.org_role === "admin" || membership?.org_role === "editor");
  const access = useQuery({
    queryKey: ["access-plan", user?.id, org?.id],
    enabled: cloud && !!org && canView,
    retry: 1,
    gcTime: 0,
    refetchInterval: 120000,
    queryFn: async () => {
      const plan = await workspaceAction<Plan>("plan", org.id);
      // After a renewal, check the provider before showing an expired plan.
      // A cached, paid period remains usable when the provider is unavailable.
      if (
        membership?.org_role === "admin" &&
        plan.cadence &&
        (plan.state === "expired" ||
          !plan.checked ||
          Date.now() - Date.parse(plan.checked) > 12 * 3600_000)
      ) {
        const sync = await invoke("business-billing", {
          body: { action: "status", org: org.id },
        });
        if (!sync.error && sync.data?.state !== "unavailable")
          return workspaceAction<Plan>("plan", org.id);
      }
      return plan;
    },
  });
  const canEdit =
    !cloud ||
    (canView &&
      writer &&
      !!access.data &&
      !access.isError &&
      access.data.state !== "expired" &&
      membership.permissions.includes("can_edit_emissions"));
  const canExport =
    !cloud ||
    (canView &&
      writer &&
      membership.permissions.includes("can_generate_reports"));
  async function verifyExport() {
    if (!cloud) return;
    if (!canExport || !org) throw Error("Access unavailable");
    const { data, error } = await supabase.rpc("has_permission", {
      _user_id: user.id,
      _org_id: org.id,
      _permission: "can_generate_reports",
    });
    if (error || data !== true) {
      await refetch();
      throw Error("Report access could not be verified.");
    }
  }
  async function join(ticket: string) {
    const { data, error } = await supabase.rpc("team_join", {
      ticket: ticket.trim(),
    });
    if (error || !data)
      throw Error(
        "Check the invitation code and sign in with the invited email. Codes expire after 48 hours.",
      );
    selectOrganization(data);
    setPrivateMode(false);
    setChoice(undefined);
    await refetch();
  }
  const key = ["inventory", user?.id, org?.id];
  const client = useQueryClient();
  const inventory = useQuery({
    queryKey: key,
    enabled: cloud && !!org && canView,
    queryFn: ({ signal }) => fetchRows(org.id, signal),
    gcTime: 0,
    networkMode: "always",
    retry: 1,
  });
  const browser = local?.spaces.find(
    (space) => space.id === (inDemo ? "demo" : local.selected),
  );
  const id = cloud ? (org?.id ?? "missing") : browser?.id;
  const demo = id === "demo";
  const rows = cloud
    ? canView && !inventory.isError
      ? (inventory.data ?? [])
      : []
    : (browser?.rows ?? []);
  const [choice, setChoice] = useState<{ id: string; year: number }>();
  const newest = rows.reduce((y, r) => Math.max(y, yearOf(r.date)), 0);
  const input = page === "/calculator" ? state?.electricity : undefined;
  const estimate =
    Number.isFinite(input?.quantity) &&
    input.quantity > 0 &&
    input.quantity <= 1e12 &&
    years().includes(input.year)
      ? { year: Number(input.year), quantity: Number(input.quantity) }
      : undefined;
  const requestedYear =
    page === "/calculator" ? Number(new URLSearchParams(search).get("year")) : 0;
  const defaultYear = years().includes(requestedYear)
    ? requestedYear
    : demo ? demoYear : newest || currentYear();
  const year =
    choice?.id === id && choice
      ? choice.year
      : (estimate?.year ?? defaultYear);
  const availableYears = [
    ...new Set([...years(), ...rows.map((r) => yearOf(r.date))]),
  ].sort((a, b) => b - a);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === storeKey || e.key === null)
        setProblem(
          "The inventory changed in another tab. Reload before continuing.",
        );
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  function commit(next: Registry) {
    try {
      if (
        (localStorage.getItem(storeKey) ? read().revision : 0) !==
        local.revision
      )
        throw Error();
      const change = { ...next, revision: local.revision + 1 };
      localStorage.setItem(storeKey, JSON.stringify(change));
      setLocal(change);
    } catch {
      throw Error(
        "Changes could not be saved. Check available browser storage and reload to see changes from other tabs.",
      );
    }
  }
  function select(next: string) {
    const target = organizations.find((o) => o.id === next);
    if (target) selectOrganization(next);
    else commit({ ...local, selected: next });
    setPrivateMode(!target);
    setChoice(undefined);
  }
  async function create(name: string, online = false) {
    if (!name.trim()) throw Error("Enter a workspace name.");
    if (online) {
      if (!user || org || verificationRequired || orgError)
        throw Error("Sign in to create your organization.");
      const { error } = await supabase
        .from("organizations")
        .insert({ name: name.trim() });
      if (error)
        throw Error(
          "Organization could not be created. Check your account and try again.",
        );
      selectOrganization(undefined);
      await refetch();
      setPrivateMode(false);
    } else {
      const space = localSchema.parse({ name, rows: [], id: newId() });
      commit({
        ...local,
        spaces: [...local.spaces, space],
        selected: space.id,
      });
      setPrivateMode(true);
    }
    setChoice(undefined);
  }
  function update(space: Local) {
    commit({
      ...local,
      spaces: local.spaces.map((s) => (s.id === space.id ? space : s)),
    });
  }
  function backup() {
    if (demo || cloud) return;
    const blob = new Blob([backupText(browser.name, browser.rows)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download =
      "ZeroGraph-backup-" + today() + ".json";
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function restore(text: string) {
    if (cloud) throw Error("Choose a local workspace first.");
    const recovered = restoreText(text);
    const space = {
      ...recovered,
      id: newId(),
      name: recovered.name.slice(0, 69) + " (restored)",
    };
    commit({ ...local, spaces: [...local.spaces, space], selected: space.id });
    setPrivateMode(true);
    setChoice(undefined);
  }
  function removeLocal() {
    if (cloud) throw Error("Select a browser workspace first.");
    if (demo) update({ ...browser, rows: sample() });
    else
      commit(
        selectLocal({
          ...local,
          selected: "demo",
          spaces: local.spaces.filter((s) => s.id !== id),
        }),
      );
    setChoice(undefined);
  }
  async function save(batch: Item[], existing?: Item, remove = false) {
    if (!canEdit || (existing && existing.status !== "draft"))
      throw Error("Only editable drafts can be changed.");
    if (!cloud) {
      update({
        ...browser,
        rows: [...batch, ...rows.filter((row) => row.id !== existing?.id)],
      });
    } else {
      if (!org || (existing && !rows.some((r) => r.id === existing.id)))
        throw Error("Select the correct organization first.");
      if (existing) {
        const mutation = remove
          ? supabase.from("emissions_records").delete()
          : supabase.from("emissions_records").update(fields(batch[0]));
        let query = mutation
          .eq("org_id", org.id)
          .eq("status", "draft")
          .eq("id", existing.id);
        if (existing.updated) query = query.eq("updated_at", existing.updated);
        const { error } = await query.select("id").single();
        if (error)
          throw Error(
            "Could not change this draft. Reload to check permissions and more recent edits.",
          );
      } else {
        const { error } = await supabase.from("emissions_records").insert(
          batch.map((item) => ({
            ...fields(item),
            id: item.id,
            org_id: org.id,
            created_by: user.id,
            status: "draft" as const,
          })),
        );
        if (error)
          throw Error(
            "Save failed. Check your connection and organization permissions.",
          );
      }
      await client.invalidateQueries({ queryKey: key });
    }
    setChoice({ id, year: batch.length ? yearOf(batch[0].date) : year });
  }
  return {
    id,
    year,
    estimate,
    link,
    organizations,
    years: availableYears,
    setYear: (year: number) => setChoice({ id, year }),
    rows,
    demo,
    cloud,
    user,
    signOut,
    name: cloud ? org?.name : browser?.name,
    spaces: local?.spaces ?? [],
    select,
    create,
    backup,
    restore,
    removeLocal,
    save,
    access: cloud ? access.data : undefined,
    accessError: cloud && access.isError,
    canEdit,
    canExport,
    verifyExport,
    role: cloud ? membership?.org_role : undefined,
    join,
    verificationRequired: cloud && verificationRequired,
    needsOrg: cloud && !org,
    loading:
      authLoading ||
      (cloud &&
        (orgLoading ||
          (!!org && canView && (inventory.isLoading || access.isLoading)))),
    problem:
      problem ||
      (cloud && orgError
        ? "Could not verify organization membership. Check your account and reload."
        : !cloud && !browser
          ? broken
          : cloud && org && !canView
            ? "You need permission to view emissions."
            : cloud && org && inventory.isError
              ? "The complete inventory could not be loaded. Check your connection and access."
              : ""),
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
