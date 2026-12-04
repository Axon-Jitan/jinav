// Exposes named renderer capabilities without leaking Electron primitives.
import { contextBridge, ipcRenderer } from "electron";
import {
  channels,
  type Bridge,
  type SettingsPage,
  type TooltipContent,
  type AppearancePreferences,
} from "../shared/bridge";
import type { TaskState } from "../shared/task";
// Preserve the initial label payload if React subscribes after did-finish-load.
let latestTooltip: TooltipContent | undefined;
const tooltipListeners = new Set<(content: TooltipContent) => void>();
ipcRenderer.on(channels.tooltipText, (_event, content: TooltipContent) => {
  latestTooltip = content;
  for (const callback of tooltipListeners) callback(content);
});
const bridge: Bridge = {
  bootstrap: () => ipcRenderer.invoke(channels.bootstrap),
  discover: (refresh) => ipcRenderer.invoke(channels.discover, refresh),
  manualApp: () => ipcRenderer.invoke(channels.manualApp),
  saveConfig: (config) => ipcRenderer.invoke(channels.saveConfig, config),
  shortcutCapture: (enabled) =>
    ipcRenderer.invoke(channels.shortcutCapture, enabled),
  onShortcutRecorded: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, value: string) =>
      callback(value);
    ipcRenderer.on(channels.shortcutRecorded, listener);
    return () =>
      ipcRenderer.removeListener(channels.shortcutRecorded, listener);
  },
  launch: (id, windowId) =>
    ipcRenderer.invoke(channels.launch, { id, windowId }),
  windows: () => ipcRenderer.invoke(channels.windows),
  hide: () => ipcRenderer.invoke(channels.hide),
  settings: (page) => ipcRenderer.invoke(channels.settings, page),
  onSettingsPage: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, page: SettingsPage) =>
      callback(page);
    ipcRenderer.on(channels.settingsPage, listener);
    return () => ipcRenderer.removeListener(channels.settingsPage, listener);
  },
  settingsWindow: (command) =>
    ipcRenderer.invoke(channels.settingsWindow, command),
  prompt: () => ipcRenderer.invoke(channels.prompt),
  tryMenu: () => ipcRenderer.invoke(channels.tryMenu),
  wheelApps: () => ipcRenderer.invoke(channels.wheelApps),
  onWheelChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on(channels.wheelChanged, listener);
    return () => {
      ipcRenderer.removeListener(channels.wheelChanged, listener);
    };
  },
  onAppearanceChanged: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      appearance: AppearancePreferences,
    ) => callback(appearance);
    ipcRenderer.on(channels.appearanceChanged, listener);
    return () => {
      ipcRenderer.removeListener(channels.appearanceChanged, listener);
    };
  },
  clearAppHistory: () => ipcRenderer.invoke(channels.clearAppHistory),
  pauseTask: (paused) => ipcRenderer.invoke(channels.pauseTask, paused),
  tooltip: (id, page = 0) => ipcRenderer.invoke(channels.tooltip, { id, page }),
  onTooltip: (callback) => {
    tooltipListeners.add(callback);
    if (latestTooltip) callback(latestTooltip);
    return () => {
      tooltipListeners.delete(callback);
    };
  },
  saveKey: (key) => ipcRenderer.invoke(channels.saveKey, key),
  testModel: () => ipcRenderer.invoke(channels.testModel),
  driverStatus: () => ipcRenderer.invoke(channels.driverStatus),
  startTask: (request) => ipcRenderer.invoke(channels.startTask, request),
  stopTask: () => ipcRenderer.invoke(channels.stopTask),
  approve: (allow) => ipcRenderer.invoke(channels.approve, allow),
  clearHistory: () => ipcRenderer.invoke(channels.clearHistory),
  taskState: () => ipcRenderer.invoke(channels.taskState),
  onTask: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: TaskState) =>
      callback(state);
    ipcRenderer.on(channels.task, listener);
    return () => ipcRenderer.removeListener(channels.task, listener);
  },
  chooseVerificationFile: () =>
    ipcRenderer.invoke(channels.chooseVerificationFile),
  onView: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      view: string,
      session?: string,
    ) => callback(view, session);
    ipcRenderer.on(channels.view, listener);
    return () => ipcRenderer.removeListener(channels.view, listener);
  },
  viewReady: (session) => ipcRenderer.invoke(channels.viewReady, session),
};
contextBridge.exposeInMainWorld("jinav", bridge);
