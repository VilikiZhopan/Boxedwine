// Independent archive worker; no uploads.
self.onmessage=async ({data:m})=>{
 try{
  if(m.format==='7z'){
   const {extractToOpfs}=await import('./vendor/un7z/worker/opfs-extractor.js');
   const archive=await new Blob(m.files).arrayBuffer();
   await extractToOpfs({archive,destPath:m.dest,onProgress:p=>self.postMessage({type:'progress',...p})});
  }else{
   const {default:SevenZip}=await import('./vendor/7z/7zz.es6.js');
   const z=await SevenZip({print:()=>{},printErr:s=>self.postMessage({type:'log',message:s})});
   const fs=z.FS;fs.mkdir('/in');fs.mkdir('/out');
   if(!z.WORKERFS)throw Error('WORKERFS unavailable');
   fs.mount(z.WORKERFS,{files:m.files},'/in');
   const code=z.callMain(['x','-y','-pTRX_NO_PASSWORD','-o/out','/in/'+m.files[0].name]);
   if(typeof code==='number'&&code!==0)throw Error('7-Zip exit '+code);
   const root=await navigator.storage.getDirectory(),dest=await root.getDirectoryHandle(m.dest,{create:true});
   async function copy(path,dir){
    for(const name of fs.readdir(path)){
     if(name==='.'||name==='..')continue;
     if(/[\\\/:\x00]/.test(name))throw Error('Unsafe entry');
     const p=path+'/'+name,st=fs.lstat(p);
     if(fs.isDir(st.mode))await copy(p,await dir.getDirectoryHandle(name,{create:true}));
     else if(fs.isFile(st.mode)){
      const out=await (await dir.getFileHandle(name,{create:true})).createSyncAccessHandle();
      const input=fs.open(p,'r');try{const buf=new Uint8Array(1024*1024);let pos=0;while(pos<st.size){const n=fs.read(input,buf,0,Math.min(buf.length,st.size-pos),pos);if(!n||out.write(buf.subarray(0,n),{at:pos})!==n)throw Error('Short archive I/O');pos+=n;}out.truncate(pos);out.flush();}finally{fs.close(input);out.close();}
     }else throw Error('Unsupported archive entry');
    }
   }
   await copy('/out',dest);
  }
  self.postMessage({type:'done'});
 }catch(e){self.postMessage({type:'error',message:String(e)});}
};
