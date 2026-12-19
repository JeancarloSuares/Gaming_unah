const BUILD='17';
const CACHE='puma-blast-shell-v'+BUILD;
const styles=['variables','main','components','specials','responsive','identity','results','university'];
const scripts=['assets','icons','engine','university-game','api','playlist','voices','audio','game-ui','settings','level-map','app'];
const CORE=[
  '/index.html','/offline.html','/manifest.webmanifest',
  ...styles.map(name=>`/css/${name}.css?v=${BUILD}`),
  ...scripts.map(name=>`/js/${name}.js?v=${BUILD}`),
  '/icons/icon-192.png','/icons/icon-512.png'
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>(key.startsWith('puma-blast-shell-')||key.startsWith('unah-crush-'))&&key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  // El reproductor solicita rangos de la pista; se transmiten directamente.
  if(url.pathname.startsWith('/assets/sounds/music/')||request.headers.has('range'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(async()=>{
      const cache=await caches.open(CACHE);
      return await cache.match('/index.html')||await cache.match('/offline.html');
    }));
    return;
  }
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(request);
    if(cached)return cached;
    const response=await fetch(request);
    if(response.ok&&response.status===200){
      try{await cache.put(request,response.clone())}catch{}
    }
    return response;
  })());
});
