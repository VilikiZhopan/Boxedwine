async function trxZip(file,name){
 if(file.size>=0xffffffff-65536)throw Error('Требуется ZIP64');
 const data=file,n=new TextEncoder().encode(name);let crc=0xffffffff;
 const reader=file.stream().getReader();try{while(true){const {done,value}=await reader.read();if(done)break;for(const b of value){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}}}finally{reader.releaseLock()}
 crc=(crc^0xffffffff)>>>0;

 const l=new Uint8Array(30+n.length),c=new Uint8Array(46+n.length),e=new Uint8Array(22);
 const L=new DataView(l.buffer),C=new DataView(c.buffer),E=new DataView(e.buffer);
 L.setUint32(0,0x04034b50,true);L.setUint16(4,20,true);L.setUint16(6,0x800,true);L.setUint32(14,crc,true);L.setUint32(18,data.size,true);L.setUint32(22,data.size,true);L.setUint16(26,n.length,true);l.set(n,30);
 C.setUint32(0,0x02014b50,true);C.setUint16(4,20,true);C.setUint16(6,20,true);C.setUint16(8,0x800,true);C.setUint32(16,crc,true);C.setUint32(20,data.size,true);C.setUint32(24,data.size,true);C.setUint16(28,n.length,true);c.set(n,46);
 E.setUint32(0,0x06054b50,true);E.setUint16(8,1,true);E.setUint16(10,1,true);E.setUint32(12,c.length,true);E.setUint32(16,l.length+data.size,true);
 return new Blob([l,data,c,e],{type:'application/zip'});
}
async function trxLaunchPackage(pkg,exe,id,token){
 if(!isSecureContext||!navigator.serviceWorker)throw Error('Нужен HTTPS или localhost с Service Worker');
 await navigator.serviceWorker.register('./trx-sw.js?v=21');await navigator.serviceWorker.ready;
 if(!navigator.serviceWorker.controller?.scriptURL.endsWith('?v=21')){await new Promise((ok,no)=>{const t=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',change);no(Error('Service Worker не активирован; обновите страницу'))},10000);function change(){if(navigator.serviceWorker.controller?.scriptURL.endsWith('?v=21')){clearTimeout(t);navigator.serviceWorker.removeEventListener('controllerchange',change);ok()}}navigator.serviceWorker.addEventListener('controllerchange',change);change()});}
 if(token!==runtimeAttempt)return;
 const safe=String(id).replace(/[^a-zA-Z0-9_-]/g,'_');const file='trx-local-'+safe+'.zip';const url=new URL('runtime/'+file,location.href);let backend='cache';
 if(navigator.storage?.getDirectory){
 const est=await navigator.storage.estimate?.()||{};if(est.quota!=null&&est.usage!=null&&pkg.size>est.quota-est.usage)throw Error('Недостаточно места в хранилище браузера');
 const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('trx-packages',{create:true});
 const handle=await dir.getFileHandle(file,{create:true});const writer=await handle.createWritable();let copied=0;
 try{await pkg.stream().pipeThrough(new TransformStream({transform(chunk,controller){if(token!==runtimeAttempt)throw Error('Отменено');copied+=chunk.byteLength;$('runtimeStatus').textContent='Запись OPFS: '+Math.floor(copied/pkg.size*100)+'%';controller.enqueue(chunk)}})).pipeTo(writer)}catch(e){await writer.abort().catch(()=>{});throw e;}
 backend='opfs';
 }else{if(pkg.size>512*1024*1024)throw Error('OPFS недоступна: резервный режим ограничен 512 МиБ для защиты памяти');await (await caches.open('trx-local-packages-v021')).put(url,new Response(pkg,{headers:{'Content-Type':'application/zip'}}));}
 if(token!==runtimeAttempt)return;const target=new URL('runtime/boxedwine.html',location.href);target.searchParams.set('app',file);target.searchParams.set('trxStorage',backend);target.searchParams.set('p',exe);runtimeURL=trxMobileProfile(target.href);$('runtimeFrame').hidden=false;$('runtimeFrame').src=runtimeURL;trxImmersive(true);$('runtimeStatus').textContent='Пакет передан в WASM JIT. Проверьте окно игры.';
}
const oldTestGame=getTestGame;getTestGame=async function(prepare){if(!prepare)return oldTestGame(false);go('play');closeRuntime();$('packagePanel').hidden=false;$('packageName').textContent='Bit Quest';$('packageInfo').textContent='Встроенный проверочный EXE';const u=new URL('runtime/boxedwine.html',location.href);u.searchParams.set('app','bitquest.zip');u.searchParams.set('p','TRXHub_BitQuest.exe');runtimeURL=trxMobileProfile(u.href);$('runtimeFrame').hidden=false;$('runtimeFrame').src=runtimeURL;trxImmersive(true);$('runtimeStatus').textContent='Запуск Bit Quest через Wine 11…';};
