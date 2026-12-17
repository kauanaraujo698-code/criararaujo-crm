const C='crm-v6';
const CDN=['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com','cdnjs.cloudflare.com'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['./logo.png','./icon-192.png'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Página (HTML): sempre busca a versão nova na rede (até 4s); sem internet, usa a cópia salva. Demais arquivos: cópia salva + atualização em segundo plano.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  // bibliotecas e fontes de CDN: guarda cópia para o CRM abrir sem internet
  if(CDN.includes(u.hostname)){e.respondWith(caches.open(C).then(async c=>{const salvo=await c.match(e.request);const rede=fetch(e.request).then(r=>{if(r.ok||r.type==='opaque')c.put(e.request,r.clone());return r}).catch(()=>salvo);return salvo||rede}));return}
  if(u.origin!==location.origin)return;
  const pag=e.request.mode==='navigate'||/\/(index\.html)?$/.test(u.pathname);
  if(pag){e.respondWith(caches.open(C).then(async c=>{const rede=fetch(e.request,{cache:'reload'}).then(r=>{if(r.ok)c.put(e.request,r.clone());return r});
    try{return await Promise.race([rede,new Promise((_,rej)=>setTimeout(()=>rej('lento'),4000))])}catch(x){const s=await c.match(e.request,{ignoreSearch:true});return s||rede}}));return}
  e.respondWith(caches.open(C).then(async c=>{const salvo=await c.match(e.request);const rede=fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>salvo);
    if(salvo){e.waitUntil(rede.catch(()=>{}));return salvo}return rede}))});
// Notificações com o CRM fechado (Web Push)
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={t:'CRM',b:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.t||'CRM Criar Araújo',{body:d.b||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||undefined,renotify:!!d.tag,data:{u:d.u||'#hoje'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const alvo=new URL('./',self.registration.scope).href+(e.notification.data&&e.notification.data.u||'');
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.startsWith(self.registration.scope)){c.focus();return c.navigate(alvo)}}return self.clients.openWindow(alvo)}))});
