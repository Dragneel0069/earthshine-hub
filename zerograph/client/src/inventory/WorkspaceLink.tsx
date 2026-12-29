import { Link, useLocation, type LinkProps } from "react-router-dom";
import { workspaceRoute } from "./routes";

export function WorkspaceLink({
  to,
  ...props
}: Omit<LinkProps, "to"> & { to: string }) {
  const { pathname } = useLocation();
  return <Link {...props} to={workspaceRoute(pathname).link(to)} />;
}
