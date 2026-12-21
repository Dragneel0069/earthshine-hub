/**
 * Honeypot field component (hidden from users, traps bots)
 */
export function HoneypotField({
  value,
  onChange,
  name = '_honey'
}: {
  value: string;
  onChange: (value: string) => void;
  name?: string;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '-9999px',
        width: '1px',
        height: '1px',
        overflow: 'hidden'
      }}
      aria-hidden="true"
    >
      <label htmlFor={name}>Leave this empty</label>
      <input
        type="text"
        id={name}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        tabIndex={-1}
      />
    </div>
  );
}
