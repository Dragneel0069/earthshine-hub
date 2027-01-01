import { workspaceAction, type Plan } from "./operations";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { workspaceRoute } from "./routes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useOrganization";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  currentYear,
  itemSchema,
  type Item,
  yearOf,
  years,
} from "./model";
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
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const { page, link } = workspaceRoute(pathname);
  const cloud = !!user;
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
    queryFn: () => workspaceAction<Plan>("plan", org.id),
  });
  const subscribed = !access.isError && (access.data?.state === "active" || access.data?.state === "ending");
  const canEdit =
    cloud && subscribed &&
    (canView &&
      writer &&
      membership.permissions.includes("can_edit_emissions"));
  const canExport =
    cloud && subscribed &&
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
    setChoice(undefined);
    await refetch();
  }
  const key = ["inventory", user?.id, org?.id];
  const client = useQueryClient();
  const inventory = useQuery({
    queryKey: key,
    enabled: cloud && !!org && canView && subscribed,
    queryFn: ({ signal }) => fetchRows(org.id, signal),
    gcTime: 0,
    networkMode: "always",
    retry: 1,
  });
  const id = org?.id ?? "missing";
  const rows = subscribed && canView && !inventory.isError ? (inventory.data ?? []) : [];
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
  const year = years().includes(requestedYear)
    ? requestedYear
    : estimate?.year ?? (choice?.id === id ? choice?.year : undefined) ??
      (newest || currentYear());
  const availableYears = [
    ...new Set([...years(), ...rows.map((r) => yearOf(r.date))]),
  ].sort((a, b) => b - a);

  function select(next: string) {
    if (!organizations.some((organization) => organization.id === next))
      throw Error("Select an organization you belong to.");
    selectOrganization(next);
    setChoice(undefined);
  }
  async function create(name: string) {
    if (!name.trim()) throw Error("Enter a workspace name.");
    if (!user || authLoading || orgLoading || org || verificationRequired || orgError)
      throw Error("Verify your sign-in to create your organization.");
    const { error } = await supabase
      .from("organizations")
      .insert({ name: name.trim() });
    if (error) throw Error("Organization could not be created. Check your account and try again.");
    selectOrganization(undefined);
    await refetch();
    setChoice(undefined);
  }
  async function save(batch: Item[], existing?: Item, remove = false) {
    if (!canEdit || !cloud || (existing && existing.status !== "draft"))
      throw Error("Only editable drafts can be changed.");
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
    setChoice({ id, year: batch.length ? yearOf(batch[0].date) : year });
  }
  return {
    id,
    year,
    estimate,
    link,
    organizations,
    years: availableYears,
    setYear: (year: number) => {
      setChoice({ id, year });
      if (page === "/calculator") {
        const params = new URLSearchParams(search);
        params.set("year", String(year));
        navigate({ pathname, search: params.toString() }, { replace: true, state });
      }
    },
    rows,
    demo: false,
    cloud,
    user,
    signOut,
    name: org?.name,
    select,
    create,
    save,
    access: cloud ? access.data : undefined,
    accessError: cloud && access.isError,
    canEdit,
    canExport,
    subscribed,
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
    problem: cloud && orgError
      ? "Could not verify organization membership. Check your account and reload."
      : cloud && org && !canView
        ? "You need permission to view emissions."
        : cloud && org && inventory.isError
          ? "The complete inventory could not be loaded. Check your connection and access."
          : "",
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
