// Renders persisted visual preferences; does not perform native window operations.
import { SettingRow } from "./SettingRow";
import { strings as s } from "./strings";
import { LabelControls, type LabelControlProps } from "./LabelControls";
export function AppearanceSettings(props: LabelControlProps) {
  const { state } = props;
  const hints = {
    iconSize: "Change how large app icons appear on the wheel.",
    menuBackground:
      "Choose a subtle circle behind your icons, or leave it clear.",
    appNames: "Show names on hover, keep them visible, or hide them.",
    theme: "Choose a light or dark look, or follow your computer.",
  };
  const fields = [
    [
      "iconSize",
      s.iconSize,
      [
        ["small", s.smallIcons],
        ["medium", s.compactIcons],
        ["large", s.largeIcons],
      ],
    ],
    [
      "menuBackground",
      s.background,
      [
        ["none", s.noBackground],
        ["soft", s.softBackground],
        ["solid", s.solidBackground],
      ],
    ],
    [
      "appNames",
      s.appNames,
      [
        ["always", s.alwaysNames],
        ["hover", s.hoverNames],
        ["hidden", s.hideNames],
      ],
    ],
    [
      "labelPosition",
      s.labelPosition,
      [
        ["auto", s.besideIcon],
        ["top", s.aboveMenu],
        ["bottom", s.belowMenu],
      ],
    ],
    [
      "theme",
      s.theme,
      [
        ["light", s.lightTheme],
        ["dark", s.darkTheme],
        ["system", s.system],
      ],
    ],
  ] as const;
  return (
    <>
      {fields.map(([key, label, options]) =>
        key === "labelPosition" ? (
          <LabelControls key={key} {...props} />
        ) : (
          <SettingRow key={key} title={label} hint={hints[key]}>
            <select
              aria-label={label}
              value={state.config[key]}
              disabled={state.busy}
              onChange={(event) =>
                void state.update({ [key]: event.target.value })
              }
            >
              {options.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </SettingRow>
        ),
      )}
    </>
  );
}
