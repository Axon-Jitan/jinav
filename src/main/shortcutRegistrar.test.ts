// Verifies shortcut replacement preserves a usable fallback.
import { expect, it, vi } from "vitest";
import { ShortcutRegistrar } from "./shortcutRegistrar";
it("registers the native modifier chord only when its live capability is ready", () => {
  let ready = false;
  const api = { register: vi.fn(() => true), unregister: vi.fn() };
  const toggle = vi.fn();
  const registrar = new ShortcutRegistrar(api, toggle, () => ready);
  expect(registrar.replace("Ctrl+Space")).toBe(true);
  expect(registrar.replace("Shift+Ctrl+Alt")).toBe(false);
  expect(registrar.current).toBe("Ctrl+Space");
  expect(api.unregister).not.toHaveBeenCalled();
  ready = true;
  expect(registrar.replace("Shift+Ctrl+Alt")).toBe(true);
  expect(api.unregister).toHaveBeenCalledWith("Ctrl+Space");
  expect(api.register).toHaveBeenCalledTimes(1);
  registrar.modifierShortcut("Ctrl+Alt+Shift");
  expect(toggle).toHaveBeenCalledOnce();
  registrar.capture = vi.fn(() => true);
  registrar.modifierShortcut("Ctrl+Alt+Shift");
  expect(toggle).toHaveBeenCalledOnce();
  expect(registrar.capture).toHaveBeenCalledWith("Ctrl+Alt+Shift");
  ready = false;
  registrar.modifierShortcut("Ctrl+Alt+Shift");
  expect(toggle).toHaveBeenCalledOnce();
});
it("retains the modifier chord when a replacement conflicts, without calling Electron with a modifier-only accelerator", () => {
  const api = { register: vi.fn(() => false), unregister: vi.fn() };
  const registrar = new ShortcutRegistrar(api, vi.fn(), () => true);
  expect(registrar.replace("Ctrl+Alt+Shift")).toBe(true);
  expect(registrar.replace("Shift+Alt+Ctrl")).toBe(true);
  expect(api.unregister).not.toHaveBeenCalled();
  expect(registrar.replace("Ctrl+J")).toBe(false);
  expect(registrar.current).toBe("Shift+Alt+Ctrl");
  expect(api.unregister).not.toHaveBeenCalled();
});
it("routes an existing shortcut into the focused recorder without removing its registration", () => {
  let pressed: (() => void) | undefined;
  const callback = vi.fn(),
    captured = vi.fn(() => true),
    unregister = vi.fn();
  const registrar = new ShortcutRegistrar(
    {
      register: (_key, handler) => {
        pressed = handler;
        return true;
      },
      unregister,
    },
    callback,
  );
  registrar.replace("Alt+Shift+Space");
  registrar.capture = captured;
  pressed?.();
  expect(captured).toHaveBeenCalledWith("Alt+Shift+Space");
  expect(callback).not.toHaveBeenCalled();
  expect(unregister).not.toHaveBeenCalled();
  registrar.capture = () => false;
  pressed?.();
  expect(callback).toHaveBeenCalledOnce();
  registrar.capture = undefined;
  pressed?.();
  expect(callback).toHaveBeenCalledTimes(2);
});
it("ignores repeated native key-down until a release event", () => {
  let pressed: (() => void) | undefined;
  const callback = vi.fn();
  const registrar = new ShortcutRegistrar(
    {
      register: (_key, handler) => {
        pressed = handler;
        return true;
      },
      unregister: vi.fn(),
    },
    callback,
  );
  registrar.trackRelease(true);
  registrar.replace("Ctrl+Alt+Space");
  pressed?.();
  pressed?.();
  pressed?.();
  expect(callback).toHaveBeenCalledOnce();
  registrar.release();
  pressed?.();
  expect(callback).toHaveBeenCalledTimes(2);
});
it("retains the old registration on conflict", () => {
  const api = {
    register: vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false),
    unregister: vi.fn(),
  };
  const service = new ShortcutRegistrar(api, () => {});
  expect(service.replace("Alt+Shift+Space")).toBe(true);
  expect(service.replace("Ctrl+X")).toBe(false);
  expect(service.current).toBe("Alt+Shift+Space");
  expect(api.unregister).not.toHaveBeenCalled();
});
it("unregisters old only after registering replacement", () => {
  const events: string[] = [];
  const service = new ShortcutRegistrar(
    {
      register: (key) => {
        events.push("register " + key);
        return true;
      },
      unregister: (key) => {
        events.push("unregister " + key);
      },
    },
    () => {},
  );
  service.replace("A");
  service.replace("B");
  expect(events).toEqual(["register A", "register B", "unregister A"]);
});

it("holds the modifier menu until release without a release-triggered reopen", () => {
  const callback = vi.fn(),
    start = vi.fn(),
    end = vi.fn();
  const registrar = new ShortcutRegistrar(
    { register: vi.fn(() => true), unregister: vi.fn() },
    callback,
    () => true,
    { enabled: () => true, start, end },
  );
  registrar.replace("Ctrl+Alt+Shift");
  registrar.modifierHold(true);
  registrar.modifierHold(true);
  expect(start).toHaveBeenCalledOnce();
  registrar.modifierHold(false);
  registrar.release();
  registrar.modifierShortcut("Ctrl+Alt+Shift");
  expect(end).toHaveBeenCalledOnce();
  expect(callback).not.toHaveBeenCalled();
});
it("keeps hold activation out of shortcut recording", () => {
  const start = vi.fn(),
    capture = vi.fn(() => true);
  const registrar = new ShortcutRegistrar(
    { register: vi.fn(() => true), unregister: vi.fn() },
    vi.fn(),
    () => true,
    { enabled: () => true, start, end: vi.fn() },
  );
  registrar.replace("Ctrl+Alt+Shift");
  registrar.capture = capture;
  registrar.modifierHold(true);
  registrar.modifierHold(false);
  registrar.modifierShortcut("Ctrl+Alt+Shift");
  expect(start).not.toHaveBeenCalled();
  expect(capture).toHaveBeenCalledWith("Ctrl+Alt+Shift");
});
it("holds conventional shortcuts once until a native release", () => {
  let pressed = () => {};
  const start = vi.fn(),
    end = vi.fn();
  const registrar = new ShortcutRegistrar(
    {
      register: (_key, fn) => {
        pressed = fn;
        return true;
      },
      unregister: vi.fn(),
    },
    vi.fn(),
    () => true,
    { enabled: () => true, start, end },
  );
  registrar.trackRelease(true);
  registrar.replace("Ctrl+Space");
  pressed();
  pressed();
  expect(start).toHaveBeenCalledOnce();
  registrar.release();
  registrar.release();
  expect(end).toHaveBeenCalledOnce();
});
