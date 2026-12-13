self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);const base=new URL('runtime/',self.registration.scope);if(e.request.method!=='GET'||u.origin!==base.origin||!u.pathname.startsWith(base.pathname)||!/^trx-local-[a-zA-Z0-9_-]+\.zip$/.test(u.pathname.slice(base.pathname.length)))return;e.respondWith(caches.open('trx-local-packages-v018').then(c=>c.match(u.href)).then(r=>r||new Response('Local package not found',{status:404})));});
