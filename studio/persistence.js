/* NLA Studio local recovery store. IndexedDB keeps large audio/image projects out of localStorage. */
(()=>{
 'use strict';
 const DB_NAME='nla-studio-recovery',STORE='projects',KEY='current';
 function open(){
  return new Promise((resolve,reject)=>{
   if(!('indexedDB'in window)){reject(new Error('IndexedDB is unavailable'));return}
   const request=indexedDB.open(DB_NAME,1);
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'})};
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error||new Error('Could not open recovery storage'));
   request.onblocked=()=>reject(new Error('Recovery storage is blocked by another tab'));
  });
 }
 async function transact(mode,work){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);
   let request;
   try{request=work(store)}catch(error){reject(error);return}
   tx.oncomplete=()=>resolve(request?.result);
   tx.onerror=()=>reject(tx.error||new Error('Recovery storage transaction failed'));
   tx.onabort=()=>reject(tx.error||new Error('Recovery storage transaction aborted'));
  })}finally{db.close()}
 }
 window.NLAStudioRecovery={
  save:async data=>{const record={id:KEY,updatedAt:Date.now(),data};await transact('readwrite',store=>store.put(record));return record.updatedAt},
  load:async()=>{const record=await transact('readonly',store=>store.get(KEY));return record?.data||null},
  clear:async()=>{await transact('readwrite',store=>store.delete(KEY))}
 };
})();
