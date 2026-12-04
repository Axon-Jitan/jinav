// Applies the saved palette, including live operating-system theme changes.
import { useEffect } from "react";
import type { Config } from "../shared/config";
import { observeAppearance } from "./appearance";
export function useTheme(
  theme: Config["theme"] = "light",
  reducedMotion = false,
) {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    return observeAppearance(
      { theme, reducedMotion },
      document.documentElement,
      media,
      window.jinav.onAppearanceChanged,
    );
  }, [theme, reducedMotion]);
}
