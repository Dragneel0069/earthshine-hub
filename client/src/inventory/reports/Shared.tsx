import { useState } from "react";
import { toast } from "sonner";
import {
  categories,
  fmt,
  jsonFile,
  report,
  retrieve,
  type Snapshot,
} from "./api";
export function Action({
  children,
  run,
  primary,
  disabled = false,
}: {
  children: React.ReactNode;
  run: () => Promise<unknown>;
  primary?: boolean;
  disabled?: boolean;
}) {
  const [busy, set] = useState(false);
  return (
    <button
      type="button"
      className={"zg-btn" + (primary ? " primary" : "")}
      disabled={busy || disabled}
      onClick={async () => {
        set(true);
        try {
          await run();
        } catch (e) {
          toast.error(e.message || "The request failed.");
        } finally {
          set(false);
        }
      }}
    >
      {busy ? "Working…" : children}
    </button>
  );
}
export function Category({ value }: { value?: number }) {
  return (
    <label className="zg-label">
      Scope 3 category
      <select required name="category" defaultValue={value || ""}>
        <option value="">Choose category</option>
        {categories.map((name, i) => (
          <option key={i} value={i + 1}>
            {i + 1}. {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Upload() {
  return (
    <label className="zg-label">
      Supporting document · PDF, PNG or JPEG up to 4 MiB
      <input
        type="file"
        name="attachment"
        required
        accept="application/pdf,image/jpeg,image/png"
      />
    </label>
  );
}
export function Frozen({
  args,
  children,
}: {
  args: Record<string, unknown>;
  children?: React.ReactNode;
}) {
  const [copy, set] = useState<Snapshot>();
  return (
    <div className="zg-stack">
      <div className="rp-row">
        <Action
          run={async () =>
            set(copy ? undefined : await report<Snapshot>("view", args))
          }
        >
          {copy ? "Close review" : "Review frozen inventory"}
        </Action>
        {copy && (
          <>
            <Action
              run={async () => {
                const { documentPdf } = await import("./document");
                const current = await report<Snapshot>("view", args);
                documentPdf(current.pack).save(
                  "Review-" + current.meta.id + ".pdf",
                );
              }}
            >
              Review PDF
            </Action>
            <Action
              run={async () =>
                jsonFile("inventory-" + copy.meta.id, {
                  schema: "zerograph.inventory.v1",
                  ...(await report<Snapshot>("view", args)),
                })
              }
            >
              Frozen JSON
            </Action>
            {copy.meta.fileHash && (
              <Action
                run={async () => {
                  const { auditorFile } = await import("./bundle");
                  await auditorFile(args);
                }}
              >
                Download audit ZIP
              </Action>
            )}
          </>
        )}
      </div>
      {copy && (
        <>
          <b>
            Version {copy.meta.version} · {copy.pack.profile.legal}
          </b>
          <p>Snapshot SHA-256 · {copy.meta.digest}</p>
          {copy.meta.fileHash && (
            <p>
              The private ZIP contains the original PDF, signature record,
              activity data and evidence files. For more than 64 MiB of files,
              download documents individually. Scan attachments before opening.
            </p>
          )}
          <div className="zg-scroll rp-register">
            <table>
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Calculation</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {copy.pack.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.date} · {r.site}
                      <small>{r.factor.label}</small>
                    </td>
                    <td>
                      {fmt(r.quantity)} {r.factor.unit} × {r.factor.rate}
                      <small>{fmt(r.kg)} kg CO₂e</small>
                    </td>
                    <td>
                      {r.proof?.name ? (
                        <Action run={() => retrieve(args, r.proof.id)}>
                          {r.proof.name}
                        </Action>
                      ) : (
                        r.proof?.kind
                      )}
                      <small>{r.proof?.note}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {children}
        </>
      )}
    </div>
  );
}
