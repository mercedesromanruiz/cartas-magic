'use strict';
/* Datos: guardado en el dispositivo, consultas a Scryfall y precios. */
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const hoy=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const plano=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/æ/g,'ae').replace(/[^a-z0-9]+/g,' ').trim();
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const plural=(n,a,b)=>`${n.toLocaleString('es-ES')} ${n===1?a:b}`;
const ls={get(k,d){try{return JSON.parse(localStorage.getItem('cartas-'+k)||'null')??d}catch{return d}},set(k,v){try{localStorage.setItem('cartas-'+k,JSON.stringify(v))}catch{}},del(k){localStorage.removeItem('cartas-'+k)}};

const WEBS={
  cm:{n:'Cardmarket',m:'EUR'},
  tcg:{n:'TCGplayer',m:'USD'},
  ck:{n:'Card Kingdom',m:'USD'}};
const ACAB={nonfoil:'Normal',foil:'Foil',etched:'Foil grabado'};
const IDIO={en:'Inglés',es:'Español',fr:'Francés',de:'Alemán',it:'Italiano',pt:'Portugués',ja:'Japonés',ko:'Coreano',ru:'Ruso',zhs:'Chino simpl.',zht:'Chino trad.'};
const ESTA={NM:'Casi nueva (NM)',EX:'Excelente (EX)',GD:'Buena (GD)',LP:'Poco jugada (LP)',PL:'Jugada (PL)',PO:'Mal estado (PO)'};
const FORM={commander:'Commander',standard:'Estándar',pioneer:'Pioneer',modern:'Modern',legacy:'Legacy',vintage:'Vintage',pauper:'Pauper',premodern:'Premodern',brawl:'Brawl',casual:'Casual'};

/* ---------- almacenamiento ---------- */
const S={coleccion:{},mazos:{},fichas:{},historial:{},ck:{},cargado:false};
const SINC=['coleccion','mazos'];
let idb=null;
function abrirDB(){return new Promise((ok,ko)=>{const r=indexedDB.open('cartas-magic',1);r.onupgradeneeded=()=>{for(const n of['coleccion','mazos','fichas','historial'])r.result.createObjectStore(n)};r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)})}
function tx(st,modo,fn){return new Promise((ok,ko)=>{if(!idb)return ko(new Error('Sin base de datos'));const t=idb.transaction(st,modo);fn(t.objectStore(st));t.oncomplete=()=>ok();t.onerror=t.onabort=()=>ko(t.error)})}
function todo(st){return new Promise((ok,ko)=>{const o={},r=idb.transaction(st).objectStore(st).openCursor();r.onsuccess=()=>{const c=r.result;if(c){o[c.key]=c.value;c.continue()}else ok(o)};r.onerror=()=>ko(r.error)})}
const borrados=()=>ls.get('borrados',{});
function fallo(e){console.error(e);aviso(e?.name==='QuotaExceededError'?'No queda espacio en el dispositivo.':'No se pudo guardar. Inténtalo otra vez.')}
async function guardarLocal(c,id,o){S[c][id]=o;await tx(c,'readwrite',s=>s.put(o,id))}
async function quitarLocal(c,id){delete S[c][id];await tx(c,'readwrite',s=>s.delete(id))}
async function poner(c,id,o){try{await guardarLocal(c,id,{...o,mod:Date.now()});gh.programar()}catch(e){fallo(e)}}
async function quitar(c,id){const b=borrados();b[c+'/'+id]=Date.now();ls.set('borrados',b);try{await quitarLocal(c,id);gh.programar()}catch(e){fallo(e)}}

/* ---------- Scryfall ---------- */
// Scryfall pide un máximo de 2 consultas por segundo en búsquedas y 10 en el resto.
const sf=(()=>{
  let cola=Promise.resolve(),libre=0;
  function pedir(ruta,cuerpo){
    const lento=/^\/cards\/(search|named|collection|random)/.test(ruta);
    const p=cola.then(async()=>{
      for(let i=0;;i++){
        const falta=libre-Date.now();if(falta>0)await espera(falta);
        let r;
        try{r=await fetch('https://api.scryfall.com'+ruta,cuerpo?{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(cuerpo)}:{headers:{Accept:'application/json'}})}
        catch{throw {red:true}}
        finally{libre=Date.now()+(lento?520:110)}
        if(r.status===429&&i<2){libre=Date.now()+31000;continue}
        if(r.status===404)return null;
        if(!r.ok)throw {red:true,estado:r.status};
        return r.json();
      }
    });
    cola=p.catch(()=>{});
    return p;
  }
  return pedir;
})();

function aFicha(c){
  const f=c.card_faces||[],cara=f[0]||{},im=c.image_uris||cara.image_uris||{};
  return {id:c.id,oid:c.oracle_id||cara.oracle_id||c.id,n:c.name,set:c.set,setN:c.set_name,num:c.collector_number,lang:c.lang,r:c.rarity,
    mana:c.mana_cost??(f.map(x=>x.mana_cost).filter(Boolean).join(' // ')),cmc:c.cmc??cara.cmc??0,tipo:c.type_line||cara.type_line||'',
    txt:c.oracle_text??f.map(x=>`${x.name}\n${x.oracle_text||''}`).join('\n\n'),col:c.color_identity||[],
    img:im.normal||'',mini:im.small||im.normal||'',dorso:f[1]?.image_uris?.normal||'',
    fin:c.finishes||['nonfoil'],leg:c.legalities||{},sal:c.released_at||'',
    p:c.prices||{},ant:null,urls:{cm:c.purchase_uris?.cardmarket||'',tcg:c.purchase_uris?.tcgplayer||'',sf:c.scryfall_uri||''},dia:hoy()};
}
async function guardarFichas(cs){
  const fs=cs.map(aFicha);
  for(const f of fs){
    const v=S.fichas[f.id];
    // Recuerda el precio anterior para enseñar subidas y bajadas
    if(v)f.ant=v.dia!==f.dia?{p:v.p,dia:v.dia}:v.ant;
    S.fichas[f.id]=f;
  }
  try{await tx('fichas','readwrite',s=>{for(const f of fs)s.put(f,f.id)})}catch(e){console.error(e)}
  return fs;
}
const local=(set,num)=>Object.values(S.fichas).find(f=>f.set===set&&f.num===num&&f.lang==='en');
async function porNumero(set,num){
  const l=local(set,num);if(l)return l;
  const c=await sf(`/cards/${encodeURIComponent(set)}/${encodeURIComponent(num)}`);
  return c?(await guardarFichas([c]))[0]:null;
}
const nombreEn=async(set,num,lang)=>{const c=await sf(`/cards/${encodeURIComponent(set)}/${encodeURIComponent(num)}/${lang}`);return c?(c.printed_name||(c.card_faces||[]).map(f=>f.printed_name).filter(Boolean)[0]||''):''};
const buscarUrl=(q,extra='')=>'/cards/search?q='+encodeURIComponent(q)+extra;
// Busca por nombre en inglés y, si no aparece, en cualquier idioma
async function buscar(texto){
  const t=texto.replace(/["\\]/g,' ').trim();if(!t)return [];
  const r=await sf(buscarUrl(`${t} game:paper`,'&unique=cards&order=name'))||await sf(buscarUrl(`lang:any game:paper name:"${t}"`,'&unique=cards&order=name'));
  // Las fichas no salen en las búsquedas normales de Scryfall
  const k=await fichas.mejor(t);let fs=[];
  if(k&&k.s>=.9)fs=(await sf(buscarUrl(`(t:token or t:emblem) !"${k.en}" game:paper`,'&unique=cards&order=released')))?.data||[];
  // Primero los nombres que más se parecen a lo escrito
  const v=c=>Math.max(parecido(t,c.name),parecido(t,c.printed_name||''));
  return (r?r.data:[]).map(c=>({c,v:v(c)})).sort((a,b)=>b.v-a.v).map(x=>x.c).concat(fs);
}
async function ediciones(oid){
  const out=[];let r=await sf(buscarUrl(`oracleid:${oid} game:paper`,'&unique=prints&order=released&include_extras=true'));
  for(let i=0;r&&i<4;i++){out.push(...r.data);if(!r.has_more)break;r=await sf(buscarUrl(`oracleid:${oid} game:paper`,`&unique=prints&order=released&include_extras=true&page=${i+2}`))}
  return guardarFichas(out);
}
// Descarga varias cartas de golpe. Devuelve las fichas encontradas.
async function lote(ids,prog){
  const out=[];
  for(let i=0;i<ids.length;i+=75){
    prog?.(i,ids.length);
    const r=await sf('/cards/collection',{identifiers:ids.slice(i,i+75)});
    if(r)out.push(...await guardarFichas(r.data));
  }
  return out;
}
// Códigos de edición en papel, con el total de cartas que lleva impreso cada una y su fecha
async function listaEdiciones(){
  let e=ls.get('ediciones3',null);
  if(!e||Date.now()-e.t>7*864e5){
    try{const r=await sf('/sets');if(r){e={t:Date.now(),c:r.data.filter(s=>!s.digital).map(s=>[s.code,{n:s.printed_size||(s.set_type==='token'?s.card_count:0),sal:s.released_at||''}])};ls.set('ediciones3',e);ls.del('ediciones');ls.del('sets')}}catch(x){if(!e)throw x}
  }
  return new Map(e?.c||[]);
}

/* ---------- precios ---------- */
const num=v=>v==null||v===''?null:Number(v);
function precio(f,acab='nonfoil',web=ls.get('web','cm'),p=f?.p){
  if(!f||!p)return null;
  if(web==='ck'){const a=S.ck[f.set]?.precios?.[f.id];return a?num(a[{nonfoil:0,foil:1,etched:2}[acab]]):null}
  const m=web==='cm'?'eur':'usd';
  return num(p[{nonfoil:m,foil:m+'_foil',etched:m+'_etched'}[acab]]);
}
const fmt={};
function dinero(v,web=ls.get('web','cm')){
  if(v==null)return '—';const m=WEBS[web].m;
  fmt[m]??=new Intl.NumberFormat('es-ES',{style:'currency',currency:m,currencyDisplay:'narrowSymbol'});
  return fmt[m].format(v);
}
function enlaceWeb(f,web){
  if(web==='ck')return 'https://www.cardkingdom.com/catalog/search?search=header&filter%5Bname%5D='+encodeURIComponent(f.n);
  return f.urls?.[web]||(web==='cm'?'https://www.cardmarket.com/es/Magic/Products/Search?searchString='+encodeURIComponent(f.n):'https://www.tcgplayer.com/search/magic/product?q='+encodeURIComponent(f.n));
}
// Card Kingdom: archivos por edición que prepara cada día la tarea de GitHub (herramientas/precios.py)
async function cargarCK(){
  const sets=[...new Set([...lista().map(x=>x.f?.set),...Object.values(S.mazos).flatMap(m=>Object.values(m.cartas).map(c=>S.fichas[c.sid]?.set))])].filter(s=>s&&!S.ck[s]);
  await Promise.all(sets.map(cargarCKSet));
}
async function cargarCKSet(s){if(S.ck[s])return;try{const r=await fetch(`precios/${encodeURIComponent(s)}.json`);S.ck[s]=r.ok?await r.json():{precios:{}}}catch{}}
const lista=()=>Object.entries(S.coleccion).map(([id,e])=>({id,...e,f:S.fichas[e.sid]}));
function total(web,xs=lista()){let t=0,sin=0;for(const x of xs){const p=precio(x.f,x.acabado,web);if(p==null)sin+=x.n;else t+=p*x.n}return {t,sin}}

let refrescando=false;
async function refrescar(forzar,prog){
  if(refrescando||!S.cargado||!navigator.onLine)return;
  refrescando=true;
  try{
    const ids=new Set([...Object.values(S.coleccion).map(e=>e.sid),...Object.values(S.mazos).flatMap(m=>Object.values(m.cartas).map(c=>c.sid))]);
    const viejas=[...ids].filter(i=>i&&(forzar||S.fichas[i]?.dia!==hoy()));
    if(viejas.length)await lote(viejas.map(id=>({id})),prog);
    await cargarCK();
    if(ids.size){const h={eur:+total('cm').t.toFixed(2),usd:+total('tcg').t.toFixed(2),n:Object.values(S.coleccion).reduce((a,e)=>a+e.n,0)};S.historial[hoy()]=h;await tx('historial','readwrite',s=>s.put(h,hoy()))}
    ls.set('refresco',Date.now());
  }finally{refrescando=false}
}

/* ---------- biblioteca ---------- */
const clave=e=>[e.sid,e.acabado,e.idioma,e.estado,e.sitio||''].join('|');
async function meter(e,n=1){
  const k=clave(e),v=S.coleccion[k];
  await poner('coleccion',k,{sid:e.sid,oid:e.oid,acabado:e.acabado,idioma:e.idioma,estado:e.estado,sitio:e.sitio||'',revisar:!!(e.revisar||v?.revisar),n:(v?.n||0)+n,creada:Date.now()});
  return k;
}
async function sacar(k,n=1){const v=S.coleccion[k];if(!v)return;if(v.n<=n)await quitar('coleccion',k);else await poner('coleccion',k,{...v,n:v.n-n})}
const entrada=(f,o={})=>({sid:f.id,oid:f.oid,acabado:o.acabado&&f.fin.includes(o.acabado)?o.acabado:f.fin.includes('nonfoil')?'nonfoil':f.fin[0]||'nonfoil',idioma:o.idioma||'en',estado:o.estado||'NM',sitio:(o.sitio||'').trim(),revisar:!!o.revisar});
function tengo(){const t={};for(const e of Object.values(S.coleccion))t[e.oid]=(t[e.oid]||0)+e.n;return t}

/* ---------- leer listas y CSV ---------- */
function leerCSV(txt){
  const sep=(txt.split('\n')[0].match(/;/g)||[]).length>(txt.split('\n')[0].match(/,/g)||[]).length?';':',';
  const filas=[];let f=[],c='',q=false;
  for(let i=0;i<txt.length;i++){const x=txt[i];
    if(q){if(x==='"'){if(txt[i+1]==='"'){c+='"';i++}else q=false}else c+=x}
    else if(x==='"')q=true;else if(x===sep){f.push(c);c=''}else if(x==='\n'){f.push(c);filas.push(f);f=[];c=''}else if(x!=='\r')c+=x}
  if(c||f.length){f.push(c);filas.push(f)}
  return filas.filter(r=>r.some(v=>v.trim()));
}
function leerLista(txt){
  txt=txt.replace(/^\ufeff/,'').trim();
  const cab=plano(txt.split('\n')[0]);
  if(/\bname\b/.test(cab)&&/(quantity|count|set code|edition)/.test(cab)){
    const [h,...fs]=leerCSV(txt),hs=h.map(plano),ix=(...n)=>{for(const k of n){const i=hs.indexOf(k);if(i>=0)return i}return -1};
    const I={n:ix('quantity','count'),nom:ix('name'),set:ix('set code','edition','set'),num:ix('collector number','card number'),foil:ix('foil','printing'),id:ix('scryfall id'),idi:ix('language'),est:ix('condition')};
    const v=(r,k)=>I[k]<0?'':(r[I[k]]||'').trim();
    return fs.map(r=>{const fo=v(r,'foil').toLowerCase(),id=v(r,'idi').toLowerCase(),es=v(r,'est').toLowerCase().replace(/_/g,' ');
      return {n:parseInt(v(r,'n'))||1,nombre:v(r,'nom'),set:v(r,'set').toLowerCase(),num:v(r,'num'),id:v(r,'id'),zona:'main',
        acabado:fo==='etched'?'etched':fo&&!['normal','false','no'].includes(fo)?'foil':'nonfoil',
        idioma:IDIO[id]?id:({english:'en',spanish:'es',french:'fr',german:'de',italian:'it',portuguese:'pt',japanese:'ja',korean:'ko',russian:'ru'}[id]||'en'),
        estado:ESTA[es.toUpperCase()]?es.toUpperCase():/mint/.test(es)?'NM':/excellent/.test(es)?'EX':/^good/.test(es)?'GD':/light|slight/.test(es)?'LP':/moderate|heavy|^played/.test(es)?'PL':/poor|damaged/.test(es)?'PO':'NM'}}).filter(x=>x.nombre||x.id);
  }
  let zona='main';const out=[];
  for(let l of txt.split('\n')){
    l=l.trim();if(!l||l.startsWith('//')||l.startsWith('#'))continue;
    const z=plano(l.replace(/\(\d+\)/,''));
    if(['sideboard','banquillo','side'].includes(z)){zona='side';continue}
    if(['commander','comandante'].includes(z)){zona='cmd';continue}
    if(['deck','mainboard','mazo','main','principal'].includes(z)){zona='main';continue}
    let zl=zona;if(/^SB:/i.test(l)){zl='side';l=l.slice(3).trim()}
    const m=l.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+[([]([A-Za-z0-9]{2,6})[)\]](?:\s+([A-Za-z0-9★†-]+))?)?(?:\s+\*([FE])\*)?$/);
    if(m)out.push({n:parseInt(m[1])||1,nombre:m[2],set:(m[3]||'').toLowerCase(),num:m[4]||'',id:'',zona:zl,acabado:m[5]==='F'?'foil':m[5]==='E'?'etched':'nonfoil',idioma:'en',estado:'NM'});
  }
  return out;
}
const cara=n=>plano(String(n).split('//')[0]);
// Encuentra la ficha de cada línea. Devuelve {ok:[{...linea,f}],mal:[linea]}
async function resolver(ls_,prog){
  const ident=x=>x.set&&x.num?{set:x.set,collector_number:x.num}:x.id?{id:x.id}:x.set?{name:x.nombre.split('//')[0].trim(),set:x.set}:{name:x.nombre.split('//')[0].trim()};
  const vistos=new Map();for(const x of ls_)vistos.set(JSON.stringify(ident(x)),ident(x));
  const fs=await lote([...vistos.values()],prog);
  const id=new Map,sn=new Map,ns=new Map,no=new Map;
  for(const f of fs){id.set(f.id,f);sn.set(f.set+'/'+f.num,f);ns.set(f.set+'/'+cara(f.n),f);if(!no.has(cara(f.n)))no.set(cara(f.n),f)}
  const ok=[],mal=[];
  for(const x of ls_){
    let f=x.set&&x.num?sn.get(x.set+'/'+x.num):x.id?id.get(x.id):x.set?ns.get(x.set+'/'+cara(x.nombre)):no.get(cara(x.nombre));
    if(f&&f.lang!=='en'){const en=await porNumero(f.set,f.num);if(en)f=en}
    if(!f&&x.nombre){
      const r=await buscar(x.nombre),e=r.find(c=>[c.name,c.printed_name].some(v=>v&&cara(v)===cara(x.nombre)))||(r.length===1?r[0]:null);
      if(e)f=(e.lang==='en'?(await guardarFichas([e]))[0]:(await ediciones(e.oracle_id))[0]);
    }
    f?ok.push({...x,f}):mal.push(x);
  }
  return {ok,mal};
}
