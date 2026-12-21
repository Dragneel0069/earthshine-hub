import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, XCircle, AlertCircle, Building2 } from "lucide-react";

import { validateGST, type GSTValidationResult } from "@/lib/gst";

interface GSTValidatorProps {
  value?: string;
  onChange?: (gst: string, validation: GSTValidationResult) => void;
  className?: string;
}

export function GSTValidator({ value, onChange, className }: GSTValidatorProps) {
  const [gstNumber, setGstNumber] = useState(value || "");
  const [validation, setValidation] = useState<GSTValidationResult>({
    isValid: false,
    state: null,
    pan: null,
    errors: [],
  });
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (gstNumber) {
      const result = validateGST(gstNumber);
      setValidation(result);
      onChange?.(gstNumber, result);
    } else {
      setValidation({ isValid: false, state: null, pan: null, errors: [] });
    }
  }, [gstNumber, onChange]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.toUpperCase().slice(0, 15);
    setGstNumber(value);
    setTouched(true);
  };

  const getStatusIcon = () => {
    if (!touched || !gstNumber) return null;
    if (validation.isValid) {
      return <CheckCircle className="h-4 w-4 text-green-500" />;
    }
    if (gstNumber.length === 15) {
      return <XCircle className="h-4 w-4 text-destructive" />;
    }
    return <AlertCircle className="h-4 w-4 text-yellow-500" />;
  };

  return (
    <div className={className}>
      <Label className="text-sm font-medium mb-2 block">GST Number</Label>
      <div className="relative">
        <Input
          value={gstNumber}
          onChange={handleChange}
          onBlur={() => setTouched(true)}
          placeholder="22AAAAA0000A1Z5"
          className="pr-10 font-mono uppercase bg-background border-border"
          maxLength={15}
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {getStatusIcon()}
        </div>
      </div>

      {/* Character count */}
      <p className="text-xs text-muted-foreground mt-1">
        {gstNumber.length}/15 characters
      </p>

      {/* Validation errors */}
      {touched && validation.errors.length > 0 && (
        <div className="mt-2 space-y-1">
          {validation.errors.map((error, i) => (
            <p key={i} className="text-xs text-destructive flex items-center gap-1">
              <XCircle className="h-3 w-3" />
              {error}
            </p>
          ))}
        </div>
      )}

      {/* Success state */}
      {validation.isValid && (
        <div className="mt-3 p-3 rounded-lg bg-green-500/10 border border-green-500/20">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="h-4 w-4 text-green-600" />
            <span className="font-medium text-sm text-green-700 dark:text-green-400">
              Valid GST Number
            </span>
            <Badge variant="outline" className="ml-auto text-xs border-green-500/50 text-green-600">
              Verified Format
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-muted-foreground">State:</span>
              <p className="font-medium text-foreground">{validation.state}</p>
            </div>
            <div>
              <span className="text-muted-foreground">PAN:</span>
              <p className="font-mono font-medium text-foreground">{validation.pan}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
