/* FUWU service worker: uygulama kabuğu hızı ve çevrimdışı sayfa.
 * Kişisel veri, API yanıtı veya HTML sayfası önbelleğe alınmaz; yalnızca sürümlü statik dosyalar. */
const VERSION = "fuwu-sw-v7"; // v7: admin/usta paneli bildirim yolları
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/fuwu-logo-192.png", "/icons/fuwu-logo-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(STATIC_CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => !key.startsWith(VERSION)).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function isImmutableAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/");
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // Sayfa geçişleri: her zaman ağdan; bağlantı yoksa çevrimdışı sayfası.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Sürümlü (hash'li) statik dosyalar: önce önbellek.
  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(cache =>
        cache.match(request).then(cached =>
          cached || fetch(request).then(response => {
            if (response.ok && response.type === "basic") cache.put(request, response.clone());
            return response;
          }),
        ),
      ),
    );
  }
});

// Anlık bildirim (Web Push): yalnızca başlık, kısa metin ve site içi yol taşır; kişisel veri yok.
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 80) : "FUWU";
  const body = typeof data.body === "string" ? data.body.slice(0, 200) : "";
  // Yalnızca site içi bilinen bölümler: sipariş, admin, usta paneli, hesap. Başka adrese gidilmez.
  const path = typeof data.path === "string" && /^\/(orders|admin|provider-dashboard|account)(\/[A-Za-z0-9/_?=&-]*)?$/.test(data.path) && !data.path.includes("//") ? data.path : "/orders";
  event.waitUntil(self.registration.showNotification(title, { body, icon: "/icons/fuwu-logo-192.png", badge: "/icons/fuwu-logo-192.png", tag: path, data: { path } }));
});

// Bildirime tıklayınca sitedeki sipariş sayfası açılır (yalnızca kendi alan adı; başka adrese gidilmez).
// Açık bir FUWU penceresi varsa yeni pencere açmak yerine o pencere hedefe yönlendirilir (yüklü PWA'da
// openWindow sessizce başarısız olabiliyordu: "bildirime bastım, sayfa değişmedi").
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const raw = event.notification.data && typeof event.notification.data.path === "string" ? event.notification.data.path : "";
  const path = /^\/(orders|admin|provider-dashboard|account)(\/[A-Za-z0-9/_?=&-]*)?$/.test(raw) && !raw.includes("//") ? raw : "/orders";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
    const same = windows.find(client => client.url === target);
    if (same) return same.focus();
    const open = windows.find(client => "navigate" in client) || windows[0];
    if (open) {
      return Promise.resolve(open.focus()).catch(() => open).then(client => (client && "navigate" in client ? client.navigate(target) : null)).catch(() => self.clients.openWindow(target));
    }
    return self.clients.openWindow(target);
  }));
});
