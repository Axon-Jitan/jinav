// Contextual controls: hover placement versus persistent label direction.
import type { SettingsState } from "./useSettings";
import { SettingRow } from "./SettingRow";
import { MAX_LABEL_TILT } from "../shared/wheelLabels";
import { strings as s } from "./strings";
export interface LabelControlProps {
  state: SettingsState;
  angle: number;
  onAngleChange: (value: number) => void;
  onAngleCommit: () => void;
  onAngleReset: () => void;
}
export function LabelControls({
  state,
  angle,
  onAngleChange,
  onAngleCommit,
  onAngleReset,
}: LabelControlProps) {
  const c = state.config;
  if (c.appNames === "hidden") return null;
  if (c.appNames === "hover")
    return (
      <SettingRow title={s.labelPosition}>
        <select
          aria-label={s.labelPosition}
          disabled={state.busy}
          value={c.labelPosition}
          onChange={(e) =>
            void state.update({
              labelPosition: e.target.value as typeof c.labelPosition,
            })
          }
        >
          <option value="auto">{s.besideIcon}</option>
          <option value="top">{s.aboveMenu}</option>
          <option value="bottom">{s.belowMenu}</option>
        </select>
      </SettingRow>
    );
  return (
    <>
      <SettingRow
        title="Label direction"
        hint="Each name lines up with the centre of its icon. Choose how much names tilt."
      >
        <select
          aria-label="Label direction"
          disabled={state.busy}
          value={c.labelDirection}
          onChange={(e) =>
            void state.update({
              labelDirection: e.target.value as typeof c.labelDirection,
            })
          }
        >
          <option value="radial">Follow icon</option>
          <option value="horizontal">Horizontal</option>
          <option value="custom">Custom tilt</option>
        </select>
      </SettingRow>
      {c.labelDirection === "custom" && (
        <div className="radius-control">
          <div className="radius-heading">
            <label htmlFor="label-angle">Maximum tilt</label>
            <output htmlFor="label-angle">{angle}°</output>
          </div>
          <p className="hint" id="label-tilt-hint">
            Limit the slant of all labels. Set 0° for level text or 90° for
            vertical top and bottom names.
          </p>
          <input
            aria-describedby="label-tilt-hint"
            id="label-angle"
            type="range"
            min={0}
            max={MAX_LABEL_TILT}
            step={5}
            value={angle}
            disabled={state.busy}
            onChange={(e) => onAngleChange(Number(e.target.value))}
            onPointerUp={onAngleCommit}
            onKeyUp={onAngleCommit}
            onBlur={onAngleCommit}
          />
          <button disabled={state.busy || angle === 0} onClick={onAngleReset}>
            Reset tilt
          </button>
        </div>
      )}
    </>
  );
}
