import { useState } from "react";
import { toast } from "sonner";
import type { Workspace } from "../useWorkspace";

export function useWorkpaper<T>(
  workspace: Workspace,
  name: string,
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
  initial: () => T,
) {
  const key = JSON.stringify(["zerograph-workpaper-v1", workspace.user?.id || "browser", workspace.id, workspace.year, name]);
  const [state, set] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return initial();
      const result = schema.safeParse(JSON.parse(raw));
      if (result.success) return result.data;
    } catch {
      // The draft can still be used and exported if storage is unavailable.
    }
    return initial();
  });
  const canEdit = workspace.canEdit || workspace.demo;
  function save(value: T = state) {
    if (!canEdit) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      set(value);
      toast.success("Workpaper saved in this browser");
      return true;
    } catch {
      toast.error("Browser storage is unavailable. Download the workpaper to keep a copy.");
      return false;
    }
  }
  return { state, set, save, canEdit };
}
