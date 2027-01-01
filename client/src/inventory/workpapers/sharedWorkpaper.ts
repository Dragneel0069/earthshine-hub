import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { Workspace } from "../useWorkspace";

export async function sharedWorkpaper(
  workspace: Workspace,
  name: string,
  operation: "load" | "save",
  payload?: Json,
  revision?: number | null,
): Promise<{ revision: number; draft: unknown } | null> {
  const { data, error } = await supabase.rpc("report_workpaper", {
    workspace: workspace.id,
    financial_year: workspace.year,
    workpaper: name,
    operation,
    ...(operation === "save" ? { payload, expected_revision: revision } : {}),
  });
  if (error) throw Error(error.message);
  if (data === null) return null;
  if (typeof data !== "object" || Array.isArray(data) || typeof data.revision !== "number" ||
      !Number.isSafeInteger(data.revision) || data.revision < 1 || !("draft" in data)) {
    throw Error("The workspace returned an invalid shared draft.");
  }
  return { revision: data.revision, draft: data.draft };
}
