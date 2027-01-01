import { useEffect, useRef, useState } from "react";
import type { Json } from "@/integrations/supabase/types";
import { Action } from "../reports/Shared";
import type { Workspace } from "../useWorkspace";
import { sharedWorkpaper } from "./sharedWorkpaper";

export function SharedDraft<T>({ w, name, value, apply, validate }: {
  w: Workspace;
  name: string;
  value: T;
  apply: (value: T) => void;
  validate: (value: unknown) => T;
}) {
  const [revision, setRevision] = useState<number | null>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const current = useRef(value);
  useEffect(() => { current.current = value; }, [value]);
  if (!w.cloud || !w.canExport) return null;

  return (
    <div className="zg-stack">
      <div className="rp-row">
        <Action disabled={pending} run={async () => {
          const before = current.current;
          setPending(true);
          setMessage("");
          try {
            const shared = await sharedWorkpaper(w, name, "load");
            if (!shared) {
              setRevision(null);
              setMessage("This workspace has no shared draft for the selected year.");
              return;
            }
            if (before !== current.current) throw Error("The form changed while loading. Save your browser draft first if you want to keep those edits.");
            apply(validate(shared.draft));
            setRevision(shared.revision);
            setMessage("Loaded shared draft revision " + shared.revision + ".");
          } finally {
            setPending(false);
          }
        }}>Load shared draft</Action>
        {w.canEdit && <Action disabled={pending || revision === undefined} run={async () => {
          setPending(true);
          setMessage("");
          try {
            const draft = JSON.parse(JSON.stringify(validate(current.current))) as Json;
            const saved = await sharedWorkpaper(w, name, "save", draft, revision);
            if (!saved) throw Error("Shared save could not be confirmed.");
            setRevision(saved.revision);
            setMessage("Saved shared draft revision " + saved.revision + ".");
          } finally {
            setPending(false);
          }
        }}>Save shared draft</Action>}
      </div>
      <p>Load the workspace copy before saving a shared draft. Loading a saved draft replaces the values in this form. Use a browser save to keep a separate copy.</p>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
