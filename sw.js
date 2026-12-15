const C='crm-v3';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./logo.png','./icon-192.png'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Sempre busca a versão mais nova no servidor (sem cache do navegador); usa a cópia salva só sem internet.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
// Notificações com o CRM fechado (Web Push)
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={t:'CRM',b:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.t||'CRM Criar Araújo',{body:d.b||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||undefined,renotify:!!d.tag,data:{u:d.u||'#hoje'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const alvo=new URL('./',self.registration.scope).href+(e.notification.data&&e.notification.data.u||'');
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.startsWith(self.registration.scope)){c.focus();return c.navigate(alvo)}}return self.clients.openWindow(alvo)}))});
