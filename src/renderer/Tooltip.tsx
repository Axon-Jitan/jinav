// Renders text received only from the validated native tooltip service.
import { useEffect, useState } from "react";
import type { TooltipContent } from "../shared/bridge";
import { WheelLabels } from "./WheelLabels";
export function Tooltip() {
  const [content, setContent] = useState<TooltipContent>({
    text: "",
    side: "top",
  });
  useEffect(() => window.jinav.onTooltip(setContent), []);
  if (content.labels) return <WheelLabels labels={content.labels} />;
  return (
    <div className="tooltip-stage">
      <div className="native-tooltip" data-side={content.side}>
        <span>{content.text}</span>
      </div>
    </div>
  );
}
