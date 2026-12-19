window.SJRules = (() => {
  const fixed = [[60,60,50],[80,80,70],[100,100,90],[140,130,120]];
  function sizes(cat, previous, defaults) {
    if (cat === 'kb') return previous.length ? previous : defaults;
    const rows = cat === 'car' ? [['سجاد سيارات',40,40]] : fixed.map(([cm,p,a])=>[cm+' سم',p,a]);
    return rows.map(([l,p,a],i)=>{
      const old = previous.find(z=>z.raw===l || z.l===l) || previous[i];
      return {l,raw:l,p,a,d:old?.d || defaults[Math.min(i,defaults.length-1)].d};
    });
  }
  const key = cat => cat==='kb'?'cfg_sizes':'cfg_sizes_'+cat;
  function rows(cat, config, kb) {
    const car=cat==='car';
    try {
      const data=JSON.parse(config[key(cat)]);
      if(Array.isArray(data)&&data.length&&data.every(z=>z && Number.isFinite(+z.p)&&+z.p>0&&
        (car ? Number.isSafeInteger(+z.q)&&+z.q>0 : typeof z.l==='string'&&z.l.trim())) &&
        (!car||data.some(z=>+z.q===1)))
        return data.map(z=>({...z,p:+z.p,a:+z.a>0?+z.a:+z.p,d:+z.d||0,...(car?{q:+z.q}:{})}));
    } catch {}
    if(cat==='kb') return kb.map(z=>({...z}));
    if(car) return [[1,40],[2,70],[4,100]].map(([q,p])=>({q,p,a:p,d:5}));
    return fixed.map(([cm,p,a],i)=>({l:cm+' سم',p,a,d:[7,10,14,14][i]}));
  }
  function cars(q,packs=rows('car',{}),field='p'){
    let total=0;
    for(const pack of [...packs].sort((a,b)=>b.q-a.q)){
      total+=Math.floor(q/pack.q)*pack[field];
      q%=pack.q;
    }
    return Math.round(total*100)/100;
  }
  function ordered(rows,value) {
    let ids;
    try { ids = JSON.parse(value); } catch { return rows; }
    if (!Array.isArray(ids)) return rows;
    const rank = new Map(ids.map((id,i)=>[String(id),i]));
    return rows.sort((a,b)=>(rank.get(String(a.id))??ids.length)-(rank.get(String(b.id))??ids.length));
  }
  async function promoKey(code) {
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sj-promo:'+code));
    return 'pc'+Array.from(new Uint8Array(digest).slice(0,12),v=>v.toString(16).padStart(2,'0')).join('');
  }
  const valid = code => /^[A-Z0-9_\-\u0621-\u063a\u0641-\u064a\u0660-\u0669]{1,40}$/.test(code);
  return {key,rows,sizes,cars,ordered,promoKey,valid};
})();
