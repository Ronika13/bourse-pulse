
const CACHE_VERSION = 'bourse-pulse-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json'
];

// آدرس پایه بر اساس محل نصب Service Worker
const APP_BASE = self.registration.scope;

// نصب و ذخیره فایل‌های اصلی برنامه
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);

      const urls = APP_SHELL.map(
        path => new URL(path, APP_BASE).href
      );

      await cache.addAll(urls);

      // فعال‌سازی سریع نسخه جدید
      await self.skipWaiting();
    })()
  );
});

// فعال‌سازی نسخه جدید و حذف Cache قدیمی
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(name =>
            name.startsWith('bourse-pulse-') &&
            name !== CACHE_VERSION
          )
          .map(name => caches.delete(name))
      );

      await self.clients.claim();
    })()
  );
});

// مدیریت درخواست‌ها
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // فقط درخواست GET مدیریت شود
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);

  // فایل‌های خارجی هرگز وارد Cache نشوند
  if (requestUrl.origin !== self.location.origin) return;

  // درخواست‌های خارج از محدوده برنامه مدیریت نشوند
  if (!requestUrl.href.startsWith(APP_BASE)) return;

  // برای صفحات HTML ابتدا شبکه و سپس نسخه ذخیره‌شده
  if (
    request.mode === 'navigate' ||
    request.destination === 'document'
  ) {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);

          if (response.ok) {
            const cache = await caches.open(CACHE_VERSION);
            await cache.put(
              new URL('./index.html', APP_BASE).href,
              response.clone()
            );
          }

          return response;
        } catch (error) {
          const cache = await caches.open(CACHE_VERSION);

          const cachedPage = await cache.match(
            new URL('./index.html', APP_BASE).href
          );

          if (cachedPage) return cachedPage;

          return new Response(
            'برای اولین بار اتصال اینترنت لازم است.',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8'
              }
            }
          );
        }
      })()
    );

    return;
  }

  // برای سایر فایل‌های داخلی: ابتدا Cache، سپس شبکه
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cachedResponse = await cache.match(request);

      if (cachedResponse) return cachedResponse;

      try {
        const response = await fetch(request);

        if (response.ok && response.type === 'basic') {
          await cache.put(request, response.clone());
        }

        return response;
      } catch (error) {
        return new Response('محتوا در حالت آفلاین موجود نیست.', {
          status: 503,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8'
          }
        });
      }
    })()
  );
});
