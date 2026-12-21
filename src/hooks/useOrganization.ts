import { createContext, useContext } from "react";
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

export const OrganizationContext = createContext<OrganizationContextType | undefined>(
  undefined,
);

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (!context)
    throw Error("useOrganization must be used within an OrganizationProvider");
  return context;
}
