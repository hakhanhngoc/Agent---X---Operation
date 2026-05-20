import { useEffect, useRef } from "react";
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { useQueryClient } from "@tanstack/react-query";
import type { CiHealth } from "@/types/monitoring";
import { MON_KEY } from "./useMonitoring";

/**
 * Subscribe `/topic/ci/{ciId}/health` qua STOMP. Mỗi message → invalidate health query
 * và set cache trực tiếp để UI cập nhật tức thì.
 *
 * Pilot: WS không yêu cầu auth (Phase 9 sẽ token-protect). Endpoint: /ws (SockJS fallback).
 */
export function useHealthSocket(ciId: number | undefined) {
  const qc = useQueryClient();
  const clientRef = useRef<Client | null>(null);

  useEffect(() => {
    if (ciId == null) return;
    const base = window.location.origin.replace(/\/$/, "");
    const client = new Client({
      webSocketFactory: () => new SockJS(base + "/ws") as unknown as WebSocket,
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: () => {},
      onConnect: () => {
        client.subscribe(`/topic/ci/${ciId}/health`, (msg) => {
          try {
            const health = JSON.parse(msg.body) as CiHealth;
            qc.setQueryData([...MON_KEY, "health", ciId], health);
          } catch {
            // ignore parse errors
          }
        });
      },
    });
    client.activate();
    clientRef.current = client;
    return () => {
      client.deactivate().catch(() => {});
      clientRef.current = null;
    };
  }, [ciId, qc]);
}
