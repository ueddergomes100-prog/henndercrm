"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchWhatsAppInbox,
  fetchWhatsAppMessages,
  type WhatsAppInboxQuery,
} from "./service";
import type { WhatsAppInboxResponse, WhatsAppMessagesResponse } from "./types";

const INBOX_REFRESH_INTERVAL_MS = 20_000;
const THREAD_REFRESH_INTERVAL_MS = 10_000;

export function useWhatsAppInbox(query: WhatsAppInboxQuery) {
  const { sellerId, filter, search, page, pageSize } = query;
  const [data, setData] = useState<WhatsAppInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let controller: AbortController | null = null;

    // So atualiza estado depois do await (regra react-hooks/set-state-in-effect).
    const load = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const next = await fetchWhatsAppInbox({ sellerId, filter, search, page, pageSize }, current.signal);
        if (current.signal.aborted) return;
        setData(next);
        setError("");
        setUpdatedAt(new Date().toISOString());
      } catch (nextError) {
        if (current.signal.aborted) return;
        setError(nextError instanceof Error ? nextError.message : "Não foi possível carregar as conversas.");
      } finally {
        if (!current.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load();
    const interval = window.setInterval(() => void load(), INBOX_REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
      controller?.abort();
    };
  }, [sellerId, filter, search, page, pageSize, reloadKey]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setReloadKey((current) => current + 1);
  }, []);

  return { data, loading, refreshing, error, updatedAt, refresh };
}

type ThreadState = {
  conversationId: string;
  thread?: WhatsAppMessagesResponse;
  error?: string;
};

export function useWhatsAppThread(conversationId: string | null) {
  const [state, setState] = useState<ThreadState | null>(null);

  useEffect(() => {
    if (!conversationId) return;
    let controller: AbortController | null = null;

    const load = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const thread = await fetchWhatsAppMessages(conversationId, current.signal);
        if (!current.signal.aborted) setState({ conversationId, thread });
      } catch (nextError) {
        if (current.signal.aborted) return;
        const error = nextError instanceof Error ? nextError.message : "Não foi possível carregar a conversa.";
        setState((previous) => ({
          conversationId,
          thread: previous?.conversationId === conversationId ? previous.thread : undefined,
          error,
        }));
      }
    };

    void load();
    const interval = window.setInterval(() => void load(), THREAD_REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
      controller?.abort();
    };
  }, [conversationId]);

  // Ignora o estado de uma conversa anterior enquanto a nova carrega.
  const current = state && state.conversationId === conversationId ? state : null;
  return {
    thread: current?.thread ?? null,
    loading: Boolean(conversationId) && !current,
    error: current?.error ?? "",
  };
}
