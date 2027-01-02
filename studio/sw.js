const CACHE='nla-studio-shell-v8';
const FILES=['./','./index.html','./manifest.webmanifest','./icon.svg','./sw.js','./transcriber.js','./project-model.js','./project-store.js','./workspace-shell.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 const isStudioShell=e.request.mode==='navigate'||url.pathname.endsWith('/transcriber.js')||url.pathname.endsWith('/index.html');
 if(isStudioShell){e.respondWith(fetch(e.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return response;}).catch(()=>caches.match(e.request).then(hit=>hit||caches.match('./index.html'))));return;}
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return response;})));
});