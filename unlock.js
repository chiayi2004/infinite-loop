(async function(){
'use strict';
const by=id=>document.getElementById(id);
const dbName='il-access-v1', objectStore='local', record='unlock';
const hash=location.hash;
let token=hash.startsWith('#unlock=')?hash.slice(8):'';
let invite=hash.startsWith('#pair=')?hash:'';
if(token||invite)history.replaceState(null,'',location.pathname);
const key=by('key'), enter=by('enter'), msg=by('msg'), intro=by('instruction'), gate=by('gate');
let inFlight=false, memory=null;
function keyDb(method,value){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(objectStore);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction(objectStore,method==='get'?'readonly':'readwrite'), store=tx.objectStore(objectStore);
      const q=method==='put'?store.put(value,record):store[method](record);
      tx.oncomplete=()=>{db.close();resolve(q.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
function invalid(){
  token='';key.value='';key.hidden=false;memory=null;
  intro.textContent='請輸入私人入口卡上的金鑰。';
  msg.textContent='金鑰無法解鎖此版本，請確認是否使用最新的入口卡。';
}
async function unlock(saved){
  if(inFlight)return;
  inFlight=true;enter.disabled=true;msg.textContent='正在讀取密封檔案…';
  try{
    if(!saved){
      const value=token||key.value.trim();
      if(!/^[A-Za-z0-9_-]{43}$/.test(value))return invalid();
      const bytes=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
      memory=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
    }else memory=saved;
    const files=["app-d3a40fe5e5ab-0.bin","app-d3a40fe5e5ab-1.bin","app-d3a40fe5e5ab-2.bin","app-d3a40fe5e5ab-3.bin","app-d3a40fe5e5ab-4.bin","app-d3a40fe5e5ab-5.bin","app-d3a40fe5e5ab-6.bin"];
    const chunks=await Promise.all(files.map(async f=>{
      const resp=await fetch('./'+f,{credentials:'omit',referrerPolicy:'no-referrer'});
      if(!resp.ok)throw Error('network');
      return resp.arrayBuffer();
    }));
    const sealed=await new Blob(chunks).arrayBuffer();
    let html;
    try{
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(sealed,0,12)},memory,sealed.slice(12));
      html=new TextDecoder().decode(raw);
    }catch{return invalid()}
    if(!saved&&by('remember').checked){
      try{await keyDb('put',memory)}
      catch{msg.textContent='此瀏覽器無法記住金鑰，請取消勾選再解鎖。';return}
    }
    token='';key.value='';
    if(invite)history.replaceState(null,'',location.pathname+invite);
    invite='';
    window.lockTheLoop=async()=>{
      try{await keyDb('delete')}catch{alert('未能清除此裝置的授權，請稍後再試。');return}
      location.replace(location.pathname+'?locked');
    };
    document.open();document.write(html);document.close();
  }catch{msg.textContent='無法讀取遊戲。請檢查網路，稍後重試。'}
  finally{enter.disabled=false;inFlight=false}
}
gate.addEventListener('submit',e=>{e.preventDefault();unlock()});
if(token&&/^[A-Za-z0-9_-]{43}$/.test(token)){
  key.hidden=true;intro.textContent='已讀取私人入口卡。請確認這是你自己的裝置。';
}else{
  token='';
  if(invite)intro.textContent='已收到配對邀請。請先輸入私人金鑰。';
  const saved=await keyDb('get').catch(()=>null);
  if(saved&&!inFlight)await unlock(saved);
}
})();
