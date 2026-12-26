import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  CarTuning,
  RacerResult,
  RoomPlayerInfo,
  RoomStatePayload,
  TrackId,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const TOURNAMENT_ROTATION: TrackId[] = ['grand_circuit', 'night_city', 'desert_mega'];

interface InternalPlayer extends RoomPlayerInfo {
  ws: WebSocket;
}

interface InternalRoom {
  code: string;
  hostId: string;
  trackId: TrackId;
  laps: number;
  aiCount: number;
  isTournament: boolean;
  tournamentRound: number;
  tournamentTotalRounds: number;
  tournamentTracks: TrackId[];
  status: 'lobby' | 'countdown' | 'racing' | 'results';
  players: Map<string, InternalPlayer>;
  standings: Record<string, { name: string; points: number }>;
  lastResults: RacerResult[];
  finishReported: boolean;
}

const rooms = new Map<string, InternalRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generatePlayerId(): string {
  return 'p_' + Math.random().toString(36).slice(2, 10);
}

function serializeRoom(room: InternalRoom): RoomStatePayload {
  return {
    code: room.code,
    hostId: room.hostId,
    trackId: room.trackId,
    laps: room.laps,
    aiCount: room.aiCount,
    isTournament: room.isTournament,
    tournamentRound: room.tournamentRound,
    tournamentTotalRounds: room.tournamentTotalRounds,
    tournamentTracks: room.tournamentTracks,
    status: room.status,
    players: Array.from(room.players.values()).map(({ ws: _ws, ...rest }) => rest),
    standings: room.standings,
    lastResults: room.lastResults,
  };
}

function broadcastRoom(room: InternalRoom, payload: unknown, excludePlayerId?: string) {
  const raw = JSON.stringify(payload);
  for (const [pid, player] of room.players.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Bunday kodli xona topilmadi' });
      return;
    }
    res.json(serializeRoom(room));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentRoomCode: string | null = null;
    let currentPlayerId: string | null = null;

    const sendError = (message: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'error', message }));
      }
    };

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        const nickname = String(msg.nickname || 'Poygachi').trim().slice(0, 18) || 'Poygachi';
        const carId = String(msg.carId || 'apex_s200');
        const tuning = msg.tuning as CarTuning;
        const trackId = (msg.trackId as TrackId) || 'grand_circuit';
        const laps = Math.max(1, Math.min(5, Number(msg.laps || 2)));
        const aiCount = Math.max(0, Math.min(16, Number(msg.aiCount ?? 10)));
        const isTournament = Boolean(msg.isTournament);

        const code = generateRoomCode();
        const playerId = generatePlayerId();
        const room: InternalRoom = {
          code,
          hostId: playerId,
          trackId: isTournament ? TOURNAMENT_ROTATION[0] : trackId,
          laps,
          aiCount,
          isTournament,
          tournamentRound: 1,
          tournamentTotalRounds: isTournament ? 3 : 1,
          tournamentTracks: [...TOURNAMENT_ROTATION],
          status: 'lobby',
          players: new Map(),
          standings: { [playerId]: { name: nickname, points: 0 } },
          lastResults: [],
          finishReported: false,
        };

        room.players.set(playerId, {
          id: playerId,
          name: nickname,
          carId,
          tuning,
          ready: true,
          isHost: true,
          gridIndex: 0,
          connected: true,
          ws,
        });

        rooms.set(code, room);
        currentRoomCode = code;
        currentPlayerId = playerId;

        ws.send(
          JSON.stringify({
            type: 'room:joined',
            playerId,
            room: serializeRoom(room),
          })
        );
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendError('Bunday kodli xona topilmadi. Kodni tekshiring.');
          return;
        }
        if (room.players.size >= 18) {
          sendError('Xona to\'lgan (maksimal 18 o\'yinchi).');
          return;
        }
        if (room.status === 'racing') {
          sendError('Bu xonada hozir poyga ketmoqda. Tugashini kuting.');
          return;
        }

        const nickname = String(msg.nickname || 'Mehmon').trim().slice(0, 18) || 'Mehmon';
        const carId = String(msg.carId || 'apex_s200');
        const tuning = msg.tuning as CarTuning;
        const playerId = generatePlayerId();

        room.players.set(playerId, {
          id: playerId,
          name: nickname,
          carId,
          tuning,
          ready: false,
          isHost: false,
          gridIndex: room.players.size,
          connected: true,
          ws,
        });
        if (!room.standings[playerId]) {
          room.standings[playerId] = { name: nickname, points: 0 };
        }

        currentRoomCode = code;
        currentPlayerId = playerId;

        ws.send(
          JSON.stringify({
            type: 'room:joined',
            playerId,
            room: serializeRoom(room),
          })
        );
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) }, playerId);
        return;
      }

      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(currentPlayerId);
      if (!player) return;

      if (type === 'room:update') {
        if (typeof msg.carId === 'string') player.carId = msg.carId;
        if (msg.tuning) player.tuning = msg.tuning as CarTuning;
        if (typeof msg.ready === 'boolean') player.ready = msg.ready;

        if (room.hostId === currentPlayerId) {
          if (typeof msg.trackId === 'string') room.trackId = msg.trackId as TrackId;
          if (typeof msg.laps === 'number') room.laps = Math.max(1, Math.min(5, msg.laps));
          if (typeof msg.aiCount === 'number') room.aiCount = Math.max(0, Math.min(16, msg.aiCount));
          if (typeof msg.isTournament === 'boolean') {
            room.isTournament = msg.isTournament;
            room.tournamentTotalRounds = msg.isTournament ? 3 : 1;
            if (msg.isTournament) {
              room.tournamentRound = 1;
              room.trackId = room.tournamentTracks[0];
            }
          }
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:start') {
        if (room.hostId !== currentPlayerId) return;
        let idx = 0;
        for (const p of room.players.values()) {
          p.gridIndex = idx++;
        }
        room.status = 'racing';
        room.finishReported = false;
        room.lastResults = [];
        const payload = serializeRoom(room);
        broadcastRoom(room, {
          type: 'race:start',
          room: payload,
          gridSeed: Math.floor(Math.random() * 100000),
        });
        return;
      }

      if (type === 'race:telemetry') {
        broadcastRoom(
          room,
          {
            type: 'race:telemetry',
            telemetry: {
              id: currentPlayerId,
              x: Number(msg.x || 0),
              y: Number(msg.y || 0),
              z: Number(msg.z || 0),
              rotY: Number(msg.rotY || 0),
              speedKmh: Number(msg.speedKmh || 0),
              steer: Number(msg.steer || 0),
              braking: Boolean(msg.braking),
              nitro: Boolean(msg.nitro),
              lap: Number(msg.lap || 1),
              progress: Number(msg.progress || 0),
              finished: Boolean(msg.finished),
              finishTimeMs: Number(msg.finishTimeMs || 0),
            },
          },
          currentPlayerId
        );
        return;
      }

      if (type === 'race:finish') {
        if (room.finishReported) return;
        room.finishReported = true;
        const results = (msg.results as RacerResult[]) || [];
        room.lastResults = results;

        if (room.isTournament) {
          for (const r of results) {
            if (r.isHuman) {
              const pts = F1_POINTS[r.position - 1] || 0;
              if (!room.standings[r.id]) {
                room.standings[r.id] = { name: r.name, points: 0 };
              }
              room.standings[r.id].points += pts;
            }
          }
          if (room.tournamentRound < room.tournamentTotalRounds) {
            room.tournamentRound += 1;
            room.trackId = room.tournamentTracks[(room.tournamentRound - 1) % room.tournamentTracks.length];
          } else {
            // Tournament finished, reset round counter for next tournament
            room.tournamentRound = 1;
          }
        }

        room.status = 'lobby';
        for (const p of room.players.values()) {
          p.ready = p.isHost;
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        return;
      }

      if (type === 'room:leave') {
        room.players.delete(currentPlayerId);
        if (room.players.size === 0) {
          rooms.delete(room.code);
        } else {
          if (room.hostId === currentPlayerId) {
            const nextHost = room.players.values().next().value;
            if (nextHost) {
              nextHost.isHost = true;
              nextHost.ready = true;
              room.hostId = nextHost.id;
            }
          }
          broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
        }
        currentRoomCode = null;
        currentPlayerId = null;
      }
    });

    ws.on('close', () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      room.players.delete(currentPlayerId);
      if (room.players.size === 0) {
        rooms.delete(room.code);
      } else {
        if (room.hostId === currentPlayerId) {
          const nextHost = room.players.values().next().value;
          if (nextHost) {
            nextHost.isHost = true;
            nextHost.ready = true;
            room.hostId = nextHost.id;
          }
        }
        broadcastRoom(room, { type: 'room:state', room: serializeRoom(room) });
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Apex Horizon GP server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
