import { Link } from "react-router-dom";
import { ArrowRight, Check, CreditCard, LockKeyhole } from "lucide-react";
import "./billing.css";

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
              Use the one-time electricity estimate with a verified account. Full workspace access requires a subscription. Contact us to arrange access or discuss your renewal.
            </p>
            <div className="lp-flex">
              <Link to="/terms">Payment terms</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/contact?plan=Business">Billing support</Link>
            </div>
          </div>
          <div className="lp-box">
            <div className="billing-actions" aria-live="polite">
              <h2>Request Business access</h2>
              <p>Online payments are paused. Tell us about your organization and we’ll follow up by email.</p>
              <Link to="/contact?plan=Business" className="lp-button">
                Contact us about Business <ArrowRight size={17} />
              </Link>
            </div>
            <div className="billing-trust">
              <LockKeyhole size={17} />
              Please keep card numbers, UPI details and passwords out of your enquiry.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
