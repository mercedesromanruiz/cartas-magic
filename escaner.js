'use strict';
/* Escáner: vigila la cámara, captura cuando la carta se queda quieta, lee el nombre y el número de colección, y la añade. */
const guiones={};
function cargarScript(src){return guiones[src]??=new Promise((ok,ko)=>{const e=document.createElement('script');e.src=src;e.onload=()=>ok();e.onerror=()=>{delete guiones[src];ko(new Error('No se pudo cargar '+src))};document.head.append(e)})}

/* ---------- interpretar el texto leído ---------- */
const LENGUAS={EN:'en',ES:'es',SP:'es',FR:'fr',DE:'de',GE:'de',IT:'it',PT:'pt',JP:'ja',JA:'ja',KR:'ko',RU:'ru',CS:'zhs',CT:'zht'};
const aNumero=s=>s.replace(/[OQD]/g,'0').replace(/[IL|]/g,'1').replace(/S/g,'5').replace(/B/g,'8').replace(/Z/g,'2');
const CONF={'0':'O','O':'0','1':'I','I':'1','5':'S','S':'5','8':'B','B':'8','2':'Z','Z':'2','6':'G','G':'6'};
function edicionValida(t,sets){
  t=t.toLowerCase();if(sets.has(t))return t;
  const ops=new Set;
  for(let i=0;i<t.length;i++){const c=CONF[t[i].toUpperCase()];if(c){const v=t.slice(0,i)+c.toLowerCase()+t.slice(i+1);if(sets.has(v))ops.add(v)}}
  return ops.size===1?[...ops][0]:'';
}
// Pie de carta: "123/281 R" + "DMU • ES" (2014-2022) o "R 0123" + "MKM • EN" (desde 2023)
function leerPie(txt,sets){
  const ls_=txt.toUpperCase().split('\n').map(l=>l.trim()).filter(Boolean);
  let num='',set='',lang='',ano=0,total=0,ficha=false;
  for(const l of ls_){
    const legal=/WIZ|COAST|©|\(C\)/.test(l),y=[...l.matchAll(/(19[89]\d|20[0-4]\d)(?!\s*\/)/g)].map(m=>+m[1]);
    if(legal&&y.length)ano=Math.max(...y);
    // Las fichas llevan una T en el lugar de la rareza
    if(/^\W?T\s*[0-9OQ]{4}\b/.test(l)||/^[0-9OQILS]{2,4}(\s*\/\s*[0-9OQILSB]{2,4})?\s+T\b/.test(l))ficha=true;
    if(!num){
      const m=l.match(/([0-9OQDILSBZ|]{1,4})\s*\/\s*[0-9OQDILSBZ|]{2,4}(?![0-9])/)||l.match(/(?:^|\s)[CURMLTSP]\s+([0-9OQDILSBZ|]{3,4})\b/)||l.match(/^[CURMLTSP]\s*([0-9OQDILSBZ|]{4})\b/)||l.match(/^(\d{3})\s+T\b/)||(!legal&&l.match(/(?:^|\s)(?!(?:19[89]|20[0-4])\d$)(\d{3,4})$/));
      if(m&&/\d/.test(m[1])){const n=parseInt(aNumero(m[1]),10);if(n>0)num=String(n);const d=l.match(/\/\s*([0-9OQDILSBZ|]{2,4})(?![0-9])/);if(num&&d)total=parseInt(aNumero(d[1]),10)||0}
    }
    if(!set){
      const m=l.match(/(?:^|[^A-Z0-9])([A-Z0-9]{3,4})\s*[^A-Z0-9\s]{0,3}\s*(EN|ES|SP|FR|DE|GE|IT|PT|JP|JA|KR|RU|CS|CT)(?![A-Z0-9])/);
      if(m){const s=edicionValida(m[1],sets);if(s){set=s;lang=LENGUAS[m[2]]}}
    }
  }
  // Sin idioma legible, solo vale un código al principio de la línea y seguido de un separador
  if(!set)for(const l of ls_){const m=l.match(/^([A-Z0-9]{3})\s*[^A-Z0-9\s]/);if(!set&&m&&/[A-Z]/.test(m[1])&&sets.has(m[1].toLowerCase()))set=m[1].toLowerCase()}
  return {num,set,lang,ano,total,ficha};
}
function limpiarNombre(t){
  const l=t.split('\n').map(x=>x.replace(/[^\p{L}\p{N}'’,\- ]+/gu,' ').replace(/\s+/g,' ').trim()).sort((a,b)=>b.length-a.length)[0]||'';
  const p=l.split(' ');
  while(p.length>1&&p[0].length===1&&!/^[aAyYXx]$/.test(p[0]))p.shift();
  while(p.length>1&&(p.at(-1).length===1||/^\d+$/.test(p.at(-1))))p.pop();
  return p.join(' ').replace(/^[-,' ]+|[-,' ]+$/g,'');
}
function parecido(a,b){
  a=plano(a).replace(/ /g,'');b=plano(b).replace(/ /g,'');if(!a||!b)return 0;if(a===b)return 1;
  const g=s=>{const m=new Map;for(let i=0;i<s.length-1;i++){const k=s.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}return m};
  const A=g(a),B=g(b);let c=0;for(const[k,n]of A)c+=Math.min(n,B.get(k)||0);
  return 2*c/Math.max(1,a.length+b.length-2);
}

/* ---------- identificar ---------- */
const normal=e=>e.set.length===3&&/^\d+$/.test(e.num)&&!['sld','slc','plst'].includes(e.set);
// ¿Se diferencian en un solo carácter cambiado, de más o de menos?
function casi(a,b){
  if(Math.abs(a.length-b.length)>1||Math.max(a.length,b.length)<2)return false;
  let i=0;while(i<a.length&&a[i]===b[i])i++;let j=0;while(j<Math.min(a.length,b.length)-i&&a.at(-1-j)===b.at(-1-j))j++;
  return Math.max(a.length,b.length)-i-j<=1;
}
// Con la carta ya conocida, el pie solo tiene que distinguir entre sus ediciones: valen también las pistas incompletas
function elegir(eds,pie,sets,bueno=normal){
  const p=eds.map(e=>({e,v:(pie.set===e.set?3:0)+(pie.num?pie.num===e.num?3:casi(pie.num,e.num)?1.5:0:0)+(pie.total&&sets.get(e.set)?.n===pie.total?2.5:0)+(pie.set&&pie.set!==e.set&&sets.get(pie.set)?.sal===e.sal?1.5:0)+(pie.ano&&+e.sal.slice(0,4)===pie.ano?2:0),o:bueno(e)?1:0})).sort((a,b)=>b.v-a.v||b.o-a.o);
  return {f:p[0].e,v:p[0].v,claro:p.length===1||p[0].v>=3&&p[0].v-p[1].v>=1.2||p[0].v>=2&&p[1].v===0};
}
// seguro: edición confirmada. revisar: la carta es esa, pero la edición puede ser otra.
async function identificar(nombre,pie,sets,m){
  m??=nombre?await nombres.mejor(nombre):null;
  const lengua=pie.lang||m?.idioma||ls.get('escaner',{}).idioma||'es';
  if(pie.set&&pie.num){
    const f=await porNumero(pie.set,pie.num);
    if(f){
      if(m&&m.s>=.6&&m.en===f.n.split(' // ')[0])return {f,idioma:lengua,seguro:true};
      if(Math.max(...f.n.split(' // ').map(n=>parecido(nombre,n)))>=.55)return {f,idioma:pie.lang||'en',seguro:true};
      if(pie.lang||!m||m.s<.8){
        const l=pie.lang||'es';
        if(l!=='en'){const loc=await nombreEn(f.set,f.num,l).catch(()=>'');if(loc&&parecido(nombre,loc)>=.5)return {f,idioma:l,seguro:true}}
        if(nombre.length<4)return {f,idioma:pie.lang||'es',seguro:false};
      }
    }
  }
  if(nombre.length<3)return null;
  let oid='',idioma=lengua,sim=0;
  if(m&&m.s>=.72){const c=await sf('/cards/named?exact='+encodeURIComponent(m.en));if(c){sim=m.dudoso||m.s<.99&&plano(nombre).length<6?Math.min(m.s,.84):m.s;oid=c.oracle_id||c.card_faces?.[0]?.oracle_id}}
  if(!oid&&(!m||m.s<.72)){
    // Carta que no está en la lista local (muy nueva) o título leído a medias
    const c=await sf('/cards/named?fuzzy='+encodeURIComponent(nombre));
    if(c&&!/token|emblem/.test(c.layout)){
      const o=c.oracle_id||c.card_faces?.[0]?.oracle_id,s=Math.max(...[c.name,...c.name.split(' // ')].map(n=>parecido(nombre,n)));
      if(s>=.7){sim=s;oid=o;idioma=pie.lang||'en'}
      else{
        const r=await sf(buscarUrl(`oracleid:${o} lang:any`,'&unique=prints&include_multilingual=true'));
        const x=(r?.data||[]).map(x=>({x,s:parecido(nombre,x.printed_name||x.card_faces?.[0]?.printed_name||'')})).sort((a,b)=>b.s-a.s)[0];
        if(x?.s>=.7){sim=x.s;oid=o;idioma=pie.lang||x.x.lang}
      }
    }
  }
  if(!oid)return null;
  const eds=(await ediciones(oid)).filter(e=>e.lang==='en');if(!eds.length)return null;
  let {f,claro}=elegir(eds,pie,sets);
  if(!claro&&idioma!=='en'){
    // Si la carta no está en inglés, solo cuentan las ediciones que salieron en su idioma
    const r=await sf(buscarUrl(`oracleid:${oid} lang:${idioma} game:paper`,'&unique=prints&include_multilingual=true'));
    const en=new Set((r?.data||[]).map(x=>x.set+'/'+x.collector_number)),q=eds.filter(e=>en.has(e.set+'/'+e.num));
    if(q.length)({f,claro}=elegir(q,pie,sets));
  }
  return {f,idioma,seguro:claro&&sim>=(pie.duda?.98:.85)};
}

// Fichas: en Scryfall están en ediciones propias, con una "t" delante del código que llevan impreso
async function identificarFicha({nombre,k,pie,tipo},sets){
  const set=pie.set?(sets.has('t'+pie.set)?'t'+pie.set:pie.set):'',idioma=pie.lang||(k?.idioma==='en'?'en':ls.get('escaner',{}).idioma||'es');
  // Si el total impreso no cuadra, puede ser de la edición hermana (las de Dominaria unida ponen DMC)
  const total=sets.get(set)?.n;
  if(set&&pie.num&&!(pie.total&&total&&pie.total!==total)){
    const f=await porNumero(set,pie.num);
    if(f){
      let ok=false;
      for(const n of f.n.split(' // '))if(k?.en===n||(await fichas.de(n)).some(x=>parecido(nombre,x)>=.6||parecido(tipo.sub,x)>=.6))ok=true;
      if(ok)return {f,idioma,seguro:true};
      if(!k||k.s<.72)return {f,idioma,seguro:pie.ficha&&tipo.ficha&&!!pie.lang};
    }
  }
  if(!(k?.s>=.72)){const t=tipo.sub.length>=3?await fichas.mejor(tipo.sub):null;if(!(t?.s>=.72))return null;k=t}
  const eds=[];
  for(let i=1;i<4;i++){const r=await sf(buscarUrl(`(t:token or t:emblem) !"${k.en}" game:paper`,`&unique=prints&order=released&page=${i}`));if(!r)break;eds.push(...await guardarFichas(r.data));if(!r.has_more)break}
  if(!eds.length)return null;
  // Mejor la ficha suelta que las de dos caras o las promocionales
  const {f,claro,v}=elegir(eds,{...pie,set},sets,e=>e.n===k.en&&/^t\w{3}$/.test(e.set));
  return {f,idioma,seguro:claro&&v>=2&&k.s>=.85};
}

/* ---------- lector de texto ---------- */
const ocr=(()=>{
  let w=null,cola=Promise.resolve();
  function listo(){
    return w??=(async()=>{
      await cargarScript('vendor/ocr/tesseract.min.js');
      const base=new URL('vendor/ocr/',document.baseURI).href;
      return Tesseract.createWorker(['eng','spa'],1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
    })().catch(e=>{w=null;throw e});
  }
  // Recorta una franja de la carta, la amplía y la deja en negro sobre blanco
  function franja(c,x,y,an,al,alto,claro){
    const sw=c.width*an,sh=c.height*al,e=alto/sh,o=document.createElement('canvas');o.width=Math.round(sw*e)+40;o.height=alto+40;
    const k=o.getContext('2d',{willReadFrequently:true});k.imageSmoothingQuality='high';
    k.drawImage(c,c.width*x,c.height*y,sw,sh,20,20,sw*e,alto);
    const d=k.getImageData(20,20,o.width-40,alto),p=d.data,h=new Uint32Array(256);
    for(let i=0;i<p.length;i+=4){const g=(p[i]*77+p[i+1]*150+p[i+2]*29)>>8;p[i]=g;h[g]++}
    const n=p.length/4,q=f=>{let s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=n*f)return i}return 255};
    const lo=q(.02),hi=Math.max(q(.98),lo+20),inv=q(.5)<(lo+hi)/2;
    for(let i=0;i<p.length;i+=4){let g=Math.max(0,Math.min(255,(p[i]-lo)*255/(hi-lo)));if(claro)g=g>185?0:255;else if(inv)g=255-g;p[i]=p[i+1]=p[i+2]=g}
    k.fillStyle='#fff';k.fillRect(0,0,o.width,o.height);k.putImageData(d,20,20);
    return o;
  }
  async function texto(c,psm){
    const t=await listo();await t.setParameters({tessedit_pageseg_mode:String(psm)});
    return (await t.recognize(c,{},{text:true,blocks:true})).data;
  }
  // Se queda con las palabras leídas con seguridad: lo demás suele ser el marco o los símbolos de maná
  function titulo(d){
    const ps=(d.blocks||[]).flatMap(b=>b.paragraphs).flatMap(p=>p.lines).map(l=>l.words.filter(w=>w.confidence>=45)).filter(w=>w.length);
    const val=w=>w.reduce((a,x)=>a+x.confidence*x.text.replace(/[^\p{L}]/gu,'').length,0),m=ps.sort((a,b)=>val(b)-val(a))[0]||[];
    const t=limpiarNombre(m.map(w=>w.text).join(' ')),n=t.replace(/[^\p{L}]/gu,'').length;
    return {t,x0:m[0]?.bbox?.x0||0,v:n?val(m):0,c:n?val(m)/m.reduce((a,x)=>a+x.text.replace(/[^\p{L}]/gu,'').length,0):0,n};
  }
  const leerTitulo=async(carta,y,al,psm,claro,x=.055,an=.73)=>{
    const tira=franja(carta,x,y,an,al,Math.round(1120*al),claro),n=titulo(await texto(tira,psm)),l=n.t.length>=3,m=l?await nombres.mejor(n.t):null,k=l?await fichas.mejor(n.t):null;
    return {...n,m,k,centrado:x+an*Math.max(0,n.x0-20)/(tira.width-40)>.2,p:Math.max(m?.s||0,k?.s||0)||n.c/200};
  };
  // En las fichas la línea de tipo puede estar a distintas alturas: "Criatura ficha — Trasgo", "Token Artifact — Clue"
  async function leerTipo(carta){
    const ls_=(await texto(franja(carta,.05,.53,.82,.36,480),6)).text.split('\n');
    for(const l of ls_)if(/\b(ficha|token|emblema?)\b/i.test(l))return {ficha:true,sub:limpiarNombre((l.split(/\s[—–-]+\s?|[—–]/)[1]||''))};
    return {ficha:false,sub:''};
  }
  // Prueba las posiciones posibles de la carta hasta que el título coincide con una carta que existe
  // Lee el pie de la carta. En un montón asoman los pies de las cartas de debajo: solo vale el que corresponde al título leído.
  async function leerPies(vistas,m,sets,titulo){
    let resto=null,n=0;const datos=p=>(p.set?2:0)+(p.num?1:0)+(p.total?1:0)+(p.ano?1:0);
    for(const [x,y,an,al,alto] of [[.03,.920,.48,.065,130],[.02,.890,.52,.105,200]])for(const c of vistas){
      if(n++>=10)return resto||leerPie('',sets);
      const p=leerPie((await texto(franja(c,x,y,an,al,alto),6)).text,sets);
      if(p.set&&p.num){
        if(!m||m.s<.86||p.ficha)return p;
        const f=await porNumero(p.set,p.num).catch(()=>null);
        const en=f?.n.split(' // ')[0];if(en===m.en)return p;
        // Título leído a medias que casualmente es el nombre de otra carta
        if(f&&(await nombres.de(en)).some(n=>parecido(titulo,n)>=.5))return p;
        // El número puede tener una cifra mal leída, pero de otra carta no sirve ni la edición
        if(f){if(!resto||!datos(resto))resto={...p,num:'',total:0,lang:p.lang,set:p.set,duda:true};continue}
        p.num='';
      }
      if(!resto||resto.duda||datos(p)>datos(resto))if(datos(p)||!resto)resto=p;
    }
    return resto;
  }
  function leer(foto,zona){
    const p=cola.then(async()=>{
      const qs=vision.buscar(foto),pos=[];
      for(const q of qs.slice(0,2))pos.push(q,vision.ampliar(q,.045,.04,.045,.085));
      pos.push(...qs.slice(2));if(zona)pos.push(zona);
      let mejor=null;const vistas=[],tipos=new Map;
      // Muchas fichas se llaman como parte del nombre de una carta ("Ángel"): hace falta otra señal de que lo es
      const esFicha=async c=>{
        if(!tipos.has(c)){const t=await leerTipo(c),p=leerPie((await texto(franja(c,.03,.920,.48,.065,130),6)).text,await listaEdiciones());tipos.set(c,{...t,pie:p,si:t.ficha||p.ficha})}
        return tipos.get(c).si;
      };
      const prueba=async(carta,q,...a)=>{const r=await leerTitulo(carta,...a);if(!mejor||r.p>mejor.p)mejor={...r,carta,q};if(r.m?.s>=.86&&r.m.s>(r.k?.s||0))return true;return Math.max(r.k?.s||0,r.m?.s||0)>=.86&&(await esFicha(carta)||r.centrado||r.m?.s>=.86)};
      let ok=false;
      for(const q of pos){const c=vision.enderezar(foto,q);vistas.push([c,q]);if(ok=await prueba(c,q,.038,.068,7))break}
      if(!ok)busca:for(const a of [[.046,.052,7],[.036,.060,7,true],[.005,.135,6]])for(const [c,q] of vistas.slice(0,3))if(ok=await prueba(c,q,...a))break busca;
      // El título de las fichas va centrado y ocupa todo el ancho
      if(!ok)for(const [c,q] of vistas.slice(0,4)){
        if(await esFicha(c)){for(const a of [[.036,.070,7,false,.06,.88],[.036,.070,7,true,.06,.88],[.020,.105,6,false,.05,.90]])if(await prueba(c,q,...a))break;ok=true;mejor.carta=c;mejor.q=q;break}
      }
      // Quizá la carta está del revés
      if(!ok&&(!mejor||mejor.p<.72))for(const [c,q] of vistas.slice(0,2))if(await prueba(vision.girar180(c),q,.038,.068,7))break;
      const {carta,q,t,m}=mejor;
      const tf=tipos.get(carta);
      if((tf?.si||mejor.centrado&&mejor.k?.s>=.86)&&!(m?.s>=.86&&m.s>(mejor.k?.s||0)&&!tf?.pie.ficha)){
        const sets=await listaEdiciones();let pie=tf?.pie||leerPie('',sets);
        for(const z of pos){if(pie.set&&pie.num)break;const p=leerPie((await texto(franja(vistas.find(v=>v[1]===z)?.[0]||vision.enderezar(foto,z),.03,.915,.48,.072,140),6)).text,sets);if(p.set&&p.num||!pie.set&&!pie.num)pie={...p,ficha:p.ficha||pie.ficha}}
        // En las fichas antiguas el número y el año van en la línea del artista
        if(!pie.set&&!pie.num){const p=leerPie((await texto(franja(carta,.04,.925,.70,.055,130),6)).text,sets);if(p.num||p.ano)pie={...p,ficha:pie.ficha}}
        return {ficha:true,pie,tipo:tf||{ficha:false,sub:''},nombre:t,m,k:mejor.k,carta,q,vista:qs.length>0};
      }
      // El título y el pie no siempre se leen bien con el mismo recorte
      const otras=pos.filter(z=>z!==q).slice(0,4).map(z=>()=>vistas.find(v=>v[1]===z)?.[0]||vision.enderezar(foto,z)),sets=await listaEdiciones();
      let pie=await leerPies([carta],m,sets,t);
      // En las cartas antiguas el número y el año van centrados
      if(!pie.set&&!pie.num&&!pie.ano)pie=leerPie((await texto(franja(carta,.06,.905,.88,.07,150),6)).text,sets);
      if(!(pie.set&&pie.num)&&!pie.ano&&!(pie.num&&pie.total)){const mas=await leerPies(otras.map(f=>f()),m,sets,t);if(mas.set&&mas.num||!pie.set&&!pie.num)pie=mas}
      return {ficha:pie.ficha,tipo:tf||{ficha:false,sub:''},pie,nombre:t,m,k:mejor.k,carta,q,vista:qs.length>0};
    });
    cola=p.catch(()=>{});return p;
  }
  return {listo,leer};
})();

async function reconocer(l,sets){
  if(l.ficha)return identificarFicha(l,sets);
  const r=await identificar(l.nombre,l.pie,sets,l.m);
  // Fichas antiguas, sin la palabra "ficha" ni la T: si no es ninguna carta, se prueba como ficha
  if(!r&&l.k?.s>=.86){const f=await identificarFicha({...l,tipo:{ficha:false,sub:''}},sets);return f&&{...f,seguro:false}}
  return r;
}

/* ---------- cámara ---------- */
const escaner=(()=>{
  const DEF={cx:.5,cy:.5,h:.86,rot:0};
  const op=()=>({auto:true,foil:false,sonido:true,idioma:'',estado:'NM',sitio:'',camara:'',...ls.get('escaner',{})});
  const guarda=o=>ls.set('escaner',{...op(),...o});
  let flujo=null,vid=null,reloj=0,previo=null,quieto=0,movido=0,armado=true,vigilia=null,audio=null,turno=0;
  const guia=()=>({...DEF,...ls.get('guia',{})});
  let ultima=null,cambio=false,tMov=0,tArm=0,tCap=0;const temblor=[]; // imagen de la última carta capturada, y si algo se ha movido desde entonces
  let zona=null; // dónde estaba la última carta, en fracciones del vídeo
  const leidas=[];
  const lienzo=document.createElement('canvas');
  const estado=(t,c='')=>{if($('escE'))$('escE').textContent=t;const g=$('guia');if(g)g.className='guia '+c+(g.classList.contains('tenue')?' tenue':'')};

  function medidas(){ // rectángulo de la guía en píxeles del vídeo
    const g=guia(),W=vid.videoWidth,H=vid.videoHeight,tum=g.rot%180!==0;
    let h=g.h*H,w=h*(tum?88/63:63/88);
    if(w>W*.98){w=W*.98;h=w/(tum?88/63:63/88)}
    const x=Math.max(0,Math.min(W-w,g.cx*W-w/2)),y=Math.max(0,Math.min(H-h,g.cy*H-h/2));
    return {x,y,w,h,W,H,rot:g.rot};
  }
  function colocar(){
    if(!vid?.videoWidth||!$('guia'))return;
    const m=medidas(),s=$('guia').style;
    s.left=m.x/m.W*100+'%';s.top=m.y/m.H*100+'%';s.width=m.w/m.W*100+'%';s.height=m.h/m.H*100+'%';$('guia').dataset.r=m.rot;
    const ar=m.W/m.H,e=$('escena').style;e.aspectRatio=String(ar);e.width=`min(100%, calc(58dvh * ${ar}))`;
  }
  // Fotograma completo, girado para que la carta quede de pie
  function fotograma(){
    const W=vid.videoWidth,H=vid.videoHeight,e=Math.min(1,3000/Math.max(W,H)),rot=guia().rot,t=rot%180!==0,c=document.createElement('canvas'),w=Math.round(W*e),h=Math.round(H*e);
    c.width=t?h:w;c.height=t?w:h;
    const k=c.getContext('2d',{willReadFrequently:true});k.translate(c.width/2,c.height/2);k.rotate(-rot*Math.PI/180);k.drawImage(vid,-w/2,-h/2,w,h);
    return c;
  }
  // Pasa un punto del fotograma girado al vídeo, o al revés
  const alVideo=([x,y],rot=guia().rot)=>({0:[x,y],90:[1-y,x],180:[1-x,1-y],270:[y,1-x]})[rot];
  const alFoto=p=>alVideo(p,(360-guia().rot)%360);
  function zonaGuia(){const m=medidas(),a=m.x/m.W,b=m.y/m.H,c=(m.x+m.w)/m.W,d=(m.y+m.h)/m.H,ps=[[a,b],[c,b],[c,d],[a,d]].map(alFoto),xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]),[i,j,k,l]=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];return [[i,j],[k,j],[k,l],[i,l]]}
  function contorno(q){const e=$('hallada');if(!e)return;e.innerHTML=q?`<polygon points="${q.map(p=>alVideo(p).map(v=>(v*100).toFixed(2)).join()).join(' ')}"/>`:'';$('guia').classList.toggle('tenue',!!q)}
  function muestra(){
    const m=zona||medidas(),k=lienzo.getContext('2d',{willReadFrequently:true});
    // Se reduce en dos pasos para promediar los detalles finos: si no, un temblor mínimo del móvil parece movimiento
    if(lienzo.width!==210){lienzo.width=lienzo.height=210}
    k.imageSmoothingEnabled=true;k.imageSmoothingQuality='high';k.drawImage(vid,m.x,m.y,m.w,m.h,0,0,210,210);k.drawImage(lienzo,0,0,210,210,0,0,42,42);const p=k.getImageData(0,0,42,42).data,o=new Float32Array(1764);
    let s=0;for(let i=0;i<1764;i++){o[i]=(p[i*4]*77+p[i*4+1]*150+p[i*4+2]*29)/256;s+=o[i]}
    s/=1764;let v=0;for(let i=0;i<1764;i++){o[i]-=s;v+=o[i]*o[i]}
    return {o,desv:Math.sqrt(v/1764)};
  }
  // Cada carta nueva produce movimiento. Cuando la imagen se queda quieta después de moverse, se captura.
  function vigilar(){
    if(!flujo||vid.readyState<2||document.hidden)return;
    const m=muestra();
    const dif=(a,b)=>{let d=0;for(let i=0;i<1764;i++)d+=Math.abs(a.o[i]-b.o[i]);return d/1764};
    const t=Date.now(),armar=()=>{if(armado)return;armado=true;tArm=t;if(op().auto)estado('Carta nueva…')};
    if(previo){
      const d=dif(m,previo);
      // El temblor habitual de este móvil en este soporte marca a partir de cuánto cuenta como movimiento
      temblor.push(d);if(temblor.length>21)temblor.shift();
      const tope=Math.min(14,Math.max(7,2.5*[...temblor].sort((a,b)=>a-b)[temblor.length>>1]));
      if(d>tope){quieto=0;tMov=t;cambio=true;contorno(null);if(++movido>=2)armar()}
      else{
        movido=0;quieto=d<3?quieto+1:0;
        // Si la carta ha caído tan rápido que casi no se vio el movimiento, se nota porque la imagen ya no es la misma
        if(!armado&&cambio&&ultima&&t-tMov>350&&dif(m,ultima)>tope)armar();
      }
      // Lo normal es esperar a que esté quieta, pero un temblor suave o la cámara enfocando no deben bloquear la captura
      if(op().auto&&armado&&(quieto>=4||t-tMov>700||(t-Math.max(tArm,tCap)>3500&&d<14))){
        armado=false;
        // Misma imagen en el mismo sitio: solo ha pasado la mano por delante
        if(ultima&&dif(m,ultima)<2.2){cambio=false;estado('Sigue la misma carta. Si es otra copia, pulsa Capturar.','ok')}
        else{tCap=t;capturar()}
      }
    }
    if(!armado&&!ultima&&!cambio)ultima=m;
    previo=m;
  }
  function pitido(...fs){
    if(!op().sonido||!audio)return;
    fs.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.11;o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.1);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.11)});
  }
  function capturar(l,intento=0){if(vid?.videoWidth){if(!intento){ultima=null;cambio=false}estado(intento?'Lo intento otra vez…':'Leyendo la carta…','lee');procesar(fotograma(),{guia:zonaGuia(),camara:true,l,intento})}}
  const miniatura=c=>{const m=document.createElement('canvas');m.width=126;m.height=176;const k=m.getContext('2d'),e=Math.min(126/c.width,176/c.height);k.drawImage(c,(126-c.width*e)/2,(176-c.height*e)/2,c.width*e,c.height*e);return m.toDataURL('image/jpeg',.7)};
  async function procesar(foto,{guia:zg=null,camara=false,l=null,intento=0}={}){
    const o=op(),t=++turno;
    if(!l){l={id:uid(),foto:miniatura(foto)};leidas.unshift(l);if(leidas.length>200)leidas.pop()}
    Object.assign(l,{e:'leyendo',texto:'Leyendo…'});pintarLeidas();
    const sigue=()=>t===turno&&leidas.includes(l);
    try{
      const [lectura,sets]=await Promise.all([ocr.leer(foto,zg),listaEdiciones()]),{nombre,m,carta,q,vista}=lectura;
      const r=await reconocer(lectura,sets);
      if(!leidas.includes(l))return;
      l.leido=nombre;
      if(!r){
        // Con la carta todavía delante, otra captura suele bastar: la cámara ya ha enfocado
        if(camara&&flujo&&sigue()&&!armado&&intento<2){await espera(500);if(flujo&&sigue()&&!armado)return capturar(l,intento+1)}
        if(camara&&!vista&&!m&&op().auto){leidas.splice(leidas.indexOf(l),1);if(t===turno)estado('No veo ninguna carta. Ponla entera delante de la cámara.');return pintarLeidas()}
        Object.assign(l,{e:'mal',foto:miniatura(carta),texto:nombre?`He leído "${nombre}"`:'No se lee el nombre',captura:foto.toDataURL('image/jpeg',.85)});
        // Solo se conservan las últimas fotos falladas, porque ocupan mucho
        leidas.filter(x=>x.captura).slice(8).forEach(x=>delete x.captura);
        if(t===turno)estado('No la reconozco','mal');pitido(220,180);
      }else{
        await anotar(l,r.f,{acabado:o.foil?'foil':'nonfoil',idioma:o.idioma||r.idioma,estado:o.estado,sitio:o.sitio,revisar:!r.seguro});
        if(camara&&t===turno&&flujo&&!armado&&!cambio){
          contorno(q);
          // En el soporte la siguiente carta caerá en el mismo sitio: ahí es donde hay que vigilar
          const ps=q.map(p=>alVideo(p)),xs=ps.map(p=>p[0]*vid.videoWidth),ys=ps.map(p=>p[1]*vid.videoHeight),x=Math.max(0,Math.min(...xs)),y=Math.max(0,Math.min(...ys));
          zona={x,y,w:Math.min(vid.videoWidth,Math.max(...xs))-x,h:Math.min(vid.videoHeight,Math.max(...ys))-y};previo=ultima=null;
        }
        const n=tengo()[r.f.oid],pr=precio(r.f,l.acabado);
        if(t===turno)estado(`${r.f.n}${pr!=null?' · '+dinero(pr):''}${n>1?` · tienes ${n}`:''}`,'ok');
        r.seguro?pitido(880):pitido(660,660);navigator.vibrate?.(40);
      }
    }catch(e){
      console.error(e);
      Object.assign(l,{e:'mal',texto:e?.red?'Sin conexión con Scryfall':'No se pudo leer'});
      if(t===turno)estado(e?.red?'Sin conexión con Scryfall':'El lector de texto no se ha podido cargar','mal');pitido(220,180);
    }
    pintarLeidas();
  }
  async function anotar(l,f,ops){
    const en=entrada(f,ops);
    l.clave=await meter(en);
    Object.assign(l,{e:'ok',sid:f.id,acabado:en.acabado,ops:{...ops,acabado:en.acabado},revisar:!!ops.revisar});
  }
  async function deshacer(l){if(l.clave)await sacar(l.clave);l.clave=null}
  function pintarLeidas(){
    const z=$('leidas');if(!z)return;
    const ok=leidas.filter(l=>l.e==='ok'),v=ok.reduce((a,l)=>a+(precio(S.fichas[l.sid],l.acabado)||0),0);
    $('escR').textContent=leidas.length?`${plural(ok.length,'carta añadida','cartas añadidas')} · ${dinero(v)}`:'Todavía no has escaneado ninguna carta en esta tanda.';
    z.innerHTML=leidas.slice(0,60).map(l=>{const f=S.fichas[l.sid];
      return `<div class="leida"><div class="img"><img src="${l.e==='ok'&&f?.mini?esc(f.mini):l.foto}" alt=""></div><div><b>${esc(l.e==='ok'?f.n:l.e==='mal'?'Sin reconocer':'Leyendo…')}</b><div class="nota num">${l.e==='ok'?`${esc(f.set.toUpperCase())} ${esc(f.num)} · ${dinero(precio(f,l.acabado))}${l.acabado!=='nonfoil'?' · <span class="foil">Foil</span>':''}${l.revisar?' · <span class="falta">comprueba la edición</span>':''}`:esc(l.texto)}</div></div>
      <div class="fila">${l.e==='leyendo'?'':`${l.e==='ok'?`<button type="button" data-l="${l.id}" data-la="edicion">Edición</button>`:`${l.captura?`<button type="button" data-l="${l.id}" data-la="foto">Guardar foto</button>`:''}<button type="button" data-l="${l.id}" data-la="buscar">Buscar</button>`}<button type="button" class="x" data-l="${l.id}" data-la="quitar" aria-label="Quitar">×</button>`}</div></div>`}).join('');
  }
  async function accion(id,a){
    const l=leidas.find(x=>x.id===id);if(!l)return;
    if(a==='quitar'){await deshacer(l);leidas.splice(leidas.indexOf(l),1);pintarLeidas();return}
    if(a==='foto'){const e=document.createElement('a');e.href=l.captura;e.download=`carta-sin-reconocer-${l.id}.jpg`;e.click();return}
    const o=op(),ops=l.ops||{acabado:o.foil?'foil':'nonfoil',idioma:o.idioma||'es',estado:o.estado,sitio:o.sitio};
    const elegida=async f=>{cerrarHoja();await deshacer(l);await anotar(l,f,{...ops,revisar:false});pintarLeidas()};
    if(a==='edicion')elegirEdicion(S.fichas[l.sid].oid,elegida);else elegirCarta(elegida,l.leido||'');
  }

  async function encender(){
    parar();const o=op();estado('Abriendo la cámara…');
    try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}
    const base={width:{ideal:3840},height:{ideal:2160}};
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('sin cámara');
      try{flujo=await navigator.mediaDevices.getUserMedia({video:{...base,...(o.camara?{deviceId:{exact:o.camara}}:{facingMode:{ideal:'environment'}})}})}
      catch(e){if(!o.camara||e.name==='NotAllowedError')throw e;guarda({camara:''});flujo=await navigator.mediaDevices.getUserMedia({video:{...base,facingMode:{ideal:'environment'}}})}
      vid=$('escV');if(!vid)return parar();
      vid.srcObject=flujo;await vid.play();
      if(!flujo)return;
      vid.onresize=colocar;$('escI').hidden=true;$('guia').hidden=false;colocar();
      const pista=flujo.getVideoTracks()[0],cap=pista.getCapabilities?.()||{};
      if(cap.focusMode?.includes('continuous'))pista.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
      $('escLuz').hidden=!cap.torch;
      const cs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'),act=pista.getSettings().deviceId;
      if($('escCam')){$('escCam').innerHTML=cs.map((d,i)=>`<option value="${esc(d.deviceId)}"${d.deviceId===act?' selected':''}>${esc(d.label||'Cámara '+(i+1))}</option>`).join('');$('escCamL').hidden=cs.length<2}
      estado('Preparando el lector…');
      listaEdiciones().catch(()=>{});
      await ocr.listo();
      if(!flujo)return;
      nombres.listo();fichas.listo();zona=null;contorno(null);
      previo=null;quieto=0;armado=true;ultima=null;cambio=false;tMov=tArm=Date.now();clearInterval(reloj);reloj=setInterval(vigilar,120);
      estado(o.auto?'Pon una carta delante de la cámara':'Coloca una carta y pulsa Capturar');
      for(const b of document.querySelectorAll('[data-cam]'))b.hidden=false;
      try{vigilia=await navigator.wakeLock?.request('screen')}catch{}
    }catch(e){
      console.error(e);const aun=!!flujo;parar();
      estado(aun?'El lector de texto no se ha podido cargar. Comprueba la conexión.':e.name==='NotAllowedError'?'La cámara está bloqueada. Da permiso en los ajustes del navegador.':'No encuentro ninguna cámara. Puedes usar una foto.','mal');
      if($('escI'))$('escI').hidden=false;
    }
  }
  function parar(){clearInterval(reloj);flujo?.getTracks().forEach(t=>t.stop());flujo=null;vigilia?.release?.().catch(()=>{});vigilia=null}
  async function deFoto(f){
    try{const b=await createImageBitmap(f),e=Math.min(1,3000/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*e);c.height=Math.round(b.height*e);
      c.getContext('2d',{willReadFrequently:true}).drawImage(b,0,0,c.width,c.height);estado('Leyendo la carta…');await procesar(c)}
    catch{aviso('No se pudo abrir la foto.')}
  }
  function vista(){
    const o=op(),g=guia(),sel=(ob,v)=>Object.entries(ob).map(([k,t])=>`<option value="${k}"${k===v?' selected':''}>${t}</option>`).join('');
    $('vista').innerHTML=`<h1>Escanear</h1><div class="dosc"><div class="bloque">
      <div class="escena" id="escena"><video id="escV" playsinline muted></video><div class="guia" id="guia" hidden></div><svg id="hallada" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
        <div class="arr" id="escI"><div style="display:grid;gap:12px;justify-items:center"><button class="pri" type="button" data-e="encender">Encender la cámara</button><label class="bot" style="color:var(--tinta)">Usar una foto<input type="file" id="escF" accept="image/*" hidden></label></div></div></div>
      <p class="estado num" id="escE" role="status"></p>
      <div class="fila"><button type="button" class="pri crece" data-cam data-e="capturar" hidden>Capturar</button><button type="button" id="escLuz" data-e="luz" aria-pressed="false" hidden>Luz</button><button type="button" data-cam data-e="parar" hidden>Apagar</button></div>
      <div class="dos"><label class="chk"><input type="checkbox" data-eo="auto"${o.auto?' checked':''}>Capturar sola al cambiar de carta</label><label class="chk"><input type="checkbox" data-eo="foil"${o.foil?' checked':''}>Son foil</label><label class="chk"><input type="checkbox" data-eo="sonido"${o.sonido?' checked':''}>Sonido</label></div>
      <details><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:500">Ajustes de la cámara</summary><div style="display:grid;gap:12px">
        <p class="nota">No hace falta que la carta encaje en el marco: la app la busca sola. Si aun así le cuesta, arrastra el marco hasta donde queda la carta en tu soporte.</p>
        <label>Tamaño del marco<input type="range" id="gH" min=".3" max="1" step=".005" value="${g.h}"></label>
        <div class="fila"><button type="button" data-e="girar">Girar 90°</button><button type="button" data-e="centrar">Restablecer</button></div>
        <label id="escCamL" hidden>Cámara<select id="escCam"></select></label></div></details></div>
      <div style="display:grid;gap:18px;min-width:0"><div class="bloque"><h2>Se guardarán como</h2>
        <div class="dos"><label>Idioma<select data-eo="idioma"><option value="">Detectar</option>${sel(IDIO,o.idioma)}</select></label><label>Estado<select data-eo="estado">${sel(ESTA,o.estado)}</select></label></div>
        <label>Caja o carpeta<input data-eo="sitio" list="sitios" value="${esc(o.sitio)}" placeholder="Opcional" autocomplete="off"></label>${listaSitios()}</div>
        <div class="bloque"><h2>Esta tanda</h2><p class="nota num" id="escR"></p><div id="leidas"></div></div></div></div>`;
    pintarLeidas();
    const ar=$('escena');let ini=null;
    ar.addEventListener('pointerdown',e=>{if(!flujo||e.target.closest('button,label'))return;const g=guia();ini={x:e.clientX,y:e.clientY,g};ar.setPointerCapture(e.pointerId)});
    ar.addEventListener('pointermove',e=>{if(!ini)return;const r=ar.getBoundingClientRect(),m=medidas(),lim=(v,t)=>Math.max(t/2,Math.min(1-t/2,v));zona=null;previo=null;ls.set('guia',{...ini.g,cx:lim(ini.g.cx+(e.clientX-ini.x)/r.width,m.w/m.W),cy:lim(ini.g.cy+(e.clientY-ini.y)/r.height,m.h/m.H)});colocar()});
    ar.addEventListener('pointerup',()=>ini=null);ar.addEventListener('pointercancel',()=>ini=null);
    $('gH').addEventListener('input',e=>{zona=null;previo=null;ls.set('guia',{...guia(),h:+e.target.value});colocar()});
    $('escCam').addEventListener('change',e=>{guarda({camara:e.target.value});encender()});
    $('escF').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)deFoto(f)});
    for(const i of $('vista').querySelectorAll('[data-eo]'))i.addEventListener('change',()=>{guarda({[i.dataset.eo]:i.type==='checkbox'?i.checked:i.value.trim()});if(i.dataset.eo==='auto')armado=true});
  }
  document.addEventListener('click',e=>{
    const l=e.target.closest('[data-la]');if(l)return accion(l.dataset.l,l.dataset.la);
    const b=e.target.closest('[data-e]');if(!b)return;
    const a=b.dataset.e;
    if(a==='encender')encender();
    else if(a==='capturar'){armado=false;contorno(null);capturar()}
    else if(a==='parar'){parar();vista()}
    else if(a==='girar'){zona=null;previo=null;ls.set('guia',{...guia(),rot:(guia().rot+90)%360});colocar()}
    else if(a==='centrar'){zona=null;previo=null;ls.del('guia');$('gH').value=DEF.h;colocar()}
    else if(a==='luz'){const on=b.getAttribute('aria-pressed')!=='true';flujo?.getVideoTracks()[0].applyConstraints({advanced:[{torch:on}]}).then(()=>b.setAttribute('aria-pressed',on)).catch(()=>aviso('Esta cámara no permite encender la luz.'))}
  });
  document.addEventListener('visibilitychange',async()=>{if(!document.hidden&&flujo){try{vigilia=await navigator.wakeLock?.request('screen')}catch{}if(flujo.getVideoTracks()[0].readyState==='ended')encender()}});
  return {vista,parar};
})();
