// Keep only the public site and static hand assets. Drafts never enter this cache.
const release='cedar-20261212e';
const home=new URL('./',self.location.href);
const versioned=new URL('?release='+release,home).href;
const cacheName='noel-public-v1';
const bundle='aa201a7f31cab115';
const files=new Set(["vision/hand_landmarker.task", "vision/vision_bundle.mjs", "vision/wasm/vision_wasm_internal.js", "vision/wasm/vision_wasm_internal.wasm", "vision/wasm/vision_wasm_nosimd_internal.js", "vision/wasm/vision_wasm_nosimd_internal.wasm"].map(path=>new URL(path,home).pathname));
// Only reuse earlier files when they match this exact build (including binary models).
const digests={"vision/hand_landmarker.task": "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1", "vision/vision_bundle.mjs": "a229ff5bd4b6cf330e87b3ce63b84610767c5521d365b9b4a2cadb011f885b0c", "vision/wasm/vision_wasm_internal.js": "6a73602a14484297690e69d716e683341b62a5fde8f5debde78de2651cb69bbe", "vision/wasm/vision_wasm_internal.wasm": "3431f70071f3980bf13e638551e9bb333335223e35542ee768db06501f7a26f2", "vision/wasm/vision_wasm_nosimd_internal.js": "ece9ac1f41b93340b08682514ca291431ff7084c858caf6455e65b0c6c3eb717", "vision/wasm/vision_wasm_nosimd_internal.wasm": "4d54739714db6b3d0fbdd0608c2824c4ccceaaf279aa4ba160f2eab2663b30f2"};
async function verified(response,path){
 if(!response||response.status!==200)return false;
 const hash=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===digests[path.slice(home.pathname.length)]
}
async function upgradeAssets(cache){
 const keys=(await cache.keys()).map(r=>new URL(r.url)).filter(u=>u.origin===home.origin&&files.has(u.pathname));
 for(const path of new Set(keys.map(u=>u.pathname))){
  const address=new URL(path,home);
  address.searchParams.set('bundle',bundle);
  if(await cache.match(address.href))continue;
  let res;
  for(const key of keys){
   if(key.pathname!==path)continue;
   const entry=await cache.match(key.href);
   if(await verified(entry,path)){res=entry;break}
  }
  if(!res){
   res=await fetch(address.href,{cache:'reload'});
   if(!await verified(res,path))throw Error('Hand asset unavailable');
  }
  await cache.put(address.href,res);
 }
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
 for(const request of keys){
  const url=new URL(request.url);
  if(url.origin!==home.origin||!files.has(url.pathname)||url.searchParams.get('bundle')===bundle)continue;
  url.search='?bundle='+bundle;
  if(await cache.match(url.href))await cache.delete(request)
 }
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==home.origin)return;
 const navigation=request.mode==='navigate'&&(url.pathname===home.pathname||url.pathname===home.pathname+'index.html');
 // Older open tabs may use their previous keys. New pages always ask for a fingerprint.
 if(!navigation&&!files.has(url.pathname))return;
 if(!navigation&&url.search&&url.searchParams.get('bundle')!==bundle)return;
 const key=navigation?versioned:new URL(url.pathname+'?bundle='+bundle,home).href;
 const storage=caches.open(cacheName).catch(()=>null);
 const cached=storage.then(cache=>cache?.match(key)).catch(()=>null);
 // An installed release can start immediately. Browser checks the worker for updates
 // on navigation. Explicit reloads and version links still revalidate the public page.
 const check=navigation&&(request.cache==='reload'||request.cache==='no-cache'||url.searchParams.has('v'));
 const result=cached.then(async hit=>{
  if(hit&&!check)return {response:hit};
  try{
   const response=await fetch(navigation?new Request(request,{cache:'no-cache'}):url.search?request:key);
   if(!response.ok)return {response:hit||response};
   const copy=response.clone();
   const save=storage.then(async cache=>{
    if(!cache||response.status!==200)return;
    if(navigation&&!(await copy.clone().text()).includes('name="noel-release" content="'+release+'"'))return;
    if(!navigation&&copy.headers.get('content-type')?.includes('text/html'))return;
    await cache.put(key,copy);
   }).catch(()=>{});
   return {response,save};
  }catch(err){if(hit)return {response:hit};throw err}
 });
 event.waitUntil(result.then(r=>r.save,()=>{}));
 event.respondWith(result.then(r=>r.response));
});
