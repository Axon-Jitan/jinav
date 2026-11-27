// Replaces shortcuts transactionally without removing a working registration on conflict.
import { MODIFIER_SHORTCUT, shortcutInput } from "../shared/shortcutInput";
export interface ShortcutApi {
  register(key: string, callback: () => void): boolean;
  unregister(key: string): void;
}
export class ShortcutRegistrar {
  current = "";
  private latched = false;
  private tracksRelease = false;
  capture: ((key: string) => boolean) | undefined;
  trackRelease(enabled: boolean) {
    this.tracksRelease = enabled;
    this.latched = false;
  }
  private holding = false;
  release() {
    this.latched = false;
    if (this.holding) {
      this.holding = false;
      this.hold?.end();
    }
  }
  modifierHold(active: boolean) {
    if (
      shortcutInput(this.current) !== MODIFIER_SHORTCUT ||
      !this.modifierAvailable()
    )
      return;
    if (!active) {
      this.release();
      return;
    }
    if (this.capture || !this.hold?.enabled() || this.holding) return;
    this.holding = true;
    this.hold.start();
  }
  constructor(
    private readonly api: ShortcutApi,
    private readonly callback: () => void,
    private readonly modifierAvailable: () => boolean = () => false,
    private readonly hold?: {
      enabled: () => boolean;
      start: () => void;
      end: () => void;
    },
  ) {}
  modifierShortcut(key: typeof MODIFIER_SHORTCUT) {
    if (!this.modifierAvailable()) return;
    if (this.capture?.(key)) return;
    if (shortcutInput(this.current) === key && !this.hold?.enabled())
      this.callback();
  }
  replace(next: string): boolean {
    const modifierOnly = shortcutInput(next) === MODIFIER_SHORTCUT;
    if (modifierOnly && !this.modifierAvailable()) return false;
    if (next === this.current) return true;
    if (modifierOnly) {
      if (this.current && shortcutInput(this.current) !== MODIFIER_SHORTCUT)
        this.api.unregister(this.current);
      this.current = next;
      return true;
    }
    try {
      if (
        !this.api.register(next, () => {
          if (this.tracksRelease && this.latched) return;
          this.latched = true;
          if (this.capture?.(next)) return;
          if (this.hold?.enabled()) {
            this.holding = true;
            this.hold.start();
          } else this.callback();
        })
      )
        return false;
    } catch {
      return false;
    }
    if (this.current && shortcutInput(this.current) !== MODIFIER_SHORTCUT)
      this.api.unregister(this.current);
    this.current = next;
    return true;
  }
}
