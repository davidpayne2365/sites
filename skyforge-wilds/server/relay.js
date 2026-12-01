// The online relay, part of the skyforge-wilds Cloudflare Worker (the deploy script adds it to the worker).
// Each room (a code like WOLF-42) is one Durable Object; it passes every message from a player on to the others
// in that room (or to just one of them, when a message says who it's "to"). It keeps nothing: no saves, no accounts.
// Up to 4 players a room. Uses the hibernation API, so an idle room costs nothing.
export class Room {
  constructor(state) { this.state = state; }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const socks = this.state.getWebSockets();
    if (socks.length >= 4) return new Response('Room full', { status: 403 });
    const id = (new URL(req.url).searchParams.get('id') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24) || 'anon';
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server, [id]);
    server.send(JSON.stringify({ t: 'room', ids: socks.map(ws => this.state.getTags(ws)[0]) }));
    for (const ws of socks) try { ws.send(JSON.stringify({ t: 'join', id })); } catch (e) { /* gone */ }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 200000) return;
    const m = /"to":"([a-z0-9]+)"/i.exec(msg.slice(0, 200)), to = m ? m[1] : null; // (cheap: no full parse)
    for (const o of this.state.getWebSockets()) if (o !== ws && (!to || this.state.getTags(o)[0] === to)) try { o.send(msg); } catch (e) { /* gone */ }
  }
  webSocketClose(ws) {
    const id = this.state.getTags(ws)[0];
    for (const o of this.state.getWebSockets()) if (o !== ws) try { o.send(JSON.stringify({ t: 'leave', id })); } catch (e) { /* gone */ }
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}
// The worker sends /ws?room=CODE to that room; everything else is the game's files.
export function relay(req, env) {
  const url = new URL(req.url);
  if (url.pathname !== '/ws') return null;
  const code = (url.searchParams.get('room') || '').toUpperCase();
  if (!/^[A-Z0-9-]{3,16}$/.test(code) || !env.ROOMS) return new Response('Bad room', { status: 400 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
}
