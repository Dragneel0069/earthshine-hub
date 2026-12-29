import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { newPasswordSchema } from "@/lib/validation";
import { SEO } from "@/components/shared/SEO";

export default function Password({ reset = false }: { reset?: boolean }) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { user, loading, recovery, signOut } = useAuth();
  const navigate = useNavigate();
  const title = reset ? "Set a new password" : "Reset your password";
  return (
    <main className="zg zg-center">
      <SEO title={title} noIndex />
      <form
        className="zg-card zg-pad zg-stack"
        style={{ maxWidth: 420, width: "100%" }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (reset) {
            if (!recovery || !user) return;
            const check = newPasswordSchema.safeParse(value);
            if (!check.success) {
              setMessage(check.error.issues[0].message);
              return;
            }
          }
          setBusy(true);
          try {
            if (reset) {
              const { error } = await supabase.auth.updateUser({
                password: value,
              });
              if (error) throw error;
              setValue("");
              if (!(await signOut())) {
                setMessage(
                  "Password updated. Sign out again once your connection is restored.",
                );
                return;
              }
              toast.success(
                "Password changed. Sign in with your new password.",
              );
              navigate("/login", { replace: true });
            } else {
              const { error } = await supabase.auth.resetPasswordForEmail(
                value.trim(),
                { redirectTo: location.origin + "/reset-password" },
              );
              if (error) throw error;
              setMessage(
                "If this address has an account, check your inbox for a reset link. Open it in this browser on this device.",
              );
            }
          } catch {
            setMessage(
              "Could not complete your request. Try again or request a fresh reset link.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1>{title}</h1>
        {reset && (!user || !recovery) ? (
          <p>
            {loading ? (
              "Checking your link…"
            ) : (
              <>
                Your link is missing or expired.{" "}
                <Link to="/forgot-password">Request a new link</Link>.
              </>
            )}
          </p>
        ) : (
          <>
            <label className="zg-label">
              {reset ? "New password" : "Account email"}
              <input
                type={reset ? "password" : "email"}
                required
                minLength={reset ? 12 : undefined}
                placeholder={
                  reset ? "At least 12 characters" : "you@company.com"
                }
                maxLength={reset ? 128 : 255}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete={reset ? "new-password" : "email"}
              />
            </label>
            <button className="zg-btn primary" disabled={busy}>
              {reset ? "Save password" : "Email reset link"}
            </button>
          </>
        )}
        {message && <p role="status">{message}</p>}
        <Link to="/login" className="zg-link">
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
