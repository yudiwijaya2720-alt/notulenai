'use strict';
const CACHE='notulenai-shell-__BUILD__';
const ASSETS=['/','/index.html','/style.css','/app.js','/transport.js','/pwa.js','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png','/icons/icon-maskable-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
// Tidak memaksa pembaruan saat ada rekaman/upload pada tab lama.
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('notulenai-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.search)return;
  if(!ASSETS.includes(url.pathname)&&event.request.mode!=='navigate')return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    // Satu versi HTML/CSS/JS digunakan bersama, hingga semua tab lama ditutup.
    const cached=await cache.match(event.request.mode==='navigate'?'/index.html':url.pathname);
    return cached||fetch(event.request);
  })());
});
