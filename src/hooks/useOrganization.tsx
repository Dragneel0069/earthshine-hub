import {
  useEffect,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import type { Tables } from "@/integrations/supabase/types";

type Organization = Pick<Tables<"organizations">, "id" | "name" | "is_active">;
type OrganizationMember = Tables<"organization_members">;
interface OrganizationContextType {
  organization: Organization | null;
  membership: OrganizationMember | null;
  organizations: Organization[];
  selectOrganization: (id: string) => void;
  loading: boolean;
  error: boolean;
  verificationRequired: boolean;
  hasOrganization: boolean;
  refetch: () => Promise<void>;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(
  undefined,
);
export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // AccountBoundary remounts this provider on user changes. Only remember
  // the preferred ID in this tab. Membership always comes from the server.
  const preference = user ? "zerograph.selectedOrg." + user.id : undefined;
  const [selected, setSelected] = useState<string>(() => {
    try {
      return preference
        ? sessionStorage.getItem(preference) || undefined
        : undefined;
    } catch {
      return undefined;
    }
  });
  useEffect(() => {
    if (!preference) return;
    try {
      if (selected) sessionStorage.setItem(preference, selected);
      else sessionStorage.removeItem(preference);
    } catch {
      // Storage may be disabled. Keep selection for the current page only.
    }
  }, [preference, selected]);
  // Local/demo workspaces keep working offline. Cloud screens require a
  // current membership check before revealing an inventory after reconnect.
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const lock = () => setOffline(true);
    const reconnect = () => setOffline(false);
    window.addEventListener("offline", lock);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("offline", lock);
      window.removeEventListener("online", reconnect);
    };
  }, []);
  const memberships = useQuery({
    queryKey: ["organization-memberships", user?.id, offline],
    enabled: !!user && !offline,
    retry: false,
    gcTime: 0,
    refetchInterval: 20000,
    refetchOnWindowFocus: "always",
    networkMode: "always",
    queryFn: async ({ signal }) => {
      const session = await supabase
        .rpc("workspace_session")
        .abortSignal(signal);
      if (session.error) throw Error("Access verification failed.");
      if (session.data !== true) return null;
      const { data, error } = await supabase
        .from("organization_members")
        .select("*, organizations!inner(id,name,is_active)")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("org_id")
        .abortSignal(signal);
      if (
        error ||
        !data ||
        data.some(
          (m) =>
            !m.organizations?.is_active ||
            !m.is_active ||
            !m.accepted_at ||
            !Array.isArray(m.permissions) ||
            m.user_id !== user.id ||
            m.org_id !== m.organizations.id,
        )
      ) {
        throw Error("Organization access could not be verified.");
      }
      return data;
    },
  });
  const all =
    user && !offline && !memberships.isError ? (memberships.data ?? []) : [];
  const membership =
    (selected ? all.find((m) => m.org_id === selected) : all[0]) ?? null;
  const organization = membership?.organizations ?? null;
  // Never fall through to another tenant after a membership change.
  useEffect(() => {
    if (!selected && organization?.id) setSelected(organization.id);
  }, [organization?.id, selected]);
  return (
    <OrganizationContext.Provider
      value={{
        organization,
        membership,
        organizations: all.map((m) => m.organizations),
        selectOrganization: setSelected,
        hasOrganization: !!organization,
        verificationRequired: !!user && memberships.data === null,
        loading: !!user && memberships.isLoading,
        error: !!user && (offline || memberships.isError),
        refetch: async () => {
          await memberships.refetch({ throwOnError: true });
        },
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}
export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (!context)
    throw Error("useOrganization must be used within an OrganizationProvider");
  return context;
}
