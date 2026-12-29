import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Zap } from "lucide-react";

import { indianStates, type StateEmissionData } from "@/lib/indianStates";

interface StateEmissionSelectorProps {
  value?: string;
  onSelect?: (state: StateEmissionData) => void;
  className?: string;
}

export function StateEmissionSelector({
  value,
  onSelect,
  className,
}: StateEmissionSelectorProps) {
  const [selectedState, setSelectedState] = useState<StateEmissionData | null>(
    value ? indianStates.find((s) => s.code === value) || null : null
  );

  const handleSelect = (code: string) => {
    const state = indianStates.find((s) => s.code === code);
    if (state) {
      setSelectedState(state);
      onSelect?.(state);
    }
  };

  return (
    <div className={className}>
      <Label className="text-sm font-medium mb-2 block">
        Select State (Grid Emission Factor)
      </Label>
      <Select value={selectedState?.code} onValueChange={handleSelect}>
        <SelectTrigger className="w-full bg-background border-border">
          <SelectValue placeholder="Select your state" />
        </SelectTrigger>
        <SelectContent className="bg-popover border-border z-50 max-h-[300px]">
          {indianStates.map((state) => (
            <SelectItem
              key={state.code}
              value={state.code}
              className="hover:bg-accent cursor-pointer"
            >
              <div className="flex items-center justify-between w-full gap-4">
                <span>{state.name}</span>
                <span className="text-muted-foreground text-xs">
                  {state.emissionFactor} kg CO₂/kWh
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {selectedState && (
        <div className="mt-3 p-3 rounded-lg bg-primary/10 border border-primary/20">
          <div className="flex items-center gap-2 text-sm">
            <Zap className="h-4 w-4 text-primary" />
            <span className="font-medium">{selectedState.name}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Grid Emission Factor:{" "}
            <span className="font-semibold text-foreground">
              {selectedState.emissionFactor} kg CO₂/kWh
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
