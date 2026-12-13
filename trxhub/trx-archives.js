function trxArchiveParts(item,library){
 const m=/^(.*\.7z)\.(\d+)$/i.exec(item.name);
 if(m){
  const parts=library.map(x=>({x,m:/^(.*\.7z)\.(\d+)$/i.exec(x.name)})).filter(y=>y.m&&y.m[1].toLowerCase()===m[1].toLowerCase()).sort((a,b)=>Number(a.m[2])-Number(b.m[2]));
  if(parts.some((x,i)=>Number(x.m[2])!==i+1))throw Error('Не хватает томов 7z');
  return {format:'7z',files:parts.map(y=>y.x.file)};
 }
 const r=/^(.*)\.part(\d+)\.rar$/i.exec(item.name);
 if(r){
  const parts=library.map(x=>({x,m:/^(.*)\.part(\d+)\.rar$/i.exec(x.name)})).filter(y=>y.m&&y.m[1].toLowerCase()===r[1].toLowerCase()).sort((a,b)=>Number(a.m[2])-Number(b.m[2]));
  if(parts.some((x,i)=>Number(x.m[2])!==i+1))throw Error('Не хватает томов RAR');
  return {format:'rar',files:parts.map(y=>new File([y.x.file],y.x.name))};
 }
 if(/\.rar$/i.test(item.name)){
  const base=item.name.slice(0,-4).toLowerCase(),vol=library.filter(x=>x.name.slice(0,-4).toLowerCase()===base&&/\.r\d\d$/i.test(x.name)).sort((a,b)=>a.name.localeCompare(b.name));
  if(vol.some((x,i)=>Number(x.name.slice(-2))!==i))throw Error('Не хватает томов RAR');
  return {format:'rar',files:[item,...vol].map(x=>new File([x.file],x.name))};
 }
 if(/\.7z$/i.test(item.name))return {format:'7z',files:[item.file]};
 throw Error('Неизвестный архив');
}
async function trxConvertArchive(item,library,progress=()=>{}){
 if(!navigator.storage?.getDirectory)throw Error('Для распаковки требуется OPFS');
 const {format,files}=trxArchiveParts(item,library);
 const dest='trx-extract-'+crypto.randomUUID(),root=await navigator.storage.getDirectory();
 const bytes=files.reduce((n,f)=>n+f.size,0);
 if(bytes>256*1024*1024&&!confirm('Распаковщик использует память для входного 7z или выходных файлов RAR. Возможен сбой Safari. Продолжить?'))throw Error('Отменено');
 try{
  await new Promise((resolve,reject)=>{
   const worker=new Worker('./trx-archive-worker.js',{type:'module'});
   const finish=(error)=>{clearTimeout(timer);worker.terminate();error?reject(error):resolve()};
   const timer=setTimeout(()=>finish(Error('Время распаковки истекло')),15*60*1000);
   worker.onerror=e=>finish(Error(e.message));
   worker.onmessage=({data:m})=>{if(m.type==='done')finish();else if(m.type==='error')finish(Error(m.message));else if(m.type==='progress')progress('Распаковка: '+(m.totalBytes?Math.floor(m.processedBytes/m.totalBytes*100)+'%':m.currentFile||''));};
   worker.postMessage({format,files,dest});
  });
  const dir=await root.getDirectoryHandle(dest),entries=[];
  async function walk(d,prefix=''){
   for await(const [name,h] of d.entries()){
    if(/[\\\/:\x00]/.test(name)||name==='..')throw Error('Небезопасный путь');
    const path=prefix+name;
    if(h.kind==='directory')await walk(h,path+'/');
    else entries.push({name:path,file:await h.getFile()});
   }
  }
  await walk(dir);
  const exes=entries.filter(x=>/\.exe$/i.test(x.name));
  if(!exes.length)throw Error('В архиве нет EXE');
  const exe=exes.length===1?exes[0].name:prompt('Выберите точный путь EXE:\n'+exes.map(x=>x.name).join('\n'),exes[0].name);
  if(!exes.some(x=>x.name===exe))throw Error('EXE не выбран');
  // Build classic ZIP from per-file Blob slices, adjusting central directory offsets.
  const locals=[],central=[];let offset=0,cs=0;
  for(const entry of entries){
   progress('Упаковка: '+entry.name);
   const zip=await trxZip(entry.file,entry.name);
   const n=new TextEncoder().encode(entry.name).length,l=30+n+entry.file.size,c=46+n;
   if(offset+l>=0xffffffff||cs+c>=0xffffffff||entries.length>=65535)throw Error('Требуется ZIP64');
   const header=new Uint8Array(await zip.slice(l,l+c).arrayBuffer());
   new DataView(header.buffer).setUint32(42,offset,true);
   locals.push(zip.slice(0,l));central.push(header);offset+=l;cs+=c;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);
  return {pkg:new Blob([...locals,...central,end],{type:'application/zip'}),exe,cleanup:()=>root.removeEntry(dest,{recursive:true})};
 }catch(e){await root.removeEntry(dest,{recursive:true}).catch(()=>{});throw e;}
}
