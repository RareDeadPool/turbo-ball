import { parentPort } from 'node:worker_threads';
import { SimMatch } from './SimMatch.js';

/**
 * Dedicated CPU Worker Thread running authoritative Rapier 3D matches completely
 * off the main WebSocket event loop. One worker can safely host many matches in parallel
 * while keeping main-thread WS pings, matchmaking, and party ops sub-millisecond.
 */
const matches = new Map(); // matchId -> SimMatch

async function createMatch(msg) {
  const { matchId, options } = msg;
  const sim = new SimMatch({
    ...options,
    onSnapshot: (snap) => {
      // Attach monotonic server timestamp for client SnapshotBuffer jitter smoothing
      snap.ts = Date.now();
      parentPort.postMessage({ type: 'snap', matchId, snap });
    },
    onMatchEnd: (summary) => {
      parentPort.postMessage({ type: 'matchEnd', matchId, summary });
    },
  });
  matches.set(matchId, sim);
  await sim.init();

  if (!matches.has(matchId)) {
    sim.dispose();
    return;
  }
  parentPort.postMessage({
    type: 'ready',
    matchId,
    roster: sim.getRosterManifest(),
  });
}

parentPort.on('message', (msg) => {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'create':
      createMatch(msg).catch((err) => {
        matches.delete(msg.matchId);
        parentPort.postMessage({
          type: 'error',
          matchId: msg.matchId,
          error: err?.message || String(err),
        });
      });
      break;
    case 'input': {
      const sim = matches.get(msg.matchId);
      sim?.applyClientInput(msg.clientId, msg.payload);
      break;
    }
    case 'botTakeover': {
      const sim = matches.get(msg.matchId);
      sim?.convertClientToBot(msg.clientId, msg.label);
      break;
    }
    case 'dispose': {
      const sim = matches.get(msg.matchId);
      if (sim) {
        sim.dispose();
        matches.delete(msg.matchId);
      }
      break;
    }
    default:
      break;
  }
});
