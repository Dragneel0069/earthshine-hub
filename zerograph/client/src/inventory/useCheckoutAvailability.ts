import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { accountsEnabled } from "@/integrations/supabase/client";

export function useCheckoutAvailability() {
  const { loading } = useAuth();
  // The initial auth event resets the query cache. Start after it settles.
  return useQuery({
    queryKey: ["checkout-availability", loading],
    enabled: !loading,
    retry: false,
    staleTime: 30000,
    queryFn: async () => {
      if (!accountsEnabled) return false;
      const response = await fetch("/api/v1/business-billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "availability" }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error("Billing status is unavailable.");
      const info = await response.json();
      return info?.ready === true && info.version === 2;
    },
  });
}
