const prefix="talkvocal:"+self.registration.scope+":",cacheName=prefix+"6dce7315ad506683";
const assets=["index.html","app.css","app.js","words.json","favicon.svg","ECDICT-LICENSE.txt","package-LICENSE.txt","THIRD-PARTY.txt"];
self.addEventListener("install",e=>e.waitUntil((async()=>{let c=await caches.open(cacheName);await c.addAll(assets.map(f=>new Request(new URL(f,self.registration.scope),{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const c of await caches.keys())if(c.startsWith(prefix)&&c!==cacheName)await caches.delete(c);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope))return;
const rel=e.request.url.slice(self.registration.scope.length).split("?")[0]||"index.html";if(!assets.includes(rel))return;
e.respondWith((async()=>{const c=await caches.open(cacheName);return await c.match(new URL(rel,self.registration.scope))||fetch(e.request)})())});