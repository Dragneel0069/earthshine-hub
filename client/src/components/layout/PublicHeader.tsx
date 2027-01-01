import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { ArrowLeft } from "lucide-react";

export function PublicHeader() {
  const { user } = useAuth();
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
      <Link className="zg-link" to={user ? "/dashboard" : "/"}>
        <ArrowLeft size={16} />
        {user ? "Dashboard" : "Home"}
      </Link>
    </header>
  );
}
