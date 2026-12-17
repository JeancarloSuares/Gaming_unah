const CACHE_NAME='unah-crush-shell-v4';
const APP_SHELL=['/','/index.html','/offline.html','/manifest.webmanifest','/css/variables.css','/css/main.css','/css/components.css','/css/responsive.css','/js/icons.js','/js/api.js','/js/audio.js','/js/game-ui.js','/js/settings.js','/js/app.js','/icons/icon-192.png','/icons/icon-512.png','/assets/images/backgrounds/campus.png','/assets/images/mascot/puma_idle.png','/assets/images/mascot/puma_victory.png','/assets/images/mascot/puma_defeat.png','/assets/images/candies/laptop_unah.png','/assets/images/candies/platillo.png','/assets/images/candies/cookie.png','/assets/images/candies/star.png','/assets/images/candies/books.png','/assets/images/candies/coffee.png','/assets/images/candies/baleada.png','/assets/images/candies/cap.png','/assets/images/candies/paw.png','/assets/images/candies/puma.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('unah-crush-')&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request;const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.startsWith('/api/'))return; // Game state and commands always require the live Python backend.
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')));return;
  }
  if(request.method!=='GET')return;
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
    return response;
  })));
});
