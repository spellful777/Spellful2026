/**
 * useMessengerSSE
 *
 * Opens a Server-Sent Events connection to /api/stream/messages and dispatches
 * real-time events to the Messenger page.
 *
 * Replaces the 3 s message poll, 2 s typing poll, and 5 s read-receipt poll
 * with a single long-lived connection. Falls back to polling if SSE is
 * unavailable (e.g. the browser is offline or the server returns non-200).
 *
 * Reconnect strategy:
 *   - EventSource reconnects automatically on network drop (browser built-in).
 *   - We track `isConnected` so the UI can show an offline indicator.
 *   - On reconnect we trigger a full refresh so any messages missed during
 *     the gap are fetched immediately.
 */
import { apiOrigin } from '@/lib/native-api';
import { useEffect, useRef } from 'react';

export interface MessengerSseEvent {
  type:
    | 'new_message'
    | 'message_update'
    | 'group_message'
    | 'typing'
    | 'read_receipt'
    | 'presence_update'
    | 'unread_count'
    | 'request_update'
    | 'ping';
  payload?: {
    conversationId?: number;
    action?: 'edit' | 'delete' | 'hide' | 'reaction' | 'clear' | 'trash' | 'block';
    status?: 'pending' | 'accepted' | 'declined';
    groupId?: number;
    senderId?: string;
    messageId?: number;
    isMine?: boolean;
    userId?: string;
    online?: boolean;
    readBy?: string;
    count?: number;
  };
}

interface Options {
  /** Called for every non-ping event. */
  onEvent: (event: MessengerSseEvent) => void;
  /** Called when the connection opens or reconnects. */
  onConnect?: () => void;
  /** Called when the connection drops. */
  onDisconnect?: () => void;
  /** Set false to skip opening the stream (e.g. user not signed in). */
  enabled?: boolean;
  userId?: string;
}

export function useMessengerSSE({ onEvent, onConnect, onDisconnect, userId, enabled = true }: Options): void {
  const esRef = useRef<EventSource | null>(null);
  const onEventRef = useRef(onEvent);
  const onConnectRef = useRef(onConnect);
  const onDisconnectRef = useRef(onDisconnect);

  // Keep refs current without re-running the effect
  onEventRef.current = onEvent;
  onConnectRef.current = onConnect;
  onDisconnectRef.current = onDisconnect;

  useEffect(() => {
    if (!enabled || !('EventSource' in window)) return;
    let stopped = false;
    function close() {
      esRef.current?.close();
      esRef.current = null;
    }
    const stop = () => { stopped = true; close(); };
    function update() {
      if (stopped) return;
      if (document.hidden || !navigator.onLine) {
        close();
        onDisconnectRef.current?.();
        return;
      }
      if (esRef.current && esRef.current.readyState !== EventSource.CLOSED) return;
      close();
      const es = new EventSource(apiOrigin + '/api/stream/messages', { withCredentials: true });
      esRef.current = es;
      es.onopen = () => { if (esRef.current === es) onConnectRef.current?.(); };
      es.onmessage = ({ data }) => {
        if (esRef.current !== es) return;
        try {
          const event = JSON.parse(data) as MessengerSseEvent;
          if (event.type !== 'ping') onEventRef.current(event);
        } catch { /* Ignore malformed events. */ }
      };
      es.onerror = () => { if (esRef.current === es) onDisconnectRef.current?.(); };
    }
    update();
    document.addEventListener('visibilitychange', update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener('spellful:sign-out', stop);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener('spellful:sign-out', stop);
    };
  }, [enabled, userId]);
}
