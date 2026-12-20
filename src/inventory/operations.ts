import { supabase, accountsEnabled } from "@/integrations/supabase/client";
export type Fields = Record<string, string | boolean | number>;
export type Plan = {
  state: "trial" | "expired" | "active" | "ending";
  until: string | null;
  checked: string | null;
  cadence: string | null;
  reminder?: string;
};
export type Ticket = {
  id: string;
  created: string;
  email: string;
  customer: string;
  company: string;
  topic: string;
  body: string;
  phase: string;
  actor: string | null;
  reply: string | null;
};
export type Receipt = {
  payment_id: string;
  amount: number;
  refunded: number;
  issued: string;
  provider_invoice: string | null;
};
export type Archive = {
  id: string;
  fy: number;
  saved: string;
  run_date: string;
  kind: string;
  activities: number;
};
export type Settings = {
  rules?: { schedule: boolean; reminder: boolean };
  plan: Plan;
  receipts: Receipt[];
  copies: Archive[];
};
export async function call<T>(
  name:
    | "zg_workspace"
    | "zg_operations"
    | "zg_contact"
    | "zg_count"
    | "zg_owner_profile",
  args: Record<string, unknown>,
): Promise<T> {
  if (!accountsEnabled) throw Error("Cloud connection required.");
  const { data, error } = await supabase.rpc(name as never, args as never);
  if (error)
    throw Error(
      error.code === "42501"
        ? "You don’t have access. Check your sign-in and role."
        : error.code === "P0001"
          ? error.message
          : "Unable to complete the request. Please retry.",
    );
  return data as T;
}
export const ownerProfile = () =>
  call<{ name: string; email: string } | null>("zg_owner_profile", {});

export const workspaceAction = <T>(
  op: string,
  o: string | null,
  params: Fields = {},
) => call<T>("zg_workspace", { op, o, params });
export function countView(kind: string) {
  if (
    accountsEnabled &&
    navigator.doNotTrack !== "1" &&
    !location.hostname.match(/^(localhost|127\.0\.0\.1)$/)
  )
    void call("zg_count", { kind }).catch(() => undefined);
}
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
export const dateInIndia = (day: string) =>
  day
    ? new Date(day).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
