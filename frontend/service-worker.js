importScripts('/js/voices.js');
const CACHE_NAME='puma-blast-shell-v16';
const APP_SHELL=['/','/index.html','/offline.html','/manifest.webmanifest','/css/variables.css','/css/main.css','/css/components.css','/css/responsive.css','/js/icons.js','/js/api.js','/js/audio.js','/js/game-ui.js','/js/settings.js','/js/app.js','/icons/icon-192.png','/icons/icon-512.png','/assets/images/backgrounds/campus.webp','/assets/images/mascot/puma_idle.webp','/assets/images/mascot/puma_victory.webp','/assets/images/mascot/puma_defeat.webp','/assets/images/candies/laptop_unah.png','/assets/images/candies/platillo.png','/assets/images/candies/cookie.png','/assets/images/candies/star.png','/assets/images/candies/books.png','/assets/images/candies/coffee.png','/assets/images/candies/baleada.png','/assets/images/candies/cap.png','/assets/images/candies/paw.png','/assets/images/candies/puma.png'];
APP_SHELL.push('/css/specials.css', '/css/identity.css?v=10', '/js/playlist.js', '/js/engine.js', '/assets/images/specials/color.png');
for(const direction of ['horizontal','vertical','area']){
  for(const name of ['laptop_unah','platillo','cookie','star','books','coffee','baleada','cap','paw','puma']){
    APP_SHELL.push(`/assets/images/specials/${direction}_${name}.png`);
  }
}
APP_SHELL.push('/css/results.css','/js/voices.js','/assets/sounds/sfx/victoria.wav','/assets/sounds/sfx/derrota.wav');
APP_SHELL.push('/css/university.css','/js/university-game.js','/js/level-map.js');
for(const name of ['campus_map.webp','diploma.svg','exam.svg','ice_cracks.svg','dog_awake.webp','dog_run.webp','dog_sleep.webp','food_0.webp','food_1.webp','food_2.webp','food_3.webp','ice_2.webp','ice_3.webp','ice_free.webp','pumita.webp']){
  APP_SHELL.push('/assets/images/levels/'+name);
}
APP_SHELL.push('/assets/images/levels/certificate.webp','/assets/images/levels/exam.webp');
for(const color of ['rojo','verde','violeta','turquesa'])APP_SHELL.push('/assets/images/candies/books_'+color+'.webp');
for(const name of new Set(Object.values(self.PUMA_VOICES||{}).flat()))APP_SHELL.push('/assets/sounds/voices/'+name);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>(key.startsWith('unah-crush-')||key.startsWith('puma-blast-'))&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request;const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.startsWith('/api/'))return; // Game state and commands always require the live Python backend.
  if(url.pathname.endsWith('.mp3')&&!url.pathname.startsWith('/assets/sounds/voices/'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match('/index.html').then(page=>page||caches.match('/offline.html'))));return;
  }
  if(request.method!=='GET')return;
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
    return response;
  })));
});
