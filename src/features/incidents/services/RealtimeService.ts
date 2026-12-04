import ENDPOINT from '@/src/core/constants/endpoints';
import TokenStorageService from '@/src/core/services/TokenStorageService';
import {
  DispatchStatus,
  IncidentStatus,
  PositionDto,
  ResponderStatus,
} from '../models/IncidentModels';

export type IncidentUpdatedWsEvent = {
  type: 'incident.updated';
  eventId: string;
  sequence: number;
  incidentId: string;
  status?: IncidentStatus;
  dispatchStatus?: DispatchStatus;
  notifiedRespondersCount?: number | null;
  responderId?: string;
  responderStatus?: ResponderStatus;
  occurredAt: string;
};

export type ResponderLocationUpdatedWsEvent = {
  type: 'responder.location.updated';
  eventId: string;
  sequence: number;
  incidentId: string;
  missionId?: string;
  responderId: string;
  status: ResponderStatus;
  position?: PositionDto;
  distanceDirectMeters?: number;
  routeGeoJson?: {
    type: string;
    coordinates: number[][];
  };
  routeLengthMeters?: number;
};

export type RealtimeCallbacks = {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onIncidentUpdated?: (event: IncidentUpdatedWsEvent) => void;
  onResponderLocationUpdated?: (event: ResponderLocationUpdatedWsEvent) => void;
};

/**
 * Authenticated WebSocket client for /api/v1/realtime.
 * Sends JWT inside an AUTH frame (never in the URL) and deduplicates/orders by sequence.
 */
class RealtimeService {
  private ws: WebSocket | null = null;
  private isAuthenticated = false;
  private isClosedManually = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private subscriptions = new Set<string>();
  private scopedSubscriptions = new Map<string, Set<string>>();
  private lastSequences = new Map<string, number>();
  private seenEventIds = new Set<string>();
  private callbacks: RealtimeCallbacks = {};
  private listeners = new Set<RealtimeCallbacks>();

  connect(callbacks: RealtimeCallbacks): void {
    this.callbacks = callbacks;
    this.isClosedManually = false;
    this.openSocket();
  }

  /**
   * Register an additional realtime listener without overwriting the primary connect() callbacks.
   * Ensures the socket is connected and returns an unsubscribe cleanup function.
   */
  addListener(callbacks: RealtimeCallbacks): () => void {
    this.listeners.add(callbacks);
    this.isClosedManually = false;
    this.openSocket();
    return () => {
      this.listeners.delete(callbacks);
    };
  }

  private emit<K extends keyof RealtimeCallbacks>(
    key: K,
    ...args: Parameters<NonNullable<RealtimeCallbacks[K]>>
  ): void {
    const primaryFn = this.callbacks[key] as ((...a: any[]) => void) | undefined;
    primaryFn?.(...args);
    this.listeners.forEach((listener) => {
      const fn = listener[key] as ((...a: any[]) => void) | undefined;
      fn?.(...args);
    });
  }

  private async openSocket(): Promise<void> {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const token = await TokenStorageService.getAccessToken();
    if (!token || this.isClosedManually) {
      return;
    }

    try {
      const socket = new WebSocket(ENDPOINT.realtimeWsUrl);
      this.ws = socket;
      this.isAuthenticated = false;

      socket.onopen = () => {
        this.reconnectAttempts = 0;
        TokenStorageService.getAccessToken()
          .then((latestToken) => {
            if (latestToken && socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'AUTH', token: latestToken }));
            }
          })
          .catch(() => {
            // ignore
          });
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data.type === 'AUTHENTICATED') {
            this.isAuthenticated = true;
            this.emit('onConnected');
            this.subscriptions.forEach((incidentId) => {
              this.sendSubscribe(incidentId);
            });
            return;
          }

          if (data.type === 'incident.updated' || data.type === 'responder.location.updated') {
            const eventId: string | undefined = data.eventId;
            if (eventId && this.seenEventIds.has(eventId)) {
              return;
            }
            if (eventId) {
              this.seenEventIds.add(eventId);
              if (this.seenEventIds.size > 500) {
                const first = this.seenEventIds.values().next().value;
                if (first) this.seenEventIds.delete(first);
              }
            }

            const seqKey = `${data.type}:${data.incidentId}:${data.responderId ?? ''}`;
            const seq = typeof data.sequence === 'number' ? data.sequence : 0;
            const prevSeq = this.lastSequences.get(seqKey) ?? 0;
            if (seq > 0 && seq <= prevSeq) {
              return;
            }
            if (seq > 0) {
              this.lastSequences.set(seqKey, seq);
            }

            if (data.type === 'incident.updated') {
              this.emit('onIncidentUpdated', data as IncidentUpdatedWsEvent);
            } else {
              this.emit('onResponderLocationUpdated', data as ResponderLocationUpdatedWsEvent);
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (event) => {
        console.warn(
          `[RealtimeService] WebSocket closed: ${JSON.stringify({
            url: ENDPOINT.realtimeWsUrl,
            code: event?.code,
            reason: event?.reason,
            wasClean: event?.wasClean,
          })}`
        );
        this.isAuthenticated = false;
        this.ws = null;
        this.emit('onDisconnected');
        if (!this.isClosedManually) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = (event: any) => {
        console.warn(
          `[RealtimeService] WebSocket error: ${JSON.stringify({
            url: ENDPOINT.realtimeWsUrl,
            message: event?.message ?? String(event),
          })}`
        );
        // onclose handles reconnect
      };
    } catch {
      if (!this.isClosedManually) {
        this.scheduleReconnect();
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    const delayMs = Math.min(30_000, 1_000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, delayMs);
  }

  setSubscriptions(incidentIds: string[]): void {
    this.setScopedSubscriptions('default', incidentIds);
  }

  setScopedSubscriptions(scope: string, incidentIds: string[]): void {
    if (incidentIds.length === 0) {
      this.scopedSubscriptions.delete(scope);
    } else {
      this.scopedSubscriptions.set(scope, new Set(incidentIds));
    }

    const next = new Set<string>();
    this.scopedSubscriptions.forEach((ids) => {
      ids.forEach((id) => next.add(id));
    });

    this.subscriptions.forEach((existing) => {
      if (!next.has(existing)) {
        this.sendUnsubscribe(existing);
      }
    });
    next.forEach((id) => {
      if (!this.subscriptions.has(id)) {
        this.sendSubscribe(id);
      }
    });
    this.subscriptions = next;
  }

  private sendSubscribe(incidentId: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isAuthenticated) {
      this.ws.send(JSON.stringify({ type: 'SUBSCRIBE', incidentId }));
    }
  }

  private sendUnsubscribe(incidentId: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isAuthenticated) {
      this.ws.send(JSON.stringify({ type: 'UNSUBSCRIBE', incidentId }));
    }
  }

  disconnect(): void {
    this.isClosedManually = true;
    this.isAuthenticated = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export default new RealtimeService();
