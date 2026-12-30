import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import Redis from "ioredis";
import http from "node:http";

const PORT = Number(process.env.PORT || 8080);
const SECRET = process.env.SIGNALING_SECRET;
const REDIS_URL = process.env.REDIS_URL;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(v => v.trim()).filter(Boolean);
const NODE_ID = process.env.RAILWAY_REPLICA_ID || randomUUID();
if (!SECRET || SECRET.length < 32) throw new Error("SIGNALING_SECRET must contain at least 32 characters");
if (!REDIS_URL) throw new Error("REDIS_URL is required for multi-instance signaling");

const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
const subscriber = new Redis(REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
const CHANNEL = "oriant-calls:signaling:v1";
const rooms = new Map();
const PRESENCE_TTL = 90;
const PRESENCE_MS = PRESENCE_TTL * 1000;

function verifyToken(token) {
  try {
    const [head, payload, signature] = token.split(".");
    if (!head || !payload || !signature) return null;
    const expected = createHmac("sha256", SECRET).update(head + "." + payload).digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    if (!claims.room || !claims.participantId) return null;
    return claims;
  } catch { return null; }
}

const roomKey = room => `oriant:room:${room}:members`;
const participantKey = (room, id) => `oriant:room:${room}:participant:${id}`;

const registerScript = `
  local members = KEYS[1]
  local participant = KEYS[2]
  local now = tonumber(ARGV[1])
  local expires = tonumber(ARGV[2])
  local id = ARGV[3]
  local value = ARGV[4]
  redis.call('ZREMRANGEBYSCORE', members, '-inf', now - expires)
  if redis.call('ZSCORE', members, id) then return -1 end
  if redis.call('ZCARD', members) >= tonumber(ARGV[5]) then return 0 end
  redis.call('SET', participant, value, 'EX', tonumber(ARGV[6]))
  redis.call('ZADD', members, now, id)
  redis.call('EXPIRE', members, 7200)
  return 1
`;

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function localRoom(roomCode) {
  if (!rooms.has(roomCode)) rooms.set(roomCode, new Map());
  return rooms.get(roomCode);
}

async function publish(event) {
  await redis.publish(CHANNEL, JSON.stringify({ ...event, nodeId: NODE_ID }));
}

subscriber.on("message", (_channel, raw) => {
  let event;
  try { event = JSON.parse(raw); } catch { return; }
  const room = rooms.get(event.room);
  if (!room) return;
  if (event.type === "joined") {
    for (const peer of room.values()) {
      if (peer.claims.participantId !== event.participant.participantId) {
        send(peer, { type:"participant-joined", participant:event.participant });
      }
    }
  } else if (event.type === "left") {
    for (const peer of room.values()) {
      send(peer, { type:"participant-left", participantId:event.participantId });
    }
  } else if (event.type === "signal") {
    const target = [...room.values()].find(peer => peer.claims.participantId === event.to);
    if (target) send(target, event.payload);
  }
});

const server = http.createServer(async (req, res) => {
  if (req.url === "/health") {
    try {
      await redis.ping();
      res.writeHead(200, { "content-type":"application/json", "cache-control":"no-store" });
      return res.end(JSON.stringify({ ok:true, service:"oriant-calls-signaling", redis:true, nodeId:NODE_ID }));
    } catch {
      res.writeHead(503, { "content-type":"application/json", "cache-control":"no-store" });
      return res.end(JSON.stringify({ ok:false, service:"oriant-calls-signaling", redis:false }));
    }
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ noServer:true, maxPayload: 64 * 1024 });

server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length && (!origin || !ALLOWED_ORIGINS.includes(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\\r\\n\\r\\n"); socket.destroy(); return;
  }
  const url = new URL(req.url || "/", "http://localhost");
  const claims = verifyToken(url.searchParams.get("token") || "");
  if (!claims) { socket.write("HTTP/1.1 401 Unauthorized\\r\\n\\r\\n"); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    ws.claims = claims;
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", async (ws) => {
  const { room: roomCode, participantId, displayName } = ws.claims;
  const room = localRoom(roomCode);
  const info = JSON.stringify({ participantId, displayName, nodeId:NODE_ID });
  try {
    const registered = Number(await redis.eval(
      registerScript, 2, roomKey(roomCode), participantKey(roomCode, participantId),
      Date.now(), PRESENCE_MS, participantId, info, 32, PRESENCE_TTL
    ));
    if (registered === 0) {
      send(ws, { type:"error", message:"Комната заполнена." });
      ws.close(1008, "room_full");
      return;
    }
    if (registered === -1) {
      send(ws, { type:"error", message:"Это подключение уже активно." });
      ws.close(1008, "duplicate");
      return;
    }

    room.set(ws, ws);
    const memberIds = await redis.zrange(roomKey(roomCode), 0, -1);
    const values = memberIds.length
      ? await redis.mget(...memberIds.map(id => participantKey(roomCode, id)))
      : [];
    const existing = values.filter(Boolean).map(value => {
      try { return JSON.parse(value); } catch { return null; }
    }).filter(peer => peer && peer.participantId !== participantId)
      .map(peer => ({ participantId:peer.participantId, displayName:peer.displayName }));
    send(ws, { type:"participants", participants:existing });
    await publish({ type:"joined", room:roomCode, participant:{ participantId, displayName } });

    const heartbeat = setInterval(async () => {
      try {
        const value = await redis.get(participantKey(roomCode, participantId));
        if (!value) return;
        await redis.multi()
          .set(participantKey(roomCode, participantId), info, "EX", PRESENCE_TTL)
          .zadd(roomKey(roomCode), Date.now(), participantId)
          .expire(roomKey(roomCode), 7200)
          .exec();
      } catch (error) { console.error("presence heartbeat failed", error); }
    }, 30_000);
    ws.on("close", async () => {
      clearInterval(heartbeat);
      room.delete(ws);
      if (room.size === 0) rooms.delete(roomCode);
      try {
        await redis.del(participantKey(roomCode, participantId));
        await redis.zrem(roomKey(roomCode), participantId);
        await publish({ type:"left", room:roomCode, participantId });
      } catch (error) { console.error("presence cleanup failed", error); }
    });
    ws.on("message", async raw => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (!message || typeof message !== "object" || typeof message.to !== "string") return;
      if (!["offer","answer","ice","leave"].includes(message.type) || message.type === "leave") return;
      try {
        await publish({
          type:"signal",
          room:roomCode,
          to:message.to,
          payload:{ type:message.type, from:participantId, displayName, data:message.data }
        });
      } catch (error) { console.error("signal publish failed", error); }
    });
    ws.on("error", () => {});
  } catch (error) {
    console.error("signaling connection setup failed", error);
    send(ws, { type:"error", message:"Голосовой сервер временно недоступен." });
    ws.close(1011, "setup_failed");
  }
});

await Promise.all([redis.ping(), subscriber.subscribe(CHANNEL)]);
server.listen(PORT, "0.0.0.0", () => {
  console.log("Oriant Calls signaling listening on", PORT, "node", NODE_ID);
});

async function shutdown() {
  server.close();
  wss.clients.forEach(client => client.close(1001, "server_shutdown"));
  await Promise.allSettled([subscriber.quit(), redis.quit()]);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
