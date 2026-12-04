// Migrates known settings versions, including explicit upgrades to old defaults.
import { configSchema, type Config } from "./config";
import { DEFAULT_WHEEL_RADIUS } from "./wheelGeometry";
export function configMigration(value: unknown): Config {
  if (
    value &&
    typeof value === "object" &&
    "version" in value &&
    (value.version === 1 || value.version === 2)
  )
    return configSchema.parse({
      ...value,
      version: 3,
      // Upgrade the former default once; retain other saved spacing choices.
      ...("menuRadius" in value && value.menuRadius === 60
        ? { menuRadius: DEFAULT_WHEEL_RADIUS }
        : {}),
    });
  return configSchema.parse(value);
}
