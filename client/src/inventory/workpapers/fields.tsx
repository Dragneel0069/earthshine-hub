export function TextField({ label, value, update, multiline, type = "text", maxLength = 180 }: {
  label: string; value: string; update: (value: string) => void; multiline?: boolean;
  type?: "text" | "number" | "date"; maxLength?: number;
}) {
  return (
    <label className="zg-label">
      {label}
      {multiline
        ? <textarea rows={2} maxLength={maxLength} value={value} onChange={(event) => update(event.target.value)} />
        : <input type={type} step={type === "number" ? "any" : undefined} min={type === "number" ? 0 : undefined}
            maxLength={maxLength} value={value} onChange={(event) => update(event.target.value)} />}
    </label>
  );
}
