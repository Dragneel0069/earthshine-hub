export const workspaceRoutes = [
  "/dashboard",
  "/activity",
  "/calculator",
  "/reports",
  "/data-import",
  "/factors",
  "/plan",
  "/settings",
  "/help",
];

// Preserve demo mode in shared links, new tabs and reloads without changing
// the customer's stored workspace selection.
export function demoPath(path: string) {
  return path === "/dashboard" ? "/demo" : "/demo" + path;
}
export function workspaceRoute(pathname: string) {
  const path = pathname.toLowerCase().replace(/\/+$/, "");
  const demo = path === "/demo" || path.startsWith("/demo/");
  return {
    demo,
    page: demo ? path.slice("/demo".length) || "/dashboard" : path,
    link: (target: string) => (demo ? demoPath(target) : target),
  };
}
