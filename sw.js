/* Service Worker (F8 8.3): el juego carga rápido y Solo/Liga siguen andando sin conexión después de la primera visita.
 * Es un script clásico (sin import/export). Sube CACHE cuando cambie VERSION_JUEGO en config.js.
 *
 * - API, sockets, métricas y admin: SIEMPRE red (nunca se cachean).
 * - Navegación (index.html): red primero; si no hay conexión, la última copia.
 * - /a/*-hash.(js|css) y /assets/* (medios): caché primero (son inmutables).
 * - CSS / JS sueltos sin hash: red primero (nunca CSS viejo con JS nuevo); sin red, la copia.
 * - Resto (json de assets): sirve la copia y la refresca en segundo plano.
 * - Al activarse una versión nueva avisa a las pestañas (SW_ACTIVATED) para ofrecer recargar.
 */
const CACHE = "chaquito-v54";
const RUTAS_RED = ["/api", "/socket.io", "/health", "/metrics", "/metrics.json", "/client-errors", "/admin", "/data"];
const NAV_KEY =
    (self.location && self.location.pathname
        ? self.location.pathname.replace(/\/sw\.js$/i, "/")
        : "") || "/";

function esRed(pathname) {
    return RUTAS_RED.some((r) => pathname === r || pathname.startsWith(r + "/"));
}
// Mismos criterios que el server (Cache-Control immutable), compatibles con "/" y subruta "/paginadeljuego/".
const esInmutable = (p) =>
    /(?:^|\/)a\/.+-[a-f0-9]{8,}\.(js|css)$/i.test(p) ||
    (/(?:^|\/)assets\//.test(p) && /\.(png|jpe?g|gif|webp|svg|ico|mp3|ogg|wav|woff2?|ttf|otf)$/i.test(p));

async function guardar(cache, req, resp) {
    // Solo respuestas completas: un 206 (audio por rangos) rompe cache.put.
    if (resp && resp.status === 200 && resp.type !== "opaque") await cache.put(req, resp.clone());
    return resp;
}

async function responder(req) {
    const url = new URL(req.url);
    const cache = await caches.open(CACHE);
    if (req.mode === "navigate") {
        try {
            const r = await fetch(req);
            await guardar(cache, NAV_KEY, r);
            return r;
        } catch {
            return (await cache.match(NAV_KEY)) || (await cache.match("/")) || new Response("Sin conexión", { status: 503 });
        }
    }
    const hit = await cache.match(req);
    if (esInmutable(url.pathname)) {
        if (hit) return hit;
        return guardar(cache, req, await fetch(req));
    }
    if (/\.(css|js|mjs)$/i.test(url.pathname)) {
        // Sin hash en el nombre: siempre la versión del servidor si hay red.
        try {
            return await guardar(cache, req, await fetch(req, { cache: "no-cache" }));
        } catch {
            return hit || new Response("", { status: 504 });
        }
    }
    const red = fetch(req).then((r) => guardar(cache, req, r));
    if (hit) {
        red.catch(() => {});
        return hit;
    }
    return red;
}

function debeIntervenir(req) {
    if (req.method !== "GET" || req.headers.has("range")) return false;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return false;
    return !esRed(url.pathname);
}

async function avisarClientes() {
    if (!self.clients || typeof self.clients.matchAll !== "function") return;
    const lista = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of lista) c.postMessage({ type: "SW_ACTIVATED", version: CACHE });
}

self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) =>
    e.waitUntil(
        caches
            .keys()
            .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
            .then(avisarClientes),
    ),
);
self.addEventListener("message", (e) => {
    if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", (e) => {
    if (debeIntervenir(e.request)) e.respondWith(responder(e.request));
});
