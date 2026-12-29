import {invoke} from "./request"
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CreditCard,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useOrganization";
import { accountsEnabled, supabase } from "@/integrations/supabase/client";
import "./billing.css";

const response = z.object({
  cadence: z.enum(["monthly", "yearly"]).optional(),
  state: z.enum([
    "available",
    "checkout",
    "processing",
    "busy",
    "active",
    "ending",
    "ended",
    "attention",
    "unavailable",
  ]),
  until: z.number().int().positive().max(253402300799).nullable().optional(),
  reference: z.string().uuid().optional(),
  url: z
    .string()
    .regex(/^https:\/\/rzp\.io\/(?:i|l|rzp|r|s)\/[A-Za-z0-9_-]+$/)
    .optional(),
});
async function billing(body: Record<string, string>) {
  const { data, error } = await invoke("business-billing", {
    body,
  });
  if (error) throw new Error("Billing status is unavailable.");
  return data;
}
function rememberBilling() {
  // The only supported destination is this page. Never redirect to user input.
  try {
    sessionStorage.setItem("zg.billingReturn", String(Date.now()));
  } catch {
    /* Storage is optional. */
  }
}
function Unavailable({
  retry,
  failed = false,
}: {
  retry: () => void;
  failed?: boolean;
}) {
  return (
    <>
      <h2>
        {failed ? "We couldn’t verify billing" : "Checkout isn’t available yet"}
      </h2>
      <p>
        {failed
          ? "Check your connection and refresh before trying again. If you already paid, please contact us before making another payment."
          : "Contact us to arrange Business access. We’ll confirm the next steps by email."}
      </p>
      <Link to="/contact?plan=Business" className="lp-button">
        Contact us about Business <ArrowRight size={17} />
      </Link>
      <button className="lp-link" onClick={retry}>
        <RefreshCw />
        Check again
      </button>
    </>
  );
}

function AdminBilling({ org }: { org: string }) {
  const [cadence, choose] = useState("monthly");
  const client = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const queryKey = ["business-billing", org];
  const status = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    queryFn: async () =>
      response.parse(await billing({ action: "status", org })),
  });
  const mutation = useMutation({
    retry: false,
    mutationFn: async (action: "checkout" | "cancel") => {
      await client.cancelQueries({ queryKey });
      const reference = status.data?.reference;
      if (action === "cancel" && !reference)
        throw Error("Check the current plan");
      return response.parse(
        await billing({
          org,
          action,
          ...(action === "checkout" && cadence === "yearly" ? { cadence } : {}),
          ...(action === "cancel" ? { reference } : {}),
        }),
      );
    },
    onSuccess(data) {
      client.setQueryData(queryKey, data);
      void client.invalidateQueries({ queryKey: ["access-plan"] });
      setConfirm(false);
    },
  });
  const info = status.data;
  const refresh = () => {
    mutation.reset();
    setConfirm(false);
    void status.refetch();
  };
  if (mutation.isError || status.isError)
    return <Unavailable failed retry={refresh} />;
  if (status.isPending || !info)
    return <p role="status">Checking your subscription…</p>;
  const { state, until } = info;
  const date = until
    ? new Date(until * 1000).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "";
  const busy = mutation.isPending || status.isFetching;
  if (state === "unavailable") return <Unavailable retry={refresh} />;
  if (state === "available" || state === "ended")
    return (
      <>
        <h2>
          {state === "ended"
            ? "Your subscription ended"
            : "Review your subscription"}
        </h2>
        <label className="zg-label">
          Billing frequency
          <select
            disabled={busy}
            value={cadence}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="monthly">Monthly · ₹2,999</option>
            <option value="yearly">Annual · ₹29,990</option>
          </select>
        </label>
        <p>
          {cadence === "yearly"
            ? "Two annual payments at most. Save ₹5,998 per year compared with monthly billing."
            : "Up to 12 monthly payments."}
        </p>
        <p>
          Prepare a payment link for this organization. Charges start only when
          you approve the subscription on Razorpay.
        </p>
        <button
          disabled={busy}
          className="lp-button"
          onClick={() => mutation.mutate("checkout")}
        >
          {mutation.isPending
            ? "Preparing checkout…"
            : "Prepare secure checkout"}{" "}
          <ArrowRight size={17} />
        </button>
      </>
    );
  if (state === "active" || state === "ending")
    return (
      <>
        <h2>{state === "active" ? "Business is active" : "Renewal is off"}</h2>
        <p>
          {state === "active" ? "Next billing date" : "Current period ends"} ·{" "}
          {date}
        </p>
        {state === "active" &&
          (confirm ? (
            <div className="billing-confirm">
              <p>
                Stop recurring payments for this organization after the current
                period? Your paid period runs through {date}.
              </p>
              <button
                className="lp-button"
                disabled={busy}
                onClick={() => mutation.mutate("cancel")}
              >
                {mutation.isPending ? "Confirming…" : "Confirm cancellation"}
              </button>
              <button
                className="lp-link"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Keep subscription
              </button>
            </div>
          ) : (
            <button
              className="lp-link"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Cancel at period end
            </button>
          ))}
        <Link className="lp-button lp-light" to="/dashboard">
          Open dashboard <ArrowRight size={17} />
        </Link>
      </>
    );
  return (
    <>
      {state === "checkout" && info.url ? (
        <>
          <h2>Complete your payment</h2>
          <p>
            Approve{" "}
            {info.cadence === "yearly"
              ? "₹29,990 per year"
              : "₹2,999 per month"}{" "}
            in the Razorpay tab, then return here to confirm your subscription.
          </p>
          <a
            className="lp-button"
            target="_blank"
            rel="noopener noreferrer"
            href={info.url}
          >
            Continue to Razorpay <ArrowUpRight size={17} />
          </a>
        </>
      ) : state === "attention" ? (
        <>
          <h2>Payment needs attention</h2>
          <p>
            Check the latest message from Razorpay or contact support before
            trying another payment.
          </p>
        </>
      ) : (
        <>
          <h2>
            {state === "busy" ? "Preparing checkout" : "Awaiting confirmation"}
          </h2>
          <p>
            Refresh in a few moments. We’ll check the existing subscription with
            Razorpay.
          </p>
        </>
      )}
      <button disabled={busy} onClick={refresh} className="lp-link">
        <RefreshCw />
        {busy ? "Checking…" : "Refresh status"}
      </button>
    </>
  );
}
function Checkout() {
  const { user, loading } = useAuth();
  const account = useOrganization();
  const available = useQuery({
    queryKey: ["checkout-availability"],
    retry: 1,
    staleTime: 30000,
    queryFn: async () => {
      if (!accountsEnabled) return false;
      const info = await billing({ action: "availability" });
      return info?.ready === true && info.version === 2;
    },
  });
  useEffect(() => {
    if (user && account.organization) {
      try {
        sessionStorage.removeItem("zg.billingReturn");
      } catch {
        /* optional */
      }
    }
  }, [user, account.organization]);
  if (loading || available.isPending)
    return <p role="status">Checking payment options…</p>;
  if (!available.data)
    return (
      <Unavailable
        failed={available.isError}
        retry={() => void available.refetch()}
      />
    );
  if (!user)
    return (
      <>
        <h2>Sign in to subscribe</h2>
        <p>
          Use your organization’s administrator account. You’ll review the
          workspace and payment details before approving any charge.
        </p>
        <Link className="lp-button" onClick={rememberBilling} to="/login">
          Sign in to continue <ArrowRight size={17} />
        </Link>
        <Link className="lp-link" onClick={rememberBilling} to="/signup">
          Create an account <ArrowRight />
        </Link>
      </>
    );
  if (account.loading)
    return <p role="status">Checking organization access…</p>;
  if (account.error || account.verificationRequired || !account.organization)
    return (
      <>
        <h2>
          {account.verificationRequired
            ? "Verify your sign-in"
            : account.error
              ? "Check organization access"
              : "Choose a workspace"}
        </h2>
        <p>
          Open the dashboard to verify your account and create or select an
          organization.
        </p>
        <Link onClick={rememberBilling} to="/dashboard" className="lp-button">
          Go to dashboard <ArrowRight size={17} />
        </Link>
      </>
    );
  return (
    <>
      <div className="billing-org">
        <span>Organization</span>
        {account.organizations.length > 1 ? (
          <select
            aria-label="Organization for billing"
            value={account.organization.id}
            onChange={(e) => account.selectOrganization(e.target.value)}
          >
            {account.organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        ) : (
          <b>{account.organization.name}</b>
        )}
      </div>
      {account.membership?.org_role === "admin" ? (
        <AdminBilling
          key={user.id + account.organization.id}
          org={account.organization.id}
        />
      ) : (
        <>
          <h2>Administrator access required</h2>
          <p>
            Ask an administrator of this organization to manage its Business
            subscription.
          </p>
          <Link to="/dashboard" className="lp-link">
            Open dashboard <ArrowRight />
          </Link>
        </>
      )}
    </>
  );
}
export default function Billing() {
  return (
    <section className="billing">
      <div className="lp-wrap">
        <Link className="lp-link" to="/pricing">
          ← All plans
        </Link>
        <div className="billing-grid">
          <div>
            <div className="lp-kicker">
              <CreditCard size={19} /> Organization subscription
            </div>
            <h1>ZeroGraph Business</h1>
            <div className="billing-price">
              ₹2,999 <span>per month · one organization</span>
            </div>
            <p>
              <b>Annual · ₹29,990</b> per organization. Save ₹5,998 over 12
              monthly payments.
            </p>
            <ul className="lp-list">
              <li>
                <Check />
                Shared workspace with team permissions
              </li>
              <li>
                <Check />
                Activity records across facilities
              </li>
              <li>
                <Check />
                PDF reports and CSV exports
              </li>
            </ul>
            <p>
              Your first organization includes a 30-day trial with no automatic
              charge. Check payment availability or contact us to arrange
              Business access.
            </p>
            <p>
              Subscriptions renew for up to 12 monthly or two annual payments
              per authorization. Cancel renewal before the next billing date. A
              new authorization is required after the last payment.
            </p>
            <div className="lp-flex">
              <Link to="/terms">Payment terms</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/contact?plan=Business">Billing support</Link>
            </div>
          </div>
          <div className="lp-box">
            <div className="billing-actions" aria-live="polite">
              <Checkout />
            </div>
            <div className="billing-trust">
              <LockKeyhole size={17} />
              Razorpay handles payment details. ZeroGraph never stores your card
              or UPI credentials.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
