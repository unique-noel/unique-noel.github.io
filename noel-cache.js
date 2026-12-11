const key='noel-public-v1';
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key);
 const home=await fetch('./?release=ice-cedar-1',{cache:'reload'});
 if(home.ok)await cache.put('./',home);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 const home=r.mode==='navigate'&&['/','/index.html'].includes(u.pathname);
 if(!home&&!u.pathname.startsWith('/vision/'))return;
 const id=home?'./':r.url;
 const cache=caches.open(key);
 const old=cache.then(c=>c.match(id)).catch(()=>null);
 const fresh=old.then(hit=>!home&&hit?hit:(home?fetch("./?release=ice-cedar-1",{cache:"no-cache"}):fetch(r)).then(res=>{
 if(res.ok&&res.status===200){const copy=res.clone();cache.then(c=>c.put(id,copy)).catch(()=>{})}return res.ok?res:hit||res
 }).catch(err=>{if(hit)return hit;throw err}));
 e.waitUntil(fresh.then(()=>{},()=>{}));
 e.respondWith(old.then(hit=>!hit?fresh:Promise.race([fresh,new Promise(resolve=>setTimeout(()=>resolve(hit),1800))])));
});
