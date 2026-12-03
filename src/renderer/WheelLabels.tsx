import type { WheelLabel } from "../shared/wheelLabels";
export function WheelLabels({ labels }: { labels: readonly WheelLabel[] }) {
  return (
    <div className="wheel-labels" aria-hidden="true">
      {labels.map((label, index) => (
        <span
          key={index}
          className="wheel-label"
          title={label.text}
          style={{
            left: label.x,
            top: label.y,
            width: label.width,
            textAlign: label.align ?? "left",
            transform: `translate(-50%, -50%) rotate(${label.angle}deg)`,
          }}
        >
          {label.text}
        </span>
      ))}
    </div>
  );
}
