/** Small monochrome navigation marks; labels remain the accessible names. */
export function SettingsIcon({
  name,
}: {
  name: "menu" | "general" | "appearance" | "ask" | "help";
}) {
  const paths = {
    help: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M8 7.5a2 2 0 1 1 3.2 1.6c-.9.6-1.2.9-1.2 2" />
        <path d="M10 14h.01" />
      </>
    ),
    menu: (
      <>
        <circle cx="10" cy="10" r="2" />
        <circle cx="10" cy="3" r="1" />
        <circle cx="17" cy="10" r="1" />
        <circle cx="10" cy="17" r="1" />
        <circle cx="3" cy="10" r="1" />
      </>
    ),
    general: (
      <>
        <path d="M3 5h14M3 15h14" />
        <circle cx="7" cy="5" r="2" />
        <circle cx="13" cy="15" r="2" />
      </>
    ),
    appearance: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M10 3v14" />
        <path d="M10 3a7 7 0 0 1 0 14Z" fill="currentColor" stroke="none" />
      </>
    ),
    ask: (
      <>
        <path d="m10 2 2.2 5.8L18 10l-5.8 2.2L10 18l-2.2-5.8L2 10l5.8-2.2Z" />
      </>
    ),
  };
  return (
    <svg
      className="settings-nav-icon"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
