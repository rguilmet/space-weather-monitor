const CACHE_NAME = 'swm-v8.20.5';
const STATIC_SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const API_HOSTS = ['services.swpc.noaa.gov', 'api.nasa.gov', 'api.open-meteo.com', 'api.weather.gov', 'api.rainviewer.com'];
const NETWORK_ONLY_HOSTS = ['api.ecowitt.net'];
const SENSITIVE_PARAMS = new Set(['api_key', 'apikey', 'application_key', 'mac', 'key', 'token']);

function toSafeCacheKey(requestUrl) {
  const safeUrl = new URL(requestUrl.href);
  for (const param of [...safeUrl.searchParams.keys()]) {
    if (SENSITIVE_PARAMS.has(param.toLowerCase())) {
      safeUrl.searchParams.delete(param);
    }
  }
  return safeUrl.toString();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (NETWORK_ONLY_HOSTS.includes(url.hostname)) {
    event.respondWith(fetch(request));
    return;
  }

  if (API_HOSTS.includes(url.hostname)) {
    const cacheKey = toSafeCacheKey(url);
    // Network-first with offline cache fallback for live telemetry
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(cacheKey))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      // Network-first for HTML navigations so deployed index.html updates load immediately
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match(request))
      );
      return;
    }

    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
      )
    );
  }
});
