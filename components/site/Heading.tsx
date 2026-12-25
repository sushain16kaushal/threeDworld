/** Landing page section titles: serif, with one word in rust. */
export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="max-w-[24ch] font-serif text-fluid-h2 leading-tight font-bold tracking-[-0.015em] text-ink text-balance">{children}</h2>;
}

export function Accent({ children }: { children: React.ReactNode }) {
  return <span className="text-rust">{children}</span>;
}

/** The rust call to action, for links and buttons. */
export const ctaClass =
  "inline-flex min-h-13 items-center justify-center rounded-[3px] bg-rust px-[1.6em] py-2 text-center text-fluid-lg font-semibold text-white shadow-[0_6px_18px_-8px_rgb(177_60_11/0.8)] transition hover:bg-rust-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60";
