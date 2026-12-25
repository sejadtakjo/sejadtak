import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
const file=p=>read(p,'utf8');
mkdirSync('dist',{recursive:true});
let admin=file('admin.html').replace(/<script src="https:.*supabase.*<\/script>/,'<script src="/admin-client.js"></script>');
function replaceBlock(s,a,b,t){const i=s.indexOf(a),j=s.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return s.slice(0,i)+t+s.slice(j)}
admin=replaceBlock(admin,'if (!window.supabase','/* ---------- تسجيل الدخول','var sb=window.storeClient;\n');
admin=replaceBlock(admin,'function watchOrders()', 'function loadOrders(',`let orderTimer, latest;
function watchOrders(){
 clearInterval(orderTimer);latest=null;
 loadOrders(true);loadPending();
 orderTimer=setInterval(()=>{if(!document.hidden){loadOrders(true);loadPending()}},45000);
}
`);
admin=admin.replace('orders = r.data || [];',`orders = r.data || [];
 if(latest!==null && orders[0]?.status==='new' && latest!==orders[0].id){
   beep();toast('وصل طلب جديد 🧶');
   if(window.Notification && Notification.permission==='granted')new Notification('طلب جديد في سجادتك');
 }
 latest=orders[0]?.id||'';`).replace('function logout() {','function logout() { clearInterval(orderTimer);');
admin=replaceBlock(admin,'function watchCart()', 'setInterval(function () { if (sb && cartCard','function watchCart(){}\n');
admin=replaceBlock(admin,"  body.appendChild(h('div', { class: 'card', style: 'width:100%' },\n    h('h3', { style: 'color:var(--orange);font-size:20px' }, 'تغيير كلمة السر')","/* ---------- البداية", "  body.appendChild(h('p',null,'تُدار كلمة دخول الإدارة من إعدادات Cloudflare.'));\n}\n");
admin=admin.replace("function rmImg(url) {","function rmImg(url) { if(!String(url).startsWith(location.origin+'/storage/')) return;").replace("var sel = h('select', { style: 'width:auto;min-height:38px'","var sel = h('select', { disabled:o.status==='cancel', style: 'width:auto;min-height:38px'").replace("o.status === 'approved' ? null","['approved','cancel'].includes(o.status) ? null");
let shop=file('index.html').replace('product_id: stockKey(PM[it.id]),','product_id: stockKey(PM[it.id]), category: PM[it.id].cat, si:it.si, ci:it.ci||0,').replace('submit({ name: nm,','submit({ requestId:ord.requestId ||= crypto.randomUUID(),zone:ord.zone,code:ord.promo?.code||"",name: nm,').replace('const url = u => { u = String(u || \'\');','const url = u => { u = String(u || \'\'); if(u.includes(".supabase.co/"))return "";').replace(" + p.name + '\">' : ''; };"," + p.name + '\">' : '<span class=\"await-photo\">الصورة قريباً</span>'; };").replace('</head>','<meta name="robots" content="noindex,nofollow"><style>.await-photo{display:grid;place-items:center;height:100%;color:#edba84;background:#30251d;border-radius:14px;font-weight:700}</style></head>');
shop=shop.replace('const work = !file ?', 'const work = !file ?').replace("if(ok==='stock-conflict')","if(ok==='stock-conflict')").replace("if (ord.mode === 'cart') { cart = [];",`for (const it of ord.items) for(const p of P) if(p.stock!=null && stockKey(p)===stockKey(PM[it.id])) p.stock=Math.max(0,p.stock-it.q);
      doc.querySelectorAll('[data-rail]').forEach(r=>r.replaceChildren());paintRails();
      if (ord.mode === 'cart') { cart = [];`);
admin=admin.replace('  var wa = h(', "  const channelInput=h('input',{dir:'ltr',autocomplete:'off',placeholder:'Topic أو رابط https://ntfy.sh/…'});\n  const info=h('small',{class:'hint'},'أدخل نفس اسم الموضوع المشترك فيه بتطبيق ntfy. لا تدخل كلمة مرور.');\n  const sendTest=h('button',{class:'btn',type:'button',onclick:async()=>{\n    sendTest.disabled=true;\n    const r=await sb.alerts({op:'test',topic:channelInput.value.trim()});\n    sendTest.disabled=false;\n    if(r.error){info.textContent='تعذّر الإرسال. تأكد من اسم الموضوع وصلاحية النشر.';return}\n    channelInput.value=''; info.textContent='تم حفظ الموضوع وقبل ntfy إشعار الاختبار. تأكد من وصوله لهاتفك.';\n  }},'حفظ وإرسال اختبار');\n  body.appendChild(h('div',{class:'card',style:'width:100%'},h('h3',null,'إشعارات الطلبات · ntfy'),channelInput,info,sendTest));\n  sb.alerts({op:'state'}).then(r=>{if(r.data?.enabled)info.textContent='مفعّلة. اترك الحقل فارغاً لاختبار الموضوع الحالي.'});\n  var wa = h(");
shop=shop.replaceAll('.length || 3)', '.length || 1)').replace('class="gal" data-gal', `class="gal'+(nImg<2?' single-photo':'')+'" data-gal`).replace('</style>', '.single-photo .garr,.single-photo+.gdots{display:none!important}</style>');
write('dist/admin.html',admin);write('dist/index.html',shop);
for(const p of ['shop-rules.js','admin-client.js'])write('dist/'+p,file(p));
write('dist/config.js',"window.SJ_CFG={url:location.origin,key:'same-origin'}");
write('dist/_worker.js',file('shop-rules.js').replace('window.SJRules','const rules')+'\n'+file('worker.mjs'));
write('dist/_routes.json',JSON.stringify({version:1,include:['/api/*','/rest/*','/storage/*'],exclude:[]}));
write('dist/_headers','/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  X-Frame-Options: DENY\n');
// Keep staging visibly distinct, with no live checkout for anonymous visitors.
if(!process.env.LIVE_BUILD)shop=shop.replace('<body>', '<body><div id="sj-preview" style="position:fixed;bottom:8px;left:8px;z-index:99999;background:#271c16;color:#fff1de;padding:6px 12px;border-radius:12px;pointer-events:none;font-size:13px">نسخة تجريبية · الطلبات متوقفة</div>').replace('const openOrder = (items, mode) => {',`const openOrder = async (items, mode) => {
      const permission=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
      if(!permission?.session) return toast('نسخة تجريبية، الطلبات متوقفة');`);
if(process.env.LIVE_BUILD)shop=shop.replace('<meta name="robots" content="noindex,nofollow">','');
write('dist/index.html',shop);

admin=admin.replace('if (!r.data.session) return loginView();', "if (!r.data.session) return loginView(r.error ? 'تعذّر الاتصال بخدمة الإدارة.' : r.data.setupError);");
write('dist/admin.html',admin);
