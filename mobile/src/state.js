import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { request } from "./api";

export const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);

export function useSocketEvent(event, handler) {
  const { socket } = useSession();
  useEffect(() => {
    socket?.on(event, handler);
    return () => { socket?.off(event, handler); };
  }, [event, handler, socket]);
}

export function usePage(path, enabled = true) {
  const [page, setPage] = useState({ items: [], cursor: null, phase: "initial", error: "" });
  const state = useRef({ cursor: null, request: null });

  const load = useCallback(async (phase) => {
    if (!path || !enabled) return;
    const current = state.current;
    if (phase === "more" && (current.request || !current.cursor)) return;
    current.request?.abort();
    const controller = new AbortController();
    current.request = controller;
    if (phase !== "more") current.cursor = null;
    setPage(previous => ({ ...previous, cursor: current.cursor, phase, error: "" }));
    try {
      const separator = path.includes("?") ? "&" : "?";
      const url = current.cursor ? `${path}${separator}cursor=${encodeURIComponent(current.cursor)}` : path;
      const data = await request(url, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const nextCursor = data.hasMore && data.nextCursor !== current.cursor ? data.nextCursor || null : null;
      current.cursor = nextCursor;
      setPage(previous => {
        const combined = phase === "more" ? [...previous.items, ...data.data] : data.data;
        const items = [...new Map(combined.map(item => [item._id, item])).values()];
        return { items, cursor: nextCursor, phase: "", error: "" };
      });
    } catch (error) {
      if (!controller.signal.aborted) setPage(previous => ({ ...previous, phase: "", error: error.message }));
    } finally {
      if (current.request === controller) current.request = null;
    }
  }, [enabled, path]);

  useEffect(() => {
    const current = state.current;
    current.cursor = null;
    setPage({ items: [], cursor: null, phase: "initial", error: "" });
    load("initial");
    return () => current.request?.abort();
  }, [load]);

  const more = useCallback(() => load("more"), [load]);
  const refresh = useCallback(() => load("refresh"), [load]);
  const remove = useCallback(id => setPage(p => ({ ...p, items: p.items.filter(item => item._id !== id) })), []);
  const update = useCallback((id, fields) => setPage(p => ({
    ...p, items: p.items.map(item => item._id === id ? { ...item, ...fields } : item),
  })), []);
  return { ...page, more, refresh, remove, update };
}

export function author(profile) {
  return { username: profile.username, photoURL: profile.photoURL || "" };
}
