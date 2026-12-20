// Minimal Toxiproxy-style TCP fault proxy with an HTTP control API.
// Usage: node benchmark/faultproxy.mjs  (listens on 8474 for control)
// Proxies: catalog 4101 -> 4001, customer 4102 -> 4002
// Control API (subset of Toxiproxy's):
//   POST   /proxies/:name/toxics   {"type":"latency","attributes":{"latency":1500}}  |  {"type":"down"}
//   DELETE /proxies/:name/toxics   remove all toxics of one proxy
//   POST   /reset                  remove all toxics from all proxies
import net from 'node:net';
import http from 'node:http';

const CONTROL_PORT = Number(process.env.PROXY_CONTROL_PORT || 8474);
const defs = [
  { name: 'catalog', listen: 4101, target: 4001 },
  { name: 'customer', listen: 4102, target: 4002 },
];
const state = {};

function startProxy({ name, listen, target }) {
  const st = { latency: 0, down: false, conns: new Set() };
  state[name] = st;
  net.createServer((client) => {
    if (st.down) { client.destroy(); return; }
    const up = net.connect(target, '127.0.0.1');
    st.conns.add(client); st.conns.add(up);
    const cleanup = () => { st.conns.delete(client); st.conns.delete(up); };
    client.on('data', (d) => up.write(d));
    up.on('data', (d) => { if (st.latency > 0) setTimeout(() => !client.destroyed && client.write(d), st.latency); else client.write(d); });
    // when the upstream finishes, close the client side after the same delay so that delayed data is not cut off
    up.on('end', () => { const l = st.latency; if (l > 0) setTimeout(() => client.end(), l + 5); else client.end(); });
    client.on('error', () => up.destroy()); up.on('error', () => client.destroy());
    client.on('close', () => { up.destroy(); cleanup(); }); up.on('close', cleanup);
  }).listen(listen, '127.0.0.1');
}
function clear(st) { st.latency = 0; st.down = false; }
defs.forEach(startProxy);

http.createServer(async (req, res) => {
  const send = (s, b) => { const t = JSON.stringify(b ?? {}); res.writeHead(s, { 'content-type': 'application/json', connection: 'close' }); res.end(t); };
  const path = new URL(req.url, 'http://x').pathname;
  let m;
  if (req.method === 'POST' && path === '/reset') { Object.values(state).forEach(clear); return send(200, { ok: true }); }
  if ((m = path.match(/^\/proxies\/(\w+)\/toxics$/)) && state[m[1]]) {
    const st = state[m[1]];
    if (req.method === 'DELETE') { clear(st); return send(200, { ok: true }); }
    if (req.method === 'POST') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const b = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      if (b.type === 'latency') st.latency = Number(b.attributes?.latency || 0);
      else if (b.type === 'down') { st.down = true; st.conns.forEach((c) => c.destroy()); st.conns.clear(); }
      else return send(400, { error: 'unsupported toxic' });
      return send(200, { ok: true });
    }
  }
  if (path === '/__health') return send(200, { ok: true });
  send(404, { error: 'not found' });
}).listen(CONTROL_PORT, '127.0.0.1', () => console.log('fault proxy control on ' + CONTROL_PORT));
