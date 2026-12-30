const CACHE='nla-studio-lite-v3';
const APP_SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./lite.css','./lite-shell.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(APP_SHELL);await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('nla-studio-lite-')&&key!==CACHE).map(key=>caches.delete(key)));await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
 const url=new URL(request.url);
 const isAppShell=request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/')||APP_SHELL.some(path=>new URL(path,self.registration.scope).pathname===url.pathname);
 if(isAppShell){
  event.respondWith((async()=>{
   const key=request.mode==='navigate'?'./index.html':request;
   try{
    const fresh=await fetch(request,{cache:'no-store'});
    if(fresh.ok){const cache=await caches.open(CACHE);await cache.put(key,fresh.clone())}
    return fresh;
   }catch{return (await caches.match(request))||(await caches.match('./index.html'))}
  })());
  return;
 }
 event.respondWith((async()=>{const cached=await caches.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok){const cache=await caches.open(CACHE);cache.put(request,response.clone())}return response})());
});
