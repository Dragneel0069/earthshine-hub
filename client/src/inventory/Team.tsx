import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, UsersRound } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Workspace } from "./useWorkspace";

const memberSchema = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  role: z.enum(["admin", "editor", "viewer"]),
  pending: z.boolean(),
});
type Member = z.infer<typeof memberSchema>;

export function JoinTeam({ w, done }: { w: Workspace; done: () => void }) {
  const [ticket, setTicket] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details className="zg-join">
      <summary>Join with an invitation code</summary>
      <form
        className="zg-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (!z.string().uuid().safeParse(ticket.trim()).success) {
            setError("Paste the complete invitation code.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            await w.join(ticket);
            setTicket("");
            toast.success("You joined the organization.");
            done();
          } catch {
            setError(
              "Check the code and sign in with the invited email. Codes are valid once for 48 hours.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="zg-label">
          Invitation code
          <input
            autoComplete="off"
            required
            maxLength={48}
            value={ticket}
            onChange={(e) => setTicket(e.target.value)}
          />
        </label>
        <p>Use the code your administrator shared with {w.user?.email}.</p>
        {error && <p role="alert">{error}</p>}
        <button className="zg-btn primary" disabled={busy}>
          Join organization
        </button>
      </form>
    </details>
  );
}

export function Team({ w }: { w: Workspace }) {
  const workspace = w.id;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [invite, setInvite] = useState<{ email: string; code: string }>();
  const [confirm, setConfirm] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useQuery({
    queryKey: ["team", w.user.id, workspace],
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .rpc("team_list", { workspace })
        .abortSignal(signal);
      if (error) throw error;
      return z.array(memberSchema).parse(data);
    },
  });
  async function change(
    m: Member,
    action: "editor" | "viewer" | "revoke" | "cancel",
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc("team_change", {
        workspace,
        target: m.id,
        action,
      });
      if (error) throw error;
      setConfirm(undefined);
      if (m.email === invite?.email) setInvite(undefined);
      toast.success(
        action === "cancel"
          ? "Invitation cancelled"
          : action === "revoke"
            ? "Access revoked"
            : "Role updated",
      );
      await list.refetch();
    } catch {
      setError(
        "Could not update team access. Refresh the member list and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="zg-card zg-pad zg-stack zg-team">
      <h2 className="zg-inline">
        <UsersRound size={19} /> Team access
      </h2>
      <p>
        Viewers can read inventory and report summaries. Editors can also manage
        drafts and export reports. Only administrators can manage the team.
      </p>
      {list.isError ? (
        <p role="alert">
          Unable to verify team access.{" "}
          <button
            type="button"
            className="zg-link"
            onClick={() => list.refetch()}
          >
            Retry
          </button>
        </p>
      ) : list.isLoading ? (
        <p>Checking membership…</p>
      ) : (
        <>
          {list.data.map((m) => (
            <div className="zg-between zg-flex-wrap zg-member" key={m.id}>
              <div>
                <b>{m.email || "Team member"}</b>
                <p>
                  {m.pending ? "Invited · " : ""}
                  {m.role}
                </p>
              </div>
              {m.role !== "admin" && (
                <div className="zg-actions zg-flex-wrap">
                  {!m.pending && confirm !== m.id && (
                    <button
                      disabled={busy}
                      className="zg-btn"
                      onClick={() =>
                        change(m, m.role === "editor" ? "viewer" : "editor")
                      }
                    >
                      {m.role === "editor" ? "Make viewer" : "Make editor"}
                    </button>
                  )}
                  {confirm === m.id ? (
                    <>
                      <button
                        disabled={busy}
                        className="zg-btn"
                        onClick={() => setConfirm(undefined)}
                      >
                        Keep access
                      </button>
                      <button
                        disabled={busy}
                        className="zg-btn danger"
                        onClick={() =>
                          change(m, m.pending ? "cancel" : "revoke")
                        }
                      >
                        {m.pending
                          ? "Confirm cancellation"
                          : "Confirm revocation"}
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={busy}
                      className="zg-btn danger-light"
                      onClick={() => setConfirm(m.id)}
                    >
                      {m.pending ? "Cancel invitation" : "Revoke access"}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <form
            className="zg-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setError("");
              setBusy(true);
              setInvite(undefined);
              const recipient = email.trim().toLowerCase();
              try {
                const { data, error } = await supabase.rpc("team_invite", {
                  workspace,
                  recipient,
                  access_role: role,
                });
                if (error || !data) throw Error();
                setInvite({ code: data, email: recipient });
                setEmail("");
                setRole("viewer");
                await list.refetch();
              } catch {
                setError(
                  "Could not create an invitation. Check the address and whether this person is already a member.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="zg-label">
              Teammate email
              <input
                type="email"
                placeholder="colleague@company.com"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="zg-label">
              Access level
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value === "editor" ? "editor" : "viewer")
                }
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>
            </label>
            <button className="zg-btn primary" disabled={busy}>
              Create invitation
            </button>
            <p>
              Share the code privately. No email is sent. A new code replaces
              any earlier one for this address.
            </p>
          </form>
          {invite && (
            <div className="zg-result zg-stack">
              <b>Invitation for {invite.email}</b>
              <p>
                Copy this single-use code now. It expires in 48 hours. Your
                teammate can enter it after signing in or under Settings.
              </p>
              <label className="zg-label">
                One-time code
                <input
                  readOnly
                  value={invite.code}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <div className="zg-actions zg-flex-wrap">
                <button
                  className="zg-btn"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(invite.code);
                      toast.success("Code copied");
                    } catch {
                      toast.error("Select the code and copy it manually.");
                    }
                  }}
                >
                  <Copy size={15} />
                  Copy code
                </button>
                <button
                  className="zg-link"
                  onClick={() => setInvite(undefined)}
                >
                  Hide code
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
