// Keep only the public site and static hand assets. Drafts never enter this cache.
const release='cedar-20261212a';
const home=new URL('./',self.location.href);
const versioned=new URL('?release='+release,home).href;
const cacheName='noel-public-v1';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 const response=await fetch(versioned,{cache:'reload'});
 if(!response.ok||!(await response.clone().text()).includes('name="noel-release" content="'+release+'"')){
  throw Error('Waiting for the matching release');
 }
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
 if(!navigation&&!url.pathname.startsWith(home.pathname+'vision/'))return;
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