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
  const cars = q => 100*Math.floor(q/4) + [0,40,70,110][q%4];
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
  return {sizes,cars,ordered,promoKey,valid};
})();
