function trxMobileProfile(url){
 const u=new URL(url,location.href);
 if(u.origin===location.origin&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||localStorage.getItem('trx-safe-mode')==='1')){
 u.searchParams.set('storage','memory');u.searchParams.set('safe-memory','true');
 }
 const block=new URLSearchParams(location.search).get('trxBlockKiB');
 if(u.origin===location.origin&&['64','128','256','512'].includes(block))u.searchParams.set('trxBlockKiB',block);
 return u.href;
}
async function trxPE(file){
 const b=new DataView(await file.slice(0,64).arrayBuffer());
 if(b.byteLength<64||b.getUint16(0,true)!==0x5a4d)throw Error('Не Windows PE EXE');
 const off=b.getUint32(60,true);
 if(off+26>file.size)throw Error('Повреждённый PE');
 const p=new DataView(await file.slice(off,off+26).arrayBuffer());
 if(p.getUint32(0,true)!==0x4550)throw Error('Нет подписи PE');
 const machine=p.getUint16(4,true),magic=p.getUint16(24,true);
 if(machine===0x14c&&magic===0x10b)return 'x86';
 if(machine===0x8664&&magic===0x20b)return 'x64';
 return 'unsupported';
}
async function trxCheckPE(file){
 const arch=await trxPE(file);
 if(arch!=='x86')throw Error('Архитектура '+arch+' не поддерживается текущим ядром Win32');
 return arch;
}
async function trxZipExe(zip,name){
 const tail=new DataView(await zip.slice(Math.max(0,zip.size-65557)).arrayBuffer());
 let end=-1;
 for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){end=i;break}
 if(end<0)throw Error('ZIP: нет каталога');
 const size=tail.getUint32(end+12,true),offset=tail.getUint32(end+16,true);
 if(size>16777216||offset+size>zip.size)throw Error('ZIP каталог не поддерживается');
 const d=new DataView(await zip.slice(offset,offset+size).arrayBuffer());
 for(let i=0;i+46<=d.byteLength;){
 if(d.getUint32(i,true)!==0x02014b50)throw Error('ZIP каталог повреждён');
 const n=d.getUint16(i+28,true),next=i+46+n+d.getUint16(i+30,true)+d.getUint16(i+32,true);
 if(next>d.byteLength)throw Error('ZIP каталог повреждён');
 const path=new TextDecoder().decode(new Uint8Array(d.buffer,i+46,n));
 if(path===name){
 const method=d.getUint16(i+10,true),length=d.getUint32(i+20,true),off=d.getUint32(i+42,true);
 if(d.getUint16(i+8,true)&1)throw Error('Зашифрованный EXE');
 const h=new DataView(await zip.slice(off,off+30).arrayBuffer());
 if(h.byteLength!==30||h.getUint32(0,true)!==0x04034b50)throw Error('ZIP заголовок повреждён');
 const start=off+30+h.getUint16(26,true)+h.getUint16(28,true);
 if(start+length>offset)throw Error('ZIP данные повреждены');
 const payload=zip.slice(start,start+length);
 if(method===0)return trxCheckPE(payload);
 if(method!==8)throw Error('Метод сжатия EXE не поддерживается');
 // Read only a bounded prefix of a DEFLATE stream, never the complete EXE.
 const reader=payload.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const prefix=new Uint8Array(1024*1024);let used=0,need=64;
 try{while(used<need){const {done,value}=await reader.read();if(done)break;const n=Math.min(value.length,prefix.length-used);prefix.set(value.subarray(0,n),used);used+=n;if(used>=64){const v=new DataView(prefix.buffer);if(v.getUint16(0,true)!==0x5a4d)throw Error('Не Windows PE EXE');need=v.getUint32(60,true)+26;if(need>prefix.length)throw Error('PE заголовок слишком далеко');}}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 return trxCheckPE(new Blob([prefix.subarray(0,used)]));
 }
 i=next;
 }
 throw Error('EXE не найден в ZIP');
}
function trxImmersive(enable){
 const s=document.getElementById('gameStage');s.classList.toggle('trx-immersive',enable);
 document.body.classList.toggle('trx-playing',enable);
}
const trxPreviousClose=closeRuntime;
closeRuntime=function(){trxImmersive(false);return trxPreviousClose()};

const trxDiagPanel=document.createElement('details');
trxDiagPanel.className='panel';
trxDiagPanel.innerHTML='<summary>TRX Diagnostics · RAM / I/O / MIPS</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre><button type="button">Экспорт JSON</button>';
document.getElementById('gameStage').append(trxDiagPanel);
let trxLastMetrics=null;
function trxShowMetrics(data){
 trxLastMetrics=data;
 const mib=n=>n==null?'н/д':(n/1048576).toFixed(2)+' МиБ';
 trxDiagPanel.querySelector('pre').textContent=[
 'WASM: '+mib(data.heapBytes),'Пик WASM: '+mib(data.peakHeapBytes),
 'JS heap (если доступен): '+mib(data.jsHeapBytes),'Этап: '+data.stage,
 'Время: '+(data.elapsedMs/1000).toFixed(1)+' с',data.mips||'MIPS: ожидание',data.jit||'JIT: ожидание',
 ...data.disks.map(d=>d.path+': '+mib(d.sizeBytes)+' / кэш '+mib(d.cacheBytes)+' / I/O '+mib(d.readBytes)+' / '+d.ioMs.toFixed(1)+' мс / hit '+(100*d.hits/Math.max(1,d.hits+d.misses)).toFixed(1)+'%')
 ].join('\n');
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==document.getElementById('runtimeFrame').contentWindow||e.data?.type!=='trx-diagnostics')return;
 if(!Array.isArray(e.data.data?.disks))return;
 trxShowMetrics(e.data.data);
});
try{const saved=JSON.parse(localStorage.getItem('trx-last-diagnostics'));if(saved&&Array.isArray(saved.disks)){trxShowMetrics(saved);trxDiagPanel.querySelector('pre').textContent='Последний сохранённый сеанс\n'+trxDiagPanel.querySelector('pre').textContent;}}catch{}
trxDiagPanel.querySelector('button').onclick=()=>{
 if(!trxLastMetrics)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(trxLastMetrics,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='trx-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
};
