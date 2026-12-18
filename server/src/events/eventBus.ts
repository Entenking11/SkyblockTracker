import type { Request, Response } from 'express';

export type ServerEventKind = 'profile-sync' | 'mayor-sync' | 'wiki-sync' | 'settings-updated';

interface SseClient {
  id: number;
  res: Response;
}

/**
 * Lightweight Server-Sent Events (SSE) broadcaster so background sync jobs
 * push state updates immediately without 60s frontend polling.
 */
export class ServerEventBus {
  private clients = new Map<number, SseClient>();
  private nextClientId = 1;
  private keepAliveTimer: NodeJS.Timeout | null = null;

  public registerClient(req: Request, res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const id = this.nextClientId++;
    this.clients.set(id, { id, res });

    try {
      res.write(`event: connected\ndata: ${JSON.stringify({ timestamp: Date.now() })}\n\n`);
    } catch {
      this.clients.delete(id);
      return;
    }

    if (!this.keepAliveTimer) {
      this.keepAliveTimer = setInterval(() => {
        for (const [cid, client] of this.clients.entries()) {
          try {
            client.res.write(': ping\n\n');
          } catch {
            this.clients.delete(cid);
          }
        }
      }, 25_000);
      this.keepAliveTimer.unref();
    }

    req.on('close', () => {
      this.clients.delete(id);
      if (this.clients.size === 0 && this.keepAliveTimer) {
        clearInterval(this.keepAliveTimer);
        this.keepAliveTimer = null;
      }
    });
  }

  public emitStateUpdated(reason: ServerEventKind): void {
    if (this.clients.size === 0) return;
    const payload = JSON.stringify({ reason, timestamp: Date.now() });
    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(`event: state-updated\ndata: ${payload}\n\n`);
      } catch {
        this.clients.delete(id);
      }
    }
  }

  public closeAll(): void {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    for (const client of this.clients.values()) {
      try {
        client.res.end();
      } catch {
        // Ignore
      }
    }
    this.clients.clear();
  }
}
