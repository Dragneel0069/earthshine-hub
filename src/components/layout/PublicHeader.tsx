import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export function PublicHeader() {
  return (
    <header
      className="zg zg-between"
      style={{
        background: "white",
        borderBottom: "1px solid #e2e8e5",
        padding: "16px 5%",
      }}
    >
      <Link to="/" className="zg-brand">
        <img src="/mark.svg" alt="" />
        ZeroGraph
      </Link>
      <Link className="zg-link" to="/dashboard">
        <ArrowLeft size={16} />
        Dashboard
      </Link>
    </header>
  );
}
