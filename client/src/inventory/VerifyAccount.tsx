import { useState } from "react";
import { MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRateLimiter } from "@/hooks/useRateLimiter";

export function VerifyAccount({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);
  const { checkLimit, isLimited } = useRateLimiter({
    key: "verify-email",
    maxAttempts: 3,
    windowMs: 180000,
  });
  async function send() {
    if (busy || !checkLimit()) return;
    setError(false);
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: window.location.origin + "/dashboard",
        },
      });
      if (error) throw error;
      setSent(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <MailCheck size={28} aria-hidden="true" />
      <h1>{sent ? "Check your inbox" : "Verify your email"}</h1>
      <p style={{ overflowWrap: "anywhere" }}>
        {sent
          ? "Open the sign-in link sent to "
          : "To access company data, confirm this sign-in with a secure link sent to "}
        <b>{email}</b>.
      </p>
      {sent && (
        <p role="status">
          Open the newest link in this browser on this device. It will take you
          to your dashboard.
        </p>
      )}
      {error && (
        <p role="alert">
          We couldn’t send the link. Wait a minute before trying again or sign
          out and use Google.
        </p>
      )}
      <button
        className="zg-btn primary"
        disabled={busy || isLimited}
        onClick={send}
      >
        {busy
          ? "Sending…"
          : sent
            ? "Send another link"
            : "Email a sign-in link"}
      </button>
    </>
  );
}
