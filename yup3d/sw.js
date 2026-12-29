// Keeps the whole 3D game in the browser, so that it opens and plays without a network. It answers only for the files below, and only for pages of this folder.
// The list is written by tests/yup3d_files.py; a file that does not match its number is not taken, so two releases never mix.
const FILES = {
  'app.webmanifest': 'fa4e0ffc96b8cad9',
  'body.jpg': '47612863dc7d0dbd',
  'body.mjs': '7203973a3060c8f6',
  'coach.mjs': '17abaa77e1c4d515',
  'credits.html': 'c4837845aa6a8e82',
  'engine.js': '16e426ba7965df07',
  'eye.jpg': '36792e7deb506d77',
  'flat.mjs': '8371209c07e3a182',
  'game.mjs': '7bbfbff56f7cd1b1',
  'hands.json': '8c34602165b87806',
  'head-normal.jpg': '6764f254e2b6032b',
  'head.jpg': 'a62335981f35132b',
  'icon-192.png': '9a6ebd5462b70c5c',
  'icon-512.png': '93a36fa4a100effb',
  'index.html': '55aba3373316dba3',
  'life.mjs': '1ff30fb6e8e3428d',
  'mind.mjs': '37b586b2b662bd14',
  'plan.mjs': '794f90ee1443eb1a',
  'scene.bin': '44a923f5d6286546',
  'scene.json': 'bcf1a4804920af46',
  'scene.mjs': '9d06d3fad2625759',
  'shaders.mjs': '5b435936bf59ce04',
  'study.mjs': 'b05b73b3dfe86b5f',
  'styles.css': 'd3c57b0aeea8a14e',
  'worker.mjs': 'b08c99f67d34260f',
  '../engine/esca.wasm.gz': '5358298a211b2085',
  '../engine/stockfish-19-lite-single.js': 'd3344124ab067fb0',
  '../engine/stockfish-19-lite-single.wasm': '57ac2d72312aba34',
  '../yup/chess.mjs': 'ca136cda22866e76',
  '../yup/yup.mjs': '8ed3aa5a74d1538a',
  '../vendor/cm-chessboard/assets/pieces/standard.svg': 'b85bba95342a9483'
};
const PREFIX = 'yup3d-', NAME = PREFIX + 'de1148e47b72', here = new URL('./', self.location).href, urlOf = f => new URL(f, here).href;
async function get(file, sum, old) {
  const url = urlOf(file); for (const c of old) { const r = await c.match(url); if (r && r.headers.get('x-sum') === sum) return r; }
  const r = await fetch(url, {cache: 'no-cache', credentials: 'omit'}); if (!r.ok) throw Error(file + ' ' + r.status); const bytes = await r.arrayBuffer(), got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  if (got !== sum) throw Error(file + ' is of another release'); return new Response(bytes, {headers: {'content-type': r.headers.get('content-type') || 'application/octet-stream', 'x-sum': sum}});
}
self.addEventListener('install', e => e.waitUntil((async () => { const old = await Promise.all((await caches.keys()).filter(k => k.startsWith(PREFIX)).map(k => caches.open(k))), all = await Promise.all(Object.entries(FILES).map(async ([f, sum]) => [f, await get(f, sum, old)])), c = await caches.open(NAME); for (const [f, r] of all) await c.put(urlOf(f), r); })()));
self.addEventListener('message', e => { if (e.data === 'take') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== self.location.origin) return; u.search = u.hash = ''; if (u.href === here) u.pathname += 'index.html';
  e.respondWith((async () => await (await caches.open(NAME)).match(u.href) ?? fetch(e.request))());
});
