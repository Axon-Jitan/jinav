// Defines the persisted configuration contract; contains no storage operations.
import { z } from "zod";
import { MODIFIER_SHORTCUT } from "./shortcutInput";
import {
  MIN_WHEEL_RADIUS,
  MAX_WHEEL_RADIUS,
  DEFAULT_WHEEL_RADIUS,
} from "./wheelGeometry";
export const appSchema = z.object({
  id: z.string().min(1).max(2048),
  name: z.string().min(1).max(150),
  path: z.string().max(4096),
  icon: z.string().max(200000).optional(),
});
export type AppEntry = z.infer<typeof appSchema>;
export const configSchema = z.object({
  version: z.literal(3),
  apps: z
    .array(appSchema)
    .refine(
      (entries) => new Set(entries.map((e) => e.id)).size === entries.length,
      "Choose distinct applications",
    ),
  appSource: z
    .enum(["selected", "recent", "frequent", "running", "pinned-recent"])
    .default("selected"),
  recentWheelSize: z.number().int().min(1).max(24).default(6),
  showAsk: z.boolean().default(false),
  activationStyle: z.enum(["toggle", "open", "hold"]).default("hold"),
  iconSize: z.enum(["small", "medium", "large"]).default("medium"),
  menuBackground: z.enum(["none", "soft", "solid"]).default("none"),
  appNames: z.enum(["hover", "hidden", "always"]).default("hover"),
  labelPosition: z.enum(["auto", "top", "bottom"]).default("auto"),
  labelDirection: z.enum(["radial", "horizontal", "custom"]).default("radial"),
  labelAngle: z.number().int().min(-90).max(90).default(0),
  theme: z.enum(["light", "dark", "system"]).default("light"),
  menuRadius: z
    .number()
    .int()
    .min(MIN_WHEEL_RADIUS)
    .max(MAX_WHEEL_RADIUS)
    .default(DEFAULT_WHEEL_RADIUS),
  startQuietly: z.boolean().default(true),
  readyNotified: z.boolean().default(false),
  guideSeen: z.boolean().default(false),
  allowedApps: z
    .array(appSchema)
    .refine(
      (entries) => new Set(entries.map((e) => e.id)).size === entries.length,
      "Choose distinct allowed applications",
    )
    .default([]),
  appAccess: z.enum(["selected", "all"]).default("selected"),
  pauseOnUserInput: z.boolean().default(true),
  confirmExternal: z.literal(true).default(true),
  confirmDeletion: z.literal(true).default(true),
  keepTaskHistory: z.boolean().default(false),
  shortcut: z.string().min(1).max(100),
  launchOnLogin: z.boolean(),
  reducedMotion: z.boolean(),
  aiEnabled: z.boolean(),
  cloudConsent: z.boolean(),
  appCatalogConsent: z.boolean().default(false),
  physicalInput: z.boolean(),
  provider: z.enum(["anthropic", "openai"]).default("anthropic"),
  model: z.string().min(1).max(150),
  endpoint: z
    .string()
    .url()
    .refine(
      (s) =>
        s.startsWith("https://") ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(s),
    ),
  maxSteps: z.number().int().min(1).max(100),
  maxSeconds: z.number().int().min(10).max(1800),
  maxTokens: z.number().int().min(1000).max(100000),
});
export type Config = z.infer<typeof configSchema>;
export const defaultConfig: Config = {
  version: 3,
  apps: [],
  appSource: "selected",
  recentWheelSize: 6,
  showAsk: false,
  activationStyle: "hold",
  iconSize: "medium",
  menuBackground: "none",
  appNames: "hover",
  labelPosition: "auto",
  labelDirection: "radial",
  labelAngle: 0,
  theme: "light",
  menuRadius: DEFAULT_WHEEL_RADIUS,
  startQuietly: true,
  readyNotified: false,
  guideSeen: false,
  allowedApps: [],
  appAccess: "selected",
  pauseOnUserInput: true,
  confirmExternal: true,
  confirmDeletion: true,
  keepTaskHistory: false,
  shortcut: MODIFIER_SHORTCUT,
  launchOnLogin: false,
  reducedMotion: false,
  aiEnabled: false,
  cloudConsent: false,
  appCatalogConsent: false,
  physicalInput: false,
  provider: "anthropic",
  model: "claude-sonnet-4-5",
  endpoint: "https://api.anthropic.com/v1/messages",
  maxSteps: 25,
  maxSeconds: 180,
  maxTokens: 20000,
};
