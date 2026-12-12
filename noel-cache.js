// Keep only the public site and static hand assets. Drafts never enter this cache.
const release='cedar-20261212b';
const home=new URL('./',self.location.href);
const versioned=new URL('?release='+release,home).href;
const cacheName='noel-public-v1';
const bundle='aa201a7f31cab115';
const files=new Set(["vision/hand_landmarker.task", "vision/vision_bundle.mjs", "vision/wasm/vision_wasm_internal.js", "vision/wasm/vision_wasm_internal.wasm", "vision/wasm/vision_wasm_nosimd_internal.js", "vision/wasm/vision_wasm_nosimd_internal.wasm"].map(path=>new URL(path,home).pathname));
// Keep the working offline version until its previously used assets are ready.
async function upgradeAssets(cache){
 const paths=new Set((await cache.keys()).map(r=>new URL(r.url)).filter(u=>u.origin===home.origin&&files.has(u.pathname)).map(u=>u.pathname));
 await Promise.all([...paths].map(async path=>{
  const address=new URL(path,home);
  address.searchParams.set('bundle',bundle);
  if(await cache.match(address.href))return;
  const res=await fetch(address.href,{cache:'reload'});
  if(res.status!==200||res.headers.get('Content-Type')?.includes('text/html'))throw Error('Hand asset unavailable');
  await cache.put(address.href,res);
 }));
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 const response=await fetch(versioned,{cache:'reload'});
 if(!response.ok||!(await response.clone().text()).includes('name="noel-release" content="'+release+'"')){
  throw Error('Waiting for the matching release');
 }
 await upgradeAssets(cache);
 await cache.put(versioned,response);
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 const cache=await caches.open(cacheName);
 const keys=await cache.keys();
 await Promise.all(keys.filter(r=>r.url===home.href||(r.url.startsWith(home.href+'?release=')&&r.url!==versioned)).map(r=>cache.delete(r)));
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==home.origin)return;
 const navigation=request.mode==='navigate'&&(url.pathname===home.pathname||url.pathname===home.pathname+'index.html');
 // Older open tabs may use their previous keys. New pages always ask for a fingerprint.
 if(!navigation&&!files.has(url.pathname))return;
 if(!navigation&&url.search&&url.searchParams.get('bundle')!==bundle)return;
 const key=navigation?versioned:request;
 const storage=caches.open(cacheName).catch(()=>null);
 const cached=storage.then(cache=>cache?.match(key)).catch(()=>null);
 // An installed release can start immediately. Browser checks the worker for updates
 // on navigation. Explicit reloads and version links still revalidate the public page.
 const check=navigation&&(request.cache==='reload'||request.cache==='no-cache'||url.searchParams.has('v'));
 const result=cached.then(async hit=>{
  if(hit&&!check)return {response:hit};
  try{
   const response=await fetch(navigation?new Request(request,{cache:'no-cache'}):request);
   if(!response.ok)return {response:hit||response};
   const copy=response.clone();
   const save=storage.then(async cache=>{
    if(!cache||response.status!==200)return;
    if(navigation&&!(await copy.clone().text()).includes('name="noel-release" content="'+release+'"'))return;
    await cache.put(key,copy);
   }).catch(()=>{});
   return {response,save};
  }catch(err){if(hit)return {response:hit};throw err}
 });
 event.waitUntil(result.then(r=>r.save,()=>{}));
 event.respondWith(result.then(r=>r.response));
});