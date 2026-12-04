import type { Config } from "../shared/config";
import type { SettingsPage } from "../shared/bridge";
import { strings as s } from "./strings";

const topics: {
  title: string;
  paragraphs: string[];
  page: SettingsPage;
  action: string;
}[] = [
  {
    title: "Open, select and close the menu",
    paragraphs: [
      `${s.toggleStyle}: ${s.activationHelpToggle}`,
      `${s.openOnly}: ${s.activationHelpOpen}`,
      `${s.holdStyle}: ${s.activationHelpHold}`,
      "Hovering highlights an app; click it to open it. Use the arrow keys or Tab and Enter if you prefer the keyboard. Escape dismisses the menu. Use the jinav tray icon to open Settings if your shortcut is unavailable.",
      "Hold to open needs Windows keyboard monitoring. If that is unavailable, choose a shortcut with a regular key and use Press to open or Press to toggle.",
    ],
    page: "general",
    action: "Open General settings",
  },
  {
    title: "Add apps, pin favourites and use recent apps",
    paragraphs: [
      "In Menu, choose Selected apps and click Add app. Search your installed apps, select the ones you want, then confirm. Drag to reorder, or use an app's action menu to move or remove it. Removing an icon does not uninstall the app.",
      "Choose Pinned + recently used to keep your essentials first and fill the remaining places automatically. Pin any app you choose; no particular app is required. The oldest unpinned app drops off as a more recent one takes its place.",
      "Recent wheel size sets the number of app places, including pins. Pins are never removed automatically. Extra apps appear on additional pages: scroll or use Page Up / Page Down. Recently used tracks opening or switching to apps while jinav is running; Frequently used ranks recorded launches over 30 days. Currently open shows visible running windows.",
      "Clear app-use history resets these rankings. It does not remove your selected apps or pins.",
    ],
    page: "menu",
    action: "Open Menu settings",
  },
  {
    title: "Adjust icons, labels and appearance",
    paragraphs: [
      "Distance from cursor moves icons closer or farther away. Icon size changes their size; Background changes the wheel's circle. Watch the live preview, then use Try menu to check it on your desktop.",
      "App names can appear on hover or focus, stay visible, or be hidden. Always-visible names sit beside their icons. Follow icon keeps top and bottom names vertical, with a gentle outward slant at the sides; Horizontal keeps names level. Custom tilt lets you set the maximum slant from 0 to 90 degrees. Top and bottom names turn too. Choose Horizontal or set Maximum tilt to 0 for level text. Label position is available for hover names. Apps without artwork show an initial as a fallback.",
      "Theme changes jinav's light or dark appearance. Use system setting follows your computer. Reduced animation removes fades and colour transitions; system animation also respects your computer's reduced-motion preference.",
    ],
    page: "appearance",
    action: "Open Appearance settings",
  },
  {
    title: "Startup, tray and window controls",
    paragraphs: [
      "Launch when I sign in starts jinav with your account. Start quietly keeps Settings closed at startup. The jinav tray menu provides Open, Settings and Quit, including when a shortcut conflicts.",
      "Drag the top title bar to move Settings. Use its controls to minimise, maximise or close the window. Closing Settings leaves jinav available in the tray; use Quit there to exit.",
    ],
    page: "general",
    action: "Review startup settings",
  },
  {
    title: "When something does not work",
    paragraphs: [
      "If the shortcut fails, open Settings from the tray and change the combination. Jinav keeps your previous working shortcut if a replacement cannot be registered. Application-local conflicts may require another combination too.",
      "If an app is missing, use Browse for another app in the app picker. Uninstalled apps cannot be opened. Jinav prefers focusing an existing window; Windows may refuse foreground focus, in which case select the window from the taskbar. Some apps need a manual step.",
    ],
    page: "general",
    action: "Review shortcut settings",
  },
];

export function HelpGuide({
  config,
  busy,
  onNavigate,
  onFinish,
}: {
  config: Config;
  busy: boolean;
  onNavigate: (page: SettingsPage) => void;
  onFinish: () => void;
}) {
  const firstRun = !config.guideSeen;
  return (
    <div className="help-guide">
      <section className="guide-welcome" aria-labelledby="guide-welcome-title">
        <span className="guide-kicker">
          {firstRun ? "Welcome to jinav" : "Your quick reference"}
        </span>
        <h2 id="guide-welcome-title">Your apps, one shortcut away.</h2>
        <p>Choose your apps, fine-tune the wheel, and keep daily work close.</p>
        <div className="guide-shortcut">
          <span>Your shortcut</span>
          <div className="keycaps">
            {config.shortcut.split("+").map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </div>
        </div>
        {firstRun && (
          <button className="primary" disabled={busy} onClick={onFinish}>
            Got it, customise my menu
          </button>
        )}
      </section>
      <section aria-label="Quick start" className="guide-steps">
        {(
          [
            [
              "01",
              "Open the wheel",
              "Use your shortcut to bring your apps to the pointer.",
              "general",
              "Set your shortcut",
            ],
            [
              "02",
              "Make it yours",
              "Choose favourite apps, or mix pins with recent apps.",
              "menu",
              "Choose your apps",
            ],
            [
              "03",
              "Find your look",
              "Adjust the distance, icon size and app names.",
              "appearance",
              "Adjust your wheel",
            ],
          ] as const
        ).map(([number, title, description, page, action]) => (
          <article key={number}>
            <span className="guide-step-number">{number}</span>
            <h3>{title}</h3>
            <p className="hint">{description}</p>
            <button onClick={() => onNavigate(page)}>{action}</button>
          </article>
        ))}
      </section>
      <section className="guide-topics" aria-labelledby="guide-topics-title">
        <h2 id="guide-topics-title">Explore the guide</h2>
        {topics.map((topic) => (
          <details key={topic.title} name="jinav-guide">
            <summary>{topic.title}</summary>
            <div className="guide-topic-body">
              {topic.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <button onClick={() => onNavigate(topic.page)}>
                {topic.action}
              </button>
            </div>
          </details>
        ))}
      </section>
    </div>
  );
}
