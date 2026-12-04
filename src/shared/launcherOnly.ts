import type { Config } from "./config";

/** This release is a launcher. Retain ordinary choices, revoke assistant access. */
export function launcherOnlyConfig(config: Config): Config {
  return {
    ...config,
    showAsk: false,
    aiEnabled: false,
    cloudConsent: false,
    appCatalogConsent: false,
    physicalInput: false,
  };
}
