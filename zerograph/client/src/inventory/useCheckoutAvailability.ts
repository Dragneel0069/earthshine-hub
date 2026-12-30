import { useQuery } from "@tanstack/react-query";
import { accountsEnabled } from "@/integrations/supabase/client";

export function useCheckoutAvailability() {
  return useQuery({
    queryKey: ["checkout-availability"],
    retry: false,
    staleTime: 30000,
    queryFn: async () => {
      if (!accountsEnabled) return false;
      const response = await fetch("/api/business-billing", {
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
