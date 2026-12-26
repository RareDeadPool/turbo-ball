import { WebSocketServer } from 'ws';
import { RoomManager } from './RoomManager.js';

/**
 * Attaches the TurboBall multiplayer WebSocket server cleanly onto an existing Node HTTP server
 * at path `/ws`, leaving Vite HMR or static routes completely untouched.
 */
export function attachMultiplayerWS(httpServer, { path = '/ws' } = {}) {
  const manager = new RoomManager();
  const wss = new WebSocketServer({ noServer: true });

  const onUpgrade = (req, socket, head) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname !== path) return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  };

  httpServer.on('upgrade', onUpgrade);

  wss.on('connection', (ws) => {
    const client = manager.registerClient(ws);
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      manager.handleMessage(client.id, msg);
    });

    ws.on('close', () => {
      manager.handleDisconnect(client.id);
    });

    ws.on('error', () => {
      manager.handleDisconnect(client.id);
    });
  });

  // Heartbeat cleans up dead sockets without leaking rooms/queues
  const hb = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25000);

  const close = () => {
    clearInterval(hb);
    httpServer.off('upgrade', onUpgrade);
    for (const m of manager.matches.values()) m.sim?.dispose();
    manager.matches.clear();
    wss.close();
  };

  return { wss, manager, close };
}
