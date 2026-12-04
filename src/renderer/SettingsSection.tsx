import { useId, type ReactNode } from "react";

/** Groups related preferences without changing their independent save behaviour. */
export function SettingsSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="settings-section" aria-labelledby={id}>
      <header className="settings-section-heading">
        <h2 id={id}>{title}</h2>
        {hint && <p className="hint">{hint}</p>}
      </header>
      <div className="settings-card">{children}</div>
    </section>
  );
}
