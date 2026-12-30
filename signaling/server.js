import { createHmac, timingSafeEqual } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import http from "node:http";

const PORT = Number(process.env.PORT || 8080);
const SECRET = process.env.SIGNALING_SECRET;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map(v => v.trim()).filter(Boolean);
if (!SECRET || SECRET.length < 32) throw new Error("SIGNALING_SECRET must contain at least 32 characters");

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

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type":"application/json", "cache-control":"no-store" });
    return res.end(JSON.stringify({ ok:true, service:"oriant-calls-signaling" }));
  }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ noServer:true, maxPayload: 64 * 1024 });
const rooms = new Map();

server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGINS.length && (!origin || !ALLOWED_ORIGINS.includes(origin))) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); socket.destroy(); return;
  }
  const url = new URL(req.url || "/", "http://localhost");
  const token = url.searchParams.get("token") || "";
  const claims = verifyToken(token);
  if (!claims) { socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n"); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    ws.claims = claims;
    wss.emit("connection", ws, req);
  });
});

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(room, except, data) {
  for (const peer of room.values()) if (peer !== except) send(peer, data);
}

wss.on("connection", (ws) => {
  const { room: roomCode, participantId, displayName } = ws.claims;
  if (!rooms.has(roomCode)) rooms.set(roomCode, new Map());
  const room = rooms.get(roomCode);
  if (room.size >= 32) { send(ws, { type:"error", message:"Комната заполнена." }); ws.close(1008, "room_full"); return; }
  if ([...room.values()].some(peer => peer.claims.participantId === participantId)) {
    send(ws, { type:"error", message:"Это подключение уже активно." }); ws.close(1008, "duplicate"); return;
  }
  const existing = [...room.values()].map(peer => ({ participantId:peer.claims.participantId, displayName:peer.claims.displayName }));
  room.set(ws, ws);
  send(ws, { type:"participants", participants:existing });
  broadcast(room, ws, { type:"participant-joined", participant:{ participantId, displayName } });

  ws.on("message", raw => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    if (!message || typeof message !== "object" || typeof message.to !== "string") return;
    if (!["offer","answer","ice","leave"].includes(message.type)) return;
    const target = [...room.values()].find(peer => peer.claims.participantId === message.to);
    if (!target) return;
    const payload = { type:message.type, from:participantId, displayName, data:message.data };
    if (message.type === "leave") return;
    send(target, payload);
  });

  ws.on("close", () => {
    room.delete(ws);
    broadcast(room, null, { type:"participant-left", participantId });
    if (room.size === 0) rooms.delete(roomCode);
  });
  ws.on("error", () => {});
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Oriant Calls signaling listening on", PORT);
});
