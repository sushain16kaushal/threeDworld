/** Parts shared by the public forms. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-fluid-base font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-fluid-sm text-soft">{hint}</span>}
    </label>
  );
}

/** Off screen: people never see it, bots fill it in, and the server then drops the message. */
export function Honeypot() {
  return (
    <div aria-hidden className="absolute -left-[9999px]">
      <input name="hp" tabIndex={-1} autoComplete="off" />
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-[3px] border border-red-800/40 bg-red-50 p-3 text-fluid-base text-red-900">
      {children}
    </p>
  );
}
