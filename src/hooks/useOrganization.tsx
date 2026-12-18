import { useState, createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import type { Tables } from "@/integrations/supabase/types";

type Organization = Tables<"organizations">;
type OrganizationMember = Tables<"organization_members">;
interface OrganizationContextType {
  organization: Organization | null;
  membership: OrganizationMember | null;
  organizations: Organization[];
  selectOrganization: (id: string) => void;
  loading: boolean;
  error: boolean;
  hasOrganization: boolean;
  refetch: () => Promise<void>;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(
  undefined,
);
export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [selected, setSelected] = useState<string>();
  const memberships = useQuery({
    queryKey: ["organization-memberships", user?.id],
    enabled: !!user,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organization_members")
        .select("*, organizations(*)")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("org_id");
      if (
        error ||
        data.some(
          (m) =>
            !m.organizations ||
            m.user_id !== user.id ||
            m.org_id !== m.organizations.id,
        )
      ) {
        throw Error("Organization access could not be verified.");
      }
      return data;
    },
  });
  const all = user ? (memberships.data ?? []) : [];
  const membership = all.find((m) => m.org_id === selected) ?? all[0] ?? null;
  const organization = membership?.organizations ?? null;
  return (
    <OrganizationContext.Provider
      value={{
        organization,
        membership,
        organizations: all.map((m) => m.organizations),
        selectOrganization: setSelected,
        hasOrganization: !!organization,
        loading: !!user && memberships.isLoading,
        error: !!user && memberships.isError,
        refetch: async () => {
          await memberships.refetch();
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
