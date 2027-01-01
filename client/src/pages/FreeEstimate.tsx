import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { VerifyAccount } from "@/inventory/VerifyAccount";
import { PublicHeader } from "@/components/layout/PublicHeader";

type Result = { used: false } | { used: true; kwh: number; kg: number; period: string; source: string; gas: string };
export default function FreeEstimate() {
  const { user, loading, signOut } = useAuth();
  const [result, setResult] = useState<Result>();
  const [needsVerification, setNeedsVerification] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [kwh, setKwh] = useState("");

  async function request(signal?: AbortSignal, quantity?: number) {
    const query = supabase.rpc("zg_free_estimate", { p_kwh: quantity ?? null });
    const response = await (signal ? query.abortSignal(signal) : query);
    if (signal?.aborted) return;
    if (response.status === 401 || response.status === 403) {
      setNeedsVerification(true);
      return;
    }
    if (response.error) throw Error("The estimate is temporarily unavailable. Reload or try again.");
    setNeedsVerification(false);
    setResult(response.data as Result);
  }

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setResult(undefined);
    setNeedsVerification(false);
    setError("");
    request(controller.signal).catch((cause) => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [user]);

  return (
    <>
      <PublicHeader />
      <main className="zg zg-center">
        <section className="zg-card zg-pad zg-stack">
          <h1>Your free electricity estimate</h1>
          <p>Each verified account can calculate one estimate for purchased grid electricity. You can return to the saved result anytime.</p>
          {loading ? <p>Checking your account…</p> : !user ? (
            <div className="zg-actions">
              <Link className="zg-btn primary" to="/signup">Create a free account</Link>
              <Link className="zg-btn" to="/login">Sign in</Link>
            </div>
          ) : needsVerification ? <VerifyAccount email={user.email} /> :
            result?.used ? (
              <div className="zg-result" role="status">
                <strong>{new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(result.kg)} kg {result.gas}</strong>
                <p>Saved estimate for {new Intl.NumberFormat("en-IN").format(result.kwh)} kWh. Reference {result.source} · {result.period}.</p>
              </div>
            ) : result ? (
              <form className="zg-stack" onSubmit={async (event) => {
                event.preventDefault();
                if (pending) return;
                setPending(true);
                setError("");
                try { await request(undefined, Number(kwh)); }
                catch (cause) { setError(cause instanceof Error ? cause.message : "Could not calculate the estimate."); }
                finally { setPending(false); }
              }}>
                <label className="zg-label">Purchased grid electricity (kWh)
                  <input type="number" required min="0.001" max="1000000000000" step="any"
                    value={kwh} onChange={(event) => setKwh(event.target.value)} />
                </label>
                <p>Check the quantity before submitting. The first accepted calculation is saved to your account.</p>
                <div><button className="zg-btn primary" disabled={pending}>{pending ? "Calculating…" : "Use my free calculation"}</button></div>
              </form>
            ) : !error && <p>Loading your estimate…</p>}
          {error && <p role="alert">{error}</p>}
          <p>This single-activity estimate is for orientation. A full organization inventory uses the subscription workspace.</p>
          <div className="zg-actions">
            <Link className="zg-btn" to="/demo">Explore sample data</Link>
            <Link className="zg-btn" to="/pricing">View subscription</Link>
            {user && <Link className="zg-btn" to="/settings">Company workspace</Link>}
            {user && <button className="zg-link" onClick={() => signOut()}>Sign out</button>}
          </div>
        </section>
      </main>
    </>
  );
}
