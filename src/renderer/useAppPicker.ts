// Stages app choices; cached discovery stays usable while a bounded refresh runs.
import { useEffect, useRef, useState } from "react";
import type { AppEntry } from "../shared/config";
import { pickerApps } from "../shared/pickerApps";
import { appDisplayName } from "../shared/appDisplayName";
import {
  sameApplication,
  includeApp,
  toggleAppSelection,
  toggleVisibleApps,
} from "../shared/appSelection";
export function useAppPicker(
  selected: readonly AppEntry[],
  onError: (message: string) => void,
) {
  const [entries, setEntries] = useState<AppEntry[]>([]);
  const [staged, setStaged] = useState([...selected]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [showUtilities, setShowUtilities] = useState(false);
  const [revision, setRevision] = useState(0);
  const mounted = useRef(true);
  const manualEntries = useRef<AppEntry[]>([]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let alive = true,
      freshSettled = false;
    const merge = (apps: AppEntry[]) =>
      manualEntries.current.reduce((all, app) => includeApp(all, app), apps);
    // Existing genuine app metadata appears immediately; an explicit refresh follows.
    void window.jinav
      .discover(false)
      .then((result) => {
        if (!alive || freshSettled || !result.ok) return;
        setEntries(merge(result.value));
        setLoading(false);
      })
      .catch(() => {
        /* The fresh request supplies the actionable error. */
      });
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(
        () =>
          reject(
            new Error(
              "Apps did not respond. Refresh the list or browse for an app.",
            ),
          ),
        50000,
      );
    });
    void Promise.race([window.jinav.discover(true), deadline])
      .then((result) => {
        if (!alive) return;
        freshSettled = true;
        if (result.ok) {
          setEntries(merge(result.value));
          setError("");
        } else setError(result.error);
      })
      .catch((reason) => {
        if (alive) {
          freshSettled = true;
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load apps. Please refresh the list.",
          );
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (alive) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      alive = false;
      clearTimeout(timeout);
    };
  }, [revision]);
  const refresh = () => {
    setError("");
    setRefreshing(true);
    setLoading(entries.length === 0);
    setRevision((current) => current + 1);
  };
  const toggle = (entry: AppEntry) =>
    setStaged((current) => toggleAppSelection(current, entry));
  const manual = async () => {
    if (manualBusy) return;
    setManualBusy(true);
    try {
      const result = await window.jinav.manualApp();
      if (!mounted.current) return;
      if (!result.ok) {
        setError(result.error);
        onError(result.error);
      } else if (result.value) {
        const entry = result.value;
        manualEntries.current = includeApp(manualEntries.current, entry);
        setEntries((current) => includeApp(current, entry));
        const known = entries.find((app) => sameApplication(app, entry));
        setQuery(appDisplayName(known?.name ?? entry.name));
        setStaged((current) => includeApp(current, entry));
        setLoading(false);
        setError("");
      }
    } catch (reason) {
      if (mounted.current)
        setError(
          reason instanceof Error
            ? reason.message
            : "The app picker could not open. Please try again.",
        );
    } finally {
      if (mounted.current) setManualBusy(false);
    }
  };
  const changed =
    staged.length !== selected.length ||
    staged.some((app, i) => app.id !== selected[i]?.id);
  const visible = pickerApps(entries, query, showUtilities, [
    ...selected.map((entry) => entry.id),
    ...entries
      .filter((entry) => selected.some((app) => sameApplication(app, entry)))
      .map((entry) => entry.id),
  ]);
  const isSelected = (entry: AppEntry) =>
    staged.some((app) => sameApplication(app, entry));
  const allShownSelected =
    visible.entries.length > 0 && visible.entries.every(isSelected);
  const selectShown = () =>
    setStaged((current) => toggleVisibleApps(current, visible.entries));
  return {
    ...visible,
    allShownSelected,
    selectShown,
    staged,
    query,
    setQuery,
    loading,
    refreshing,
    error,
    refresh,
    saving,
    setSaving,
    manualBusy,
    showUtilities,
    setShowUtilities,
    toggle,
    isSelected,
    manual,
    changed,
  };
}
