const json=(v,status=200,headers={})=>Response.json(v,{status,headers:{'Cache-Control':'no-store',...headers}});
function ensure(ok,status=400){if(!ok)throw new Response('Unavailable',{status})}
const cents=v=>Math.round(v*100);
const fields={
 products:'name cat disc sizes imgs active sort stock',
 offers:'kicker title badge body cta act img active sort',
 reviews:'stars name body img active pending sort',
 site_texts:'key value updated_at',
 promo_codes:'code percent active',
 orders:'status'
};
const decode=r=>{
 for(const k of ['sizes','imgs','items'])if(typeof r[k]==='string')r[k]=JSON.parse(r[k]);
 for(const k of ['active','pending'])if(k in r)r[k]=!!r[k];
 if(r.imgs)r.imgs=r.imgs.filter(v=>!v.includes('.supabase.co/'));
 if(r.sizes)for(const marker of r.sizes)if(marker.c)for(const c of marker.c)c.i=c.i.filter(v=>!v.includes('.supabase.co/'));
 return r;
};
async function list(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results.map(decode)}
async function manage(db,q){
 const t=q.table;ensure(Object.hasOwn(fields,t));
 const key=t==='site_texts'?'key':t==='promo_codes'?'code':'id';
 const filter=q.filters||[],args=[],clauses=[];
 for(const f of filter){
  ensure([key,'pending'].includes(f.key));
  if(f.type==='eq'){clauses.push(f.key+'=?');args.push(f.value)}
  else if(f.type==='in'){clauses.push(f.key+' IN (SELECT value FROM json_each(?))');args.push(JSON.stringify(f.value))}
  else if(f.type==='like'){clauses.push(f.key+' LIKE ?');args.push(f.value)}
  else ensure(false)
 }
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 if(q.op==='select'){
  const order=t==='orders'?' ORDER BY created_at DESC,rowid DESC LIMIT 200': ['products','offers','reviews'].includes(t)?' ORDER BY sort,created_at':'';
  const data=await list(db,'SELECT * FROM '+t+where+order,...args);
  return json(q.single?data[0]||null:data)
 }
 const row=q.values||{},cols=Object.keys(row);
 ensure(cols.every(k=>fields[t].split(' ').includes(k)));
 if('stock' in row)ensure(row.stock===null||Number.isSafeInteger(row.stock)&&row.stock>=0);
 if('status' in row)ensure(['new','approved','doing','done','cancel'].includes(row.status));
 if(t==='products'&&q.op==='update'&&filter.some(f=>f.key==='id'&&f.type==='eq')&&('imgs' in row||'sizes' in row)){
  const old=await db.prepare('SELECT imgs,sizes FROM products'+where).bind(...args).first();
  if(old&&[old.imgs,old.sizes].some(s=>s?.includes('.supabase.co/'))){
   const pending=a=>(a||[]).filter(u=>u.startsWith(oldBase));
   if(Array.isArray(row.imgs))row.imgs=[...new Set([...row.imgs,...pending(JSON.parse(old.imgs||'[]'))])];
   if(Array.isArray(row.sizes)){
    const before=JSON.parse(old.sizes||'[]').find(m=>m.c),after=row.sizes.find(m=>m.g);
    if(before&&after)for(const color of before.c){
     const links=pending(color.i);if(!links.length)continue;
     after.c??=[];after.n0??=before.n0||'';
     const existing=after.c.find(c=>c.n===color.n);
     if(existing)existing.i=[...new Set([...existing.i,...links])];else after.c.push({n:color.n,i:links});
    }
   }
   clauses.push('imgs IS ? AND sizes IS ?');args.push(old.imgs,old.sizes);
  }
 }
 const values=cols.map(k=>['sizes','imgs'].includes(k)?JSON.stringify(row[k]):row[k]);
 if(['delete','update'].includes(q.op)){
  ensure(filter.some(f=>f.key===key&&f.type==='eq'));
  if(q.op==='delete')await db.prepare('DELETE FROM '+t+where).bind(...args).run();
  else {
   const res=await db.prepare('UPDATE '+t+' SET '+cols.map(k=>k+'=?').join(',')+' WHERE '+clauses.join(' AND ')).bind(...values,...args).run();
   if(clauses.length>filter.length)ensure((res.meta?.changes??res.changes)>0,409);
  }
 }else{
  ensure(['insert','upsert'].includes(q.op)&&t!=='orders');
  if(key==='id'){cols.push('id');values.push(crypto.randomUUID())}
  let sql='INSERT INTO '+t+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')';
  if(q.op==='upsert'){ensure(t==='site_texts');sql+=' ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP'}
  await db.prepare(sql).bind(...values).run();
 }
 return json(true)
}
async function stats(db,q){
 if(q.op==='is_admin')return json(true);
 if(q.op==='admin_cart_now'){
  const rows=await list(db,`WITH last AS (SELECT *,row_number() OVER(PARTITION BY vid,pid ORDER BY rowid DESC) AS rn FROM events WHERE created_at>datetime('now','-30 minutes') AND type='cart' AND label LIKE '@%') SELECT substr(label,2) AS name,vid,secs FROM last WHERE rn=1 AND secs>0`);
  const groups=new Map();let pieces=0;
  for(const {name,secs} of rows){const g=groups.get(name)||{name,pieces:0,people:0};g.pieces+=secs;pieces+=secs;g.people++;groups.set(name,g)}
  return json({people:new Set(rows.map(r=>r.vid)).size,pieces,items:[...groups.values()]})
 }
 ensure(q.op==='admin_stats');
 const days=Math.min(365,Math.max(1,Number(q.days)||7)),common=" FROM events WHERE created_at>=datetime('now',?) ";
 const read=(select,tail='')=>list(db,'SELECT '+select+common+tail,'-'+days+' days');
 const [[base],[times],hours,daily,products]=await Promise.all([
 read("count(distinct vid) visitors,count(distinct sid) sessions,count(case when type='product' then 1 end) product_views,count(case when type='cart' and label NOT LIKE '@%' then 1 end) cart_adds"),
 list(db,"SELECT count(*) timed_sessions,avg(s) avg_secs,max(s) max_secs FROM (SELECT max(secs) s"+common+" AND type='time' GROUP BY sid)",'-'+days+' days'),
 read("CAST(strftime('%H',created_at,'+3 hours') AS INTEGER) h,count(*) n","AND type='visit' GROUP BY h"),
 read("date(created_at,'+3 hours') d,count(*) n","AND type='visit' GROUP BY d ORDER BY d"),
 read("label name,sum(type='product') views,count(distinct CASE WHEN type='product' THEN vid END) uniq,sum(type='cart') carts","AND type IN ('product','cart') AND label NOT LIKE '@%' GROUP BY label ORDER BY views DESC LIMIT 100")
 ]);
 return json({...base,...times,hours,daily,products})
}
async function channel(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS store_alerts(id INTEGER PRIMARY KEY,topic TEXT NOT NULL)').run();
 return (await db.prepare('SELECT topic FROM store_alerts WHERE id=1').first())?.topic;
}
async function notify(topic,test=false){
 if(!topic)return false;
 const response=await fetch('https://ntfy.sh/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,title:'سجادتك',message:test?'اختبار إشعارات سجادتك':'وصلك طلب جديد 🧶 افتح لوحة الطلبات للتفاصيل',click:'https://www.sejadtak.shop/admin',priority:4}),signal:AbortSignal.timeout(7000)});
 return response.ok;
}
async function alerts(db,q){
 const current=await channel(db);
 if(q.op==='state')return json({enabled:!!current});
 const topic=String(q.topic||'').trim().replace(/^https:\/\/ntfy\.sh\//,'')||current;
 ensure(/^[a-zA-Z0-9_-]{1,64}$/.test(topic||''));
 ensure(await notify(topic,true),502);
 await db.prepare('INSERT OR REPLACE INTO store_alerts(id,topic) VALUES(1,?)').bind(topic).run();
 return json(true)
}
async function order(db,v,ctx){
 ensure(/^[a-f0-9-]{36}$/.test(v.requestId)&&['cart','single','custom'].includes(v.mode));
 ensure(['name','phone','address'].every(k=>typeof v[k]==='string'&&v[k].trim()&&v[k].length<=500));
 ensure(v.phone.replace(/[^0-9٠-٩]/g,'').length>=8&&['in','out'].includes(v.zone));
 const custom=v.mode==='custom';
 ensure(Array.isArray(v.items)&&v.items.length<=60&&(custom?v.items.length===0:v.items.length>0));
 if(custom)ensure(v.img&&/^[a-z0-9]+\.jpg$/.test(v.img)&&await db.prepare('SELECT 1 FROM media WHERE key=?').bind('order-images/'+v.img).first());
 const cfg=Object.fromEntries((await list(db,"SELECT key,value FROM site_texts WHERE key LIKE 'cfg_%'")).map(r=>[r.key,r.value]));
 const ship=JSON.parse(cfg.cfg_ship||'{"in":1.5,"out":2}')[v.zone];
 const discount=+cfg.cfg_discount||0;
 let promo=0;
 if(v.code){
  ensure(rules.valid(v.code));
  const raw=await db.prepare('SELECT value FROM site_texts WHERE key=?').bind(await rules.promoKey(v.code)).first();
  const c=raw?JSON.parse(raw.value):await db.prepare('SELECT * FROM promo_codes WHERE code=?').bind(v.code).first();
  ensure(c?.active&&+c.percent>0&&+c.percent<=90,409);promo=+c.percent
 }
 const products=await list(db,'SELECT * FROM products WHERE active=1 AND id IN (SELECT value FROM json_each(?))',JSON.stringify(v.items.map(i=>i.product_id)));
 let total=custom?0:cents(ship),days=0;
 const items=v.items.map(i=>{
  const p=products.find(p=>p.id===i.product_id),cat=i.category,q=i.qty;
  ensure(p&&Number.isInteger(q)&&q>0&&q<=20&&Number.isInteger(i.si)&&i.si>=0,409);
  const m=p.sizes.find(z=>z.g)||{},primary=cat===p.cat;
  ensure(primary||m.x?.includes(cat),409);
  const prev=primary?p.sizes.filter(z=>!z.g&&(z.a>0||z.p>0)):[];
  let rows=rules.rows(cat,cfg,[{l:'صغير',p:15,a:10,d:5},{l:'كبير',p:20,a:15,d:5}]);
  if(cat==='kb'){
   if(prev.length)rows=prev;
   else if(m.g!=='b')rows=[rows[m.g==='l'&&rows.length>1?1:0]];
  }else if(m.own&&prev.length&&(cat!=='car'||prev.some(z=>z.q===1)))rows=prev;
  if(cat==='car')rows.sort((a,b)=>a.q-b.q);
  const z=rows[i.si];ensure(z&&(cat!=='car'||i.si===0),409);
  const price=cat==='car'?(discount?Math.round(rules.cars(q,rows)*(100-discount))/100:rules.cars(q,rows,'a')):(discount?Math.round((z.p||z.a)*(100-discount))/100:z.a>0?+z.a:Math.round(z.p*(100-p.disc))/100)*q;
  const amount=Math.round(price*(100-promo));
  ensure(amount===cents(i.price)&&amount>0,409);
  const color=i.ci?m.c?.[i.ci-1]?.n:m.n0;
  const size=(cat==='car'?'سجاد سيارات':z.l)+(color?' - '+color:'')+(promo?' · '+v.code+' '+promo+'%':'');
  total+=amount;days=Math.max(days,+z.d||0);
  return {product_id:p.id,name:p.name,size,qty:q,price:amount/100}
 });
 ensure(total===cents(v.total),409);
 const area=(v.zone==='in'?'عمان':'خارج عمان')+' (توصيل '+ship+' د.أ)';
 const inserted=await db.prepare("INSERT INTO orders(id,name,phone,area,address,mode,items,total,days,img,status) VALUES(?,?,?,?,?,?,?,?,?,?,'new') ON CONFLICT(id) DO NOTHING").bind(v.requestId,v.name,v.phone,area,v.address,v.mode,JSON.stringify(items),total/100,days,custom?v.img:null).run();
 if(inserted.meta?.changes===1||inserted.changes===1){
   const task=channel(db).then(t=>notify(t)).catch(()=>false);
   if(ctx)ctx.waitUntil(task);else await task;
 }
 return json(true)
}
const oldBase='https://apdadwcxxezwjjdoglup.supabase.co/storage/v1/object/public/images/';
async function restorePhotos(env){
 const db=env.DB;
 try{if((await db.prepare('SELECT next_try FROM photo_restore WHERE id=1').first())?.next_try>Date.now())return}catch{}
 await db.prepare('CREATE TABLE IF NOT EXISTS photo_restore (id INTEGER PRIMARY KEY, next_try INTEGER, state TEXT)').run();
 const now=Date.now();
 const lock=await db.prepare("INSERT INTO photo_restore VALUES(1,?,'running') ON CONFLICT(id) DO UPDATE SET next_try=excluded.next_try,state='running' WHERE next_try<=? RETURNING id").bind(now+60000,now).first();
 if(!lock)return;
 const finish=(state,ms)=>db.prepare('UPDATE photo_restore SET next_try=?,state=? WHERE id=1 AND next_try=?').bind(now+ms,state,now+60000).run();
 const rows=(await db.prepare("SELECT id,imgs,sizes FROM products WHERE imgs LIKE '%supabase.co/%' OR sizes LIKE '%supabase.co/%' ORDER BY sort,created_at").all()).results;
 let count=0;
 for(const row of rows){
  const imgs=JSON.parse(row.imgs||'[]'),sizes=JSON.parse(row.sizes||'[]'),sets=[imgs,...sizes.flatMap(m=>(m.c||[]).map(c=>c.i||[]))];
  const keys=new Set();
  let failure='';
  for(const set of sets)for(const [i,url] of set.entries()){
   if(failure||count>=10||!url.startsWith(oldBase))continue;
   const file=url.slice(oldBase.length).split('?')[0];
   if(!/^(?:products\/)?[\w-]+\.(?:png|jpg|jpeg|webp)$/i.test(file))continue;
   const key='images/recovered/'+file.replace('/','-');
   let step='head';try{
    if(!await env.IMAGES.head(key)){
     step='fetch';
     const r=await fetch(oldBase+file,{redirect:'manual',signal:AbortSignal.timeout(14500)});
     if(!r.ok){failure='source-'+r.status;break}
     step='download';const b=await r.arrayBuffer(),v=new DataView(b);
     const type=b.byteLength<12||b.byteLength>10485760?'':v.getUint32(0)===0x89504e47?'image/png':v.getUint16(0)===0xffd8?'image/jpeg':v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250?'image/webp':'';
     step='put';if(!type||!await env.IMAGES.put(key,b,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:type}})){failure='invalid';break}
    }
    keys.add(key);count++;
    set[i]='https://www.sejadtak.shop/storage/v1/object/public/'+key;
   }catch(e){failure=step+(e.name==='TimeoutError'?'-timeout':'-error');break}
  }
  if(keys.size)await db.batch([...Array.from(keys,k=>db.prepare('INSERT OR IGNORE INTO media(key) VALUES(?)').bind(k)),db.prepare('UPDATE products SET imgs=?,sizes=? WHERE id=? AND imgs IS ? AND sizes IS ?').bind(JSON.stringify(imgs),JSON.stringify(sizes),row.id,row.imgs,row.sizes)]);
  if(failure)return finish(failure, failure==='source-402'?86400000:3600000);
  if(count>=10)return finish('more',0);
 }
 return finish('complete',86400000);
}
async function handle(req,env,ctx){
 const u=new URL(req.url),path=u.pathname,db=env.DB,post=req.method==='POST',get=req.method==='GET';
 if(!/^\/(api|rest|storage)\//.test(path))return env.ASSETS.fetch(req);
 ensure(get||post,405);
 const origin=req.headers.get('Origin');
 const shopOrigin=['https://www.sejadtak.shop','https://sejadtak.shop'].includes(origin);
 if(post)ensure(origin===u.origin||shopOrigin,403);
 ensure(db,503);
 const data=async()=>{ensure(req.headers.get('Content-Type')?.startsWith('application/json')&&Number(req.headers.get('content-length'))<200000);return req.json()};
 const token=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-sj=([0-9a-f-]{36})(?:;|$)/)?.[1];
 const session=async()=>!!(token&&await db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').bind(token,Date.now()).first());
 const setCookie=(id,age)=>json({session:!!id},200,{'Set-Cookie':'__Host-sj='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age});
 const setupError=!env.ADMIN_EMAIL||!env.ADMIN_PASSWORD?'إعدادات الدخول غير مكتملة في Cloudflare. تحقّق من حفظ ADMIN_EMAIL وADMIN_PASSWORD ثم أعد النشر.':env.ADMIN_PASSWORD.length<16?'كلمة مرور الإدارة المحفوظة في Cloudflare أقصر من 16 خانة. عدّل ADMIN_PASSWORD ثم أعد النشر.':'';
 if(path==='/api/session'&&get)return json({session:!setupError&&await session(),setupError});
 if(path==='/api/login'&&post){
  ensure(!setupError,503);
  const {email,password}=await data(),now=Date.now();
  const ip=req.headers.get('CF-Connecting-IP')||'unknown';
  await db.batch([db.prepare('DELETE FROM attempts WHERE expiry<?').bind(now),db.prepare('DELETE FROM sessions WHERE expires<?').bind(now)]);
  const rate=await db.prepare('INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(ip) DO UPDATE SET n=n+1 RETURNING n').bind(ip,now+60000).first();
  ensure(rate.n<=6,429);
  const hash=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  ensure(typeof password==='string'&&email?.toLowerCase()===env.ADMIN_EMAIL.toLowerCase()&&crypto.subtle.timingSafeEqual(await hash(password),await hash(env.ADMIN_PASSWORD)),403);
  const id=crypto.randomUUID();
  await db.prepare('INSERT INTO sessions VALUES (?,?)').bind(id,now+3600000).run();
  return setCookie(id,3600)
 }
 if(path==='/api/logout'&&post){
  if(token)await db.prepare('DELETE FROM sessions WHERE token=?').bind(token).run();
  return setCookie('',0)
 }
 if(get&&path==='/api/photo-progress'){
  const rows=(await db.prepare('SELECT imgs,sizes FROM products').all()).results;
  const refs=rows.flatMap(p=>[...JSON.parse(p.imgs||'[]'),...JSON.parse(p.sizes||'[]').flatMap(m=>(m.c||[]).flatMap(c=>c.i||[]))]);
  const done=refs.filter(x=>x.includes('/images/recovered/')).length,left=refs.filter(x=>x.includes('.supabase.co/')).length;
  let state='waiting';try{state=(await db.prepare('SELECT state FROM photo_restore WHERE id=1').first())?.state||state}catch{}
  const label=/^(waiting|running|more|complete|source-\d{3}|transfer|(?:fetch|download|head|put)-(?:timeout|error)|invalid)$/.test(state)?state:'unknown';
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سجادتك | نقل الصور</title><body style="background:#211812;color:#fff1de;font:20px system-ui;text-align:center;padding:10vh 1em"><h2>سجادتك · نقل صور المنتجات</h2><p>تم نقل ${done} · متبقي ${left}</p><progress value="${done}" max="${done+left||1}"></progress><p>${left===0?'اكتمل النقل':label==='source-402'?'توقّف التحميل من Supabase مؤقتاً. عند زيارة المتجر بعد مرور 24 ساعة سيحاول مجدداً.':label==='more'?'بانتظار الدفعة التالية':label==='running'?'جارٍ نقل الصور':'بانتظار توفّر الصور'}</p><small dir="ltr">${label}</small><br><a style="color:#ffa866" href="/">المتجر</a></body></html>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'}})
 }
 if(path.startsWith('/api/')){
  ensure(post&&await session(),403);
  const q=await data();
  if(path==='/api/alerts')return alerts(db,q);
  if(path==='/api/manage')return manage(db,q);
  if(path==='/api/rpc')return stats(db,q);
  if(path==='/api/remove'){
   ensure(['images','order-images'].includes(q.bucket)&&Array.isArray(q.paths));
   for(const key of q.paths){
    ensure(/^[a-zA-Z0-9._/-]+$/.test(key)&&!key.includes('..'));
    await env.IMAGES.delete(q.bucket+'/'+key);
    await db.prepare('DELETE FROM media WHERE key=?').bind(q.bucket+'/'+key).run()
   }return json(true)
  }
  ensure(false,404)
 }
 if(get&&path.startsWith('/rest/v1/')){
  const t=path.slice(9),params=u.searchParams;
  if(t==='products'||t==='offers'||t==='reviews'){
   if(t==='products'&&ctx&&env.IMAGES){
    const raw=(await db.prepare('SELECT * FROM products WHERE active=1 ORDER BY sort,created_at').all()).results;
    if(raw.some(p=>[p.imgs,p.sizes].some(x=>x?.includes('.supabase.co/'))))ctx.waitUntil(restorePhotos(env).catch(()=>{}));
    return json(raw.map(decode))
   }
   const rows=await list(db,'SELECT * FROM '+t+' WHERE active=1'+(t==='reviews'?' AND pending=0':'')+' ORDER BY sort,created_at');
   return json(rows)
  }
  if(t==='site_texts'){
   const k=params.get('key')?.slice(3);
   if(k){ensure(/^pc[a-f0-9]{24}$/.test(k));return json(await list(db,'SELECT value FROM site_texts WHERE key=?',k))}
   return json(await list(db,"SELECT key,value FROM site_texts WHERE key NOT LIKE 'pc%'"))
  }
  if(t==='promo_codes')return json(await list(db,'SELECT percent,active FROM promo_codes WHERE code=?',params.get('code')?.slice(3)||''));
  ensure(false,404)
 }
 if(post&&!shopOrigin&&env.STORE_LIVE!=='yes')ensure(await session(),403);
 const storage=path.match(/^\/storage\/v1\/object\/(public\/)?(images|order-images)\/([\w-]+(?:\/[\w-]+)?\.(?:jpg|jpeg|png|webp))$/);
 if(storage){
  const [,pub,bucket,file]=storage,key=bucket+'/'+file;
  ensure(env.IMAGES,503);
  if(get&&pub){
   const priv=bucket==='order-images';
   if(priv)ensure(await session(),403);
   if(!priv&&file.startsWith('reviews/')&&!await session())ensure(await db.prepare('SELECT 1 FROM reviews WHERE active=1 AND pending=0 AND img IN (?,?,?)').bind(u.href,'https://www.sejadtak.shop'+path,'https://sejadtak.shop'+path).first(),404);
   const obj=await env.IMAGES.get(key);ensure(obj,404);
   return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata?.contentType||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':priv?'private,no-store':'public,max-age=86400'}})
  }
  ensure(post&&!pub);
  if(bucket==='images'&&!file.startsWith('reviews/'))ensure(await session(),403);
  const type=req.headers.get('Content-Type'),size=Number(req.headers.get('Content-Length'));
  ensure(size>0&&size<=5242880&&['image/png','image/jpeg','image/webp'].includes(type));
  const bytes=await req.arrayBuffer(),v=new DataView(bytes);
  ensure(bytes.byteLength>=12&&(type==='image/jpeg'?v.getUint16(0)===0xffd8:type==='image/png'?v.getUint32(0)===0x89504e47:v.getUint32(0)===0x52494646&&v.getUint32(8)===0x57454250));
  ensure(await env.IMAGES.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:type}}),409);
  await db.prepare('INSERT OR IGNORE INTO media(key) VALUES(?)').bind(key).run();
  return json(true)
 }
 if(post&&path.startsWith('/rest/v1/')){
  const o=await data();
  if(path.endsWith('/orders'))return order(db,o,ctx);
  if(path.endsWith('/events')){
   ensure(['visit','product','time','cart'].includes(o.type));
   await db.prepare('INSERT INTO events(type,sid,vid,pid,label,secs) VALUES(?,?,?,?,?,?)').bind(o.type,...['sid','vid','pid','label'].map(k=>String(o[k]||'').slice(0,120)),Math.min(86400,Math.max(0,o.secs|0))).run();
   return json(true)
  }
  if(path.endsWith('/reviews')){
   ensure(!o.img||o.img.startsWith(origin+'/storage/v1/object/public/images/reviews/'));
   await db.prepare('INSERT INTO reviews(id,body,name,stars,img,active,pending) VALUES(?,?,?,?,?,0,1)').bind(crypto.randomUUID(),String(o.body||'').slice(0,1000),String(o.name||'').slice(0,90),Math.min(5,Math.max(1,o.stars|0)),o.img||'').run();
   return json(true)
  }
 }
 ensure(false,404)
}
export default {async fetch(req,env,ctx){
 try{return await handle(req,env,ctx)}
 catch(e){
  if(e instanceof Response)return e;
  if(/insufficient_stock|invalid_order_items|cancelled/.test(e.message))return json({error:'conflict'},409);
  return json({error:'request_failed'},500)
 }
}};
