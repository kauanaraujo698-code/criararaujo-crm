const C='crm-v4';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./logo.png','./icon-192.png'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Abre na hora com a cópia salva e atualiza em segundo plano; se a página mudou, avisa a aba para recarregar.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const pag=e.request.mode==='navigate'||/\/(index\.html)?$/.test(u.pathname);
  e.respondWith(caches.open(C).then(async c=>{const salvo=await c.match(e.request,{ignoreSearch:pag});
    const rede=fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok){const k=r.clone();if(pag&&salvo){const [a,b]=await Promise.all([salvo.clone().text(),r.clone().text()]);if(a!==b){await c.put(e.request,k);(await self.clients.matchAll({type:'window'})).forEach(w=>w.postMessage('crm-nova-versao'));return r}}await c.put(e.request,k)}return r}).catch(()=>salvo);
    if(salvo){e.waitUntil(rede.catch(()=>{}));return salvo}return rede}))});
// Notificações com o CRM fechado (Web Push)
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={t:'CRM',b:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.t||'CRM Criar Araújo',{body:d.b||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||undefined,renotify:!!d.tag,data:{u:d.u||'#hoje'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const alvo=new URL('./',self.registration.scope).href+(e.notification.data&&e.notification.data.u||'');
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.startsWith(self.registration.scope)){c.focus();return c.navigate(alvo)}}return self.clients.openWindow(alvo)}))});
