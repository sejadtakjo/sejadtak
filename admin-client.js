window.storeClient=(()=>{
 async function api(path,payload,method='POST'){
   try{
     const binary=payload instanceof Blob;
     const r=await fetch(path,{method,cache:'no-store',headers:{'Content-Type':binary?payload.type:'application/json'},body:method==='GET'?undefined:binary?payload:JSON.stringify(payload||{})});
     if(!r.ok)return {error:{message:r.status===409?'تغيّرت البيانات أو الكمية. حدّث الصفحة وحاول مجدداً.':'تعذّر تنفيذ العملية. تحقق من تسجيل الدخول.'},data:{}};
     return {data:await r.json()};
   }catch{return {error:{message:'تعذّر الاتصال'},data:{}}}
 }
 function from(table){
   const q={table,op:'select',filters:[]};
   const b={select(){return b},order(){return b},limit(n){q.limit=n;return b},maybeSingle(){q.single=true;return b},
    then(ok,no){return api('/api/manage',q).then(ok,no)}};
   for(const op of ['insert','update','delete','upsert'])b[op]=(values)=>{Object.assign(q,{op,values});return b};
   for(const type of ['eq','in','like'])b[type]=(key,value)=>{q.filters.push({type,key,value});return b};
   return b;
 }
 const url=(bucket,path)=>location.origin+'/storage/v1/object/public/'+bucket+'/'+path;
 return {alerts:q=>api('/api/alerts',q),from,auth:{getSession:()=>api('/api/session',null,'GET'),signInWithPassword:v=>api('/api/login',v),signOut:()=>api('/api/logout')},
 rpc:(op,args)=>api('/api/rpc',{op,...args}),
 storage:{from:bucket=>({
   upload:(path,blob)=>api('/storage/v1/object/'+bucket+'/'+path,blob),
   getPublicUrl:path=>({data:{publicUrl:url(bucket,path)}}),
   createSignedUrls:async paths=>({data:paths.map(path=>({path,signedUrl:url(bucket,path)}))}),
   remove:paths=>api('/api/remove',{bucket,paths})
 })}};
})();
