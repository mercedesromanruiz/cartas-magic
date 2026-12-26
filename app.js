'use strict';
/* Pantallas */
const F={q:'',col:[],tipo:'',set:'',orden:'reciente',sitio:'',rev:false,max:120};
let mazoAbierto='',vistaActual='';
const COLN={W:'Blanco',U:'Azul',B:'Negro',R:'Rojo',G:'Verde',C:'Incoloro'};
const TIPOS=[['Creature','Criaturas'],['Planeswalker','Planeswalkers'],['Instant','Instantáneos'],['Sorcery','Conjuros'],['Artifact','Artefactos'],['Enchantment','Encantamientos'],['Battle','Batallas'],['Land','Tierras']];
// Una tierra criatura cuenta como tierra; una criatura artefacto, como criatura
const tipoDe=f=>{const t=(f?.tipo||'').split('//')[0];return t.includes('Land')?'Land':(TIPOS.find(([k])=>t.includes(k))||['otros'])[0]};
const pips=m=>`<span class="pips">${[...String(m||'').matchAll(/\{([^}]+)\}/g)].map(([,s])=>`<span class="pip ${/^[WUBRG]/.test(s)?s[0]:(s.match(/[WUBRG]/)||[''])[0]}">${esc(s.replace('/',''))}</span>`).join('')}</span>`;
const imagen=(f,g)=>`<div class="img">${f&&(g?f.img:f.mini||f.img)?`<img src="${esc(g?f.img:f.img||f.mini)}" alt="${esc(f.n)}" loading="lazy">`:esc(f?.n||'Cargando…')}</div>`;
const opc=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(t)}</option>`).join('');
const sitios=()=>[...new Set(Object.values(S.coleccion).map(e=>e.sitio).filter(Boolean))].sort();
const listaSitios=()=>`<datalist id="sitios">${sitios().map(s=>`<option value="${esc(s)}">`).join('')}</datalist>`;

function aviso(t){const a=$('aviso');a.textContent=t;try{a.hidePopover()}catch{}try{a.showPopover()}catch{}clearTimeout(aviso.t);aviso.t=setTimeout(()=>{try{a.hidePopover()}catch{}},3200)}
let alCerrar=null;
function abrirHoja(t,html,cerrar){const c=alCerrar;alCerrar=null;c?.();$('hojaT').textContent=t;$('hojaB').innerHTML=html;alCerrar=cerrar||null;if(!$('hoja').open)$('hoja').showModal();$('hoja').scrollTop=0}
function cerrarHoja(){$('hoja').close()}
$('hoja').addEventListener('close',()=>{const c=alCerrar;alCerrar=null;c?.();$('hojaB').innerHTML='';pintar()});
$('hoja').addEventListener('click',e=>{if(e.target===$('hoja'))cerrarHoja()});
function confirmar(t,txt,boton,fn){abrirHoja(t,`<p>${esc(txt)}</p><div class="fila"><button type="button" data-a="cerrar">Cancelar</button><button type="button" class="peligro" id="siB">${esc(boton)}</button></div>`);$('siB').onclick=async()=>{await fn();cerrarHoja()}}

/* ---------- biblioteca ---------- */
function filtradas(){
  const q=plano(F.q);let xs=lista();
  xs=xs.filter(({f,sitio,idioma,revisar})=>{
    if(F.rev&&!revisar)return false;if(F.sitio&&sitio!==F.sitio)return false;
    if(!f)return !q&&!F.col.length&&!F.tipo&&!F.set;
    if(q&&!plano([f.n,f.tipo,f.setN,f.txt,sitio].join(' ')).includes(q))return false;
    if(F.tipo&&!f.tipo.includes(F.tipo))return false;if(F.set&&f.set!==F.set)return false;
    return !F.col.length||F.col.some(c=>c==='C'?!f.col.length:f.col.includes(c));
  });
  const pr=x=>precio(x.f,x.acabado)??-1,o={reciente:(a,b)=>b.creada-a.creada,precio:(a,b)=>pr(b)-pr(a),nombre:(a,b)=>(a.f?.n||'').localeCompare(b.f?.n||''),edicion:(a,b)=>(b.f?.sal||'').localeCompare(a.f?.sal||'')||(parseInt(a.f?.num)||0)-(parseInt(b.f?.num)||0),coste:(a,b)=>(a.f?.cmc||0)-(b.f?.cmc||0)};
  return xs.sort(o[F.orden]);
}
function vBiblioteca(){
  const xs=lista(),n=xs.reduce((a,x)=>a+x.n,0),{t}=total();
  if(!xs.length){$('vista').innerHTML=`<h1>Biblioteca</h1><div class="vacio"><h2>${S.cargado?'Aquí irán tus cartas':'Cargando…'}</h2><p>Escanéalas con la cámara, búscalas por su nombre o importa la lista de otra app como ManaBox o Moxfield.</p><div class="fila" style="justify-content:center"><a class="bot pri" href="#escanear">Escanear cartas</a><button type="button" data-a="anadir">Buscar una carta</button><button type="button" data-a="importar">Importar lista</button></div></div>`;return}
  const sets=Object.fromEntries(xs.filter(x=>x.f).map(x=>[x.f.set,x.f.setN]).sort((a,b)=>a[1].localeCompare(b[1])));
  const rev=xs.filter(x=>x.revisar).length;
  $('vista').innerHTML=`<div class="fila entre cab"><div><h1>Biblioteca</h1><p class="nota num">${plural(n,'carta','cartas')} · ${dinero(t)} en ${WEBS[ls.get('web','cm')].n}</p></div><button type="button" class="pri" data-a="anadir">Añadir carta</button></div>
  <div class="fila"><input class="crece" type="search" id="fQ" placeholder="Buscar por nombre, texto o edición" aria-label="Buscar en la biblioteca" value="${esc(F.q)}"></div>
  <div class="chips colores" role="group" aria-label="Color">${Object.keys(COLN).map(c=>`<button type="button" data-col="${c}" aria-label="${COLN[c]}" aria-pressed="${F.col.includes(c)}"><span class="pip ${c}">${c}</span></button>`).join('')}${rev?`<button type="button" data-a="rev" aria-pressed="${F.rev}">Edición por comprobar (${rev})</button>`:''}</div>
  <div class="dos"><select data-f="tipo" aria-label="Tipo"><option value="">Todos los tipos</option>${opc(Object.fromEntries(TIPOS),F.tipo)}</select><select data-f="set" aria-label="Edición"><option value="">Todas las ediciones</option>${opc(sets,F.set)}</select>${sitios().length?`<select data-f="sitio" aria-label="Caja o carpeta"><option value="">Todas las cajas</option>${opc(Object.fromEntries(sitios().map(s=>[s,s])),F.sitio)}</select>`:''}<select data-f="orden" aria-label="Orden">${opc({reciente:'Últimas añadidas',precio:'Más caras primero',nombre:'Por nombre',edicion:'Por edición',coste:'Por coste de maná'},F.orden)}</select></div><div id="album"></div>`;
  pAlbum();
}
function pAlbum(){
  const xs=filtradas();
  $('album').innerHTML=xs.length?`<div class="album">${xs.slice(0,F.max).map(x=>`<button type="button" class="carta" data-ficha="${esc(x.sid)}">${imagen(x.f)}<b>${esc(x.f?.n||'Cargando…')}</b><span class="pie num"><span>${dinero(precio(x.f,x.acabado))}${x.acabado!=='nonfoil'?' <span class="foil">Foil</span>':''}</span><span>${x.n>1?'×'+x.n:''}</span></span></button>`).join('')}</div>${xs.length>F.max?`<p style="margin-top:20px;text-align:center"><button type="button" data-a="mas">Mostrar más (${xs.length-F.max})</button></p>`:''}`:'<p class="nota">Ninguna carta coincide con los filtros.</p>';
}

/* ---------- ficha de carta ---------- */
async function verFicha(sid,vuelve){
  let f=S.fichas[sid];if(!f)return;
  await cargarCKSet(f.set);
  const es=Object.entries(S.coleccion).filter(([,e])=>e.sid===sid),en=Object.entries(S.mazos).filter(([,m])=>m.cartas[f.oid]);
  const otra=(tengo()[f.oid]||0)-es.reduce((a,[,e])=>a+e.n,0);
  const acs=f.fin,ult=ls.get('ultimo',{});
  const mio=es[0]?.[1];
  abrirHoja(f.n,`<div class="ficha">${imagen(f,true)}<div>
    <div><p>${pips(f.mana)}</p><p><b>${esc(f.tipo)}</b></p><p class="nota">${esc(f.setN)} · ${esc(f.set.toUpperCase())} ${esc(f.num)}</p></div>
    <table><thead><tr><th>Precio en</th>${acs.map(a=>`<th class="d">${ACAB[a]}</th>`).join('')}</tr></thead><tbody class="num">${Object.keys(WEBS).map(w=>`<tr><td><a href="${esc(enlaceWeb(f,w))}" target="_blank" rel="noopener">${WEBS[w].n}</a></td>${acs.map(a=>`<td class="d">${dinero(precio(f,a,w),w)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="nota">Precios del ${esc(f.dia.split('-').reverse().join('/'))}.${mio&&mio.idioma!=='en'?' Son los de la edición en inglés; la tuya puede variar.':''}</p>
    ${es.length?`<div class="bloque"><h3>En tu biblioteca</h3>${es.map(([k,e])=>`<div class="lin"><span></span><span>${ACAB[e.acabado]} · ${IDIO[e.idioma]||esc(e.idioma)} · ${esc(e.estado)}${e.sitio?`<br><small>${esc(e.sitio)}</small>`:''}${e.revisar?`<br><button type="button" data-okrev="${esc(k)}">La edición es correcta</button>`:''}</span><span class="paso num"><button type="button" data-menos="${esc(k)}" aria-label="Quitar una">−</button><span>${e.n}</span><button type="button" data-masc="${esc(k)}" aria-label="Añadir una">+</button></span></div>`).join('')}</div>`:''}
    ${otra>0?`<p class="nota">Tienes ${plural(otra,'copia','copias')} de otras ediciones.</p>`:''}
    <form class="bloque" id="fAdd"><h3>${es.length?'Añadir otra copia distinta':'Añadir a la biblioteca'}</h3><div class="dos">
      <label>Cantidad<input name="n" type="number" min="1" max="999" value="1" inputmode="numeric"></label><label>Acabado<select name="acabado">${opc(Object.fromEntries(acs.map(a=>[a,ACAB[a]])),'')}</select></label>
      <label>Idioma<select name="idioma">${opc(IDIO,ult.idioma||'es')}</select></label><label>Estado<select name="estado">${opc(ESTA,ult.estado||'NM')}</select></label></div>
      <label>Caja o carpeta<input name="sitio" list="sitios" placeholder="Opcional" autocomplete="off" value="${esc(ult.sitio||'')}"></label>${listaSitios()}<button class="pri">Añadir</button></form>
    ${en.length?`<p>En tus mazos: ${en.map(([id,m])=>`<a href="#mazos/${esc(id)}" data-a="cerrar">${esc(m.nombre)}</a>`).join(', ')}</p>`:''}
    <div class="fila"><button type="button" id="fEd">${es.length?'Cambiar edición':'Ver otras ediciones'}</button>${Object.keys(S.mazos).length?`<select id="fMz" class="crece" aria-label="Añadir a un mazo"><option value="">Añadir a un mazo…</option>${opc(Object.fromEntries(Object.entries(S.mazos).map(([i,m])=>[i,m.nombre])),'')}</select>`:''}</div>
    <p class="txt">${esc(f.txt)}</p></div></div>`);
  $('fAdd').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));ls.set('ultimo',{idioma:d.idioma,estado:d.estado,sitio:d.sitio.trim()});await meter(entrada(f,d),Math.max(1,parseInt(d.n)||1));aviso('Añadida a tu biblioteca');vuelve?vuelve():verFicha(sid)};
  $('fEd').onclick=()=>elegirEdicion(f.oid,async g=>{
    if(g.id!==sid)for(const[k,x]of es){await quitar('coleccion',k);await meter(entrada(g,{...x,revisar:false}),x.n)}
    verFicha(g.id)});
  if($('fMz'))$('fMz').onchange=async e=>{const id=e.target.value;if(!id)return;await enMazo(id,f,1);aviso(`Añadida a ${S.mazos[id].nombre}`);verFicha(sid)};
  $('hojaB').onclick=async e=>{
    const b=e.target.closest('[data-menos],[data-masc],[data-okrev]');if(!b)return;
    if(b.dataset.menos)await sacar(b.dataset.menos);
    else if(b.dataset.masc)await poner('coleccion',b.dataset.masc,{...S.coleccion[b.dataset.masc],n:S.coleccion[b.dataset.masc].n+1});
    else await poner('coleccion',b.dataset.okrev,{...S.coleccion[b.dataset.okrev],revisar:false});
    verFicha(sid,vuelve);
  };
}
function errorRed(e){console.error(e);return `<p class="falta">${navigator.onLine?'Scryfall no responde ahora. Prueba dentro de un momento.':'No hay conexión a internet.'}</p>`}
async function elegirEdicion(oid,fn){
  abrirHoja('Elige la edición','<p class="nota">Buscando ediciones…</p>');
  try{const eds=await ediciones(oid);
    $('hojaB').innerHTML=`<div class="album">${eds.map(f=>`<button type="button" class="carta" data-ed="${esc(f.id)}">${imagen(f)}<b>${esc(f.setN)}</b><span class="pie num"><span>${esc(f.set.toUpperCase())} ${esc(f.num)}</span><span>${dinero(precio(f,f.fin[0]))}</span></span></button>`).join('')}</div>`;
    $('hojaB').onclick=e=>{const b=e.target.closest('[data-ed]');if(b)fn(S.fichas[b.dataset.ed])};
  }catch(e){$('hojaB').innerHTML=errorRed(e)}
}
function elegirCarta(fn,texto=''){
  abrirHoja('Buscar carta',`<form id="fB" class="fila"><input class="crece" type="search" id="bQ" placeholder="Nombre en español o en inglés" aria-label="Nombre de la carta" value="${esc(texto)}" autocomplete="off"><button class="pri">Buscar</button></form><div id="bR"></div>`);
  let res=[];
  const ir=async()=>{
    const q=$('bQ').value.trim();if(q.length<2)return;$('bR').innerHTML='<p class="nota">Buscando…</p>';
    try{res=await buscar(q);if(!$('bR'))return;
      $('bR').innerHTML=res.length?`<div class="album">${res.slice(0,60).map((c,i)=>{const f=aFicha(c);return `<button type="button" class="carta" data-i="${i}">${imagen(f)}<b>${esc(c.printed_name||f.n)}</b></button>`}).join('')}</div>${res.length>60?'<p class="nota" style="margin-top:14px">Hay más resultados. Escribe más letras del nombre.</p>':''}`:'<p class="nota">No hay ninguna carta con ese nombre.</p>';
    }catch(e){if($('bR'))$('bR').innerHTML=errorRed(e)}
  };
  $('fB').onsubmit=e=>{e.preventDefault();ir()};
  $('hojaB').onclick=async e=>{const b=e.target.closest('[data-i]');if(!b)return;const c=res[b.dataset.i];
    if(c.lang==='en')fn((await guardarFichas([c]))[0]);else{$('bR').innerHTML='<p class="nota">Cargando…</p>';try{const eds=await ediciones(c.oracle_id);if(eds[0])fn(eds[0])}catch(x){$('bR').innerHTML=errorRed(x)}}};
  $('bQ').focus();if(texto)ir();
}

/* ---------- mazos ---------- */
async function enMazo(id,f,n,zona='n'){
  const m=structuredClone(S.mazos[id]),c=m.cartas[f.oid]??={n:0,sb:0,sid:f.id,nom:f.n};
  c[zona]=Math.max(0,(c[zona]||0)+n);
  if(!c.n&&!c.sb){delete m.cartas[f.oid];m.cmd=(m.cmd||[]).filter(o=>o!==f.oid)}
  await poner('mazos',id,m);
}
function analizar(m){
  const t=tengo(),r={n:0,sb:0,valor:0,faltan:[],costeF:0,sinP:0,curva:Array(8).fill(0),col:{},grupos:{},avisos:[]};
  const ids=(m.cmd||[]).flatMap(o=>S.fichas[m.cartas[o]?.sid]?.col||[]),basica=f=>/\bBasic\b/.test(f?.tipo||'');
  let ilegales=[],copias=[],fuera=[];
  for(const[oid,c]of Object.entries(m.cartas)){
    const f=S.fichas[c.sid],tot=c.n+c.sb,falta=Math.max(0,tot-(t[oid]||0));
    // La edición elegida puede existir solo en foil
    const p=f?precio(f,f.fin.includes('nonfoil')?'nonfoil':f.fin[0]):null;
    r.n+=c.n;r.sb+=c.sb;r.valor+=(p||0)*tot;
    if(falta){r.faltan.push({oid,f,c,falta,p});if(p==null)r.sinP+=falta;else r.costeF+=p*falta}
    const g=(m.cmd||[]).includes(oid)?'cmd':!c.n?'side':tipoDe(f);(r.grupos[g]??=[]).push({oid,c,f,falta});
    if(!f)continue;
    if(c.n&&tipoDe(f)!=='Land'){r.curva[Math.min(7,Math.floor(f.cmc))]+=c.n;for(const x of f.mana.matchAll(/[WUBRG]/g))r.col[x[0]]=(r.col[x[0]]||0)+c.n}
    if(m.formato!=='casual'){
      const l=f.leg[m.formato];if(l&&l!=='legal'&&l!=='restricted')ilegales.push(f.n);
      const max=l==='restricted'||['commander','brawl'].includes(m.formato)?1:4;
      const libre=basica(f)||/A deck can have (any number|up to)/.test(f.txt);
      if(!libre&&tot>max)copias.push(`${f.n} (máx. ${max})`);
      if(['commander','brawl'].includes(m.formato)&&m.cmd?.length&&f.col.some(x=>!ids.includes(x)))fuera.push(f.n);
    }
  }
  const cien=m.formato==='commander'?100:m.formato==='brawl'?60:0;
  if(cien&&r.n!==cien)r.avisos.push(`Lleva ${r.n} de ${cien} cartas, contando el comandante.`);
  if(cien&&!m.cmd?.length)r.avisos.push('Falta elegir el comandante.');
  if(!cien&&m.formato!=='casual'&&r.n<60)r.avisos.push(`Lleva ${r.n} cartas y el mínimo son 60.`);
  if(!cien&&m.formato!=='casual'&&r.sb>15)r.avisos.push('El banquillo pasa de 15 cartas.');
  if(ilegales.length)r.avisos.push(`No legales en ${FORM[m.formato]}: ${ilegales.join(', ')}.`);
  if(copias.length)r.avisos.push(`Demasiadas copias: ${copias.join(', ')}.`);
  if(fuera.length)r.avisos.push(`Fuera de los colores del comandante: ${fuera.join(', ')}.`);
  for(const g of Object.values(r.grupos))g.sort((a,b)=>(a.f?.cmc||0)-(b.f?.cmc||0)||(a.c.nom||'').localeCompare(b.c.nom||''));
  return r;
}
const portada=m=>S.fichas[m.cartas[m.cmd?.[0]]?.sid]||Object.values(m.cartas).map(c=>S.fichas[c.sid]).filter(f=>f&&tipoDe(f)!=='Land').sort((a,b)=>(precio(b)||0)-(precio(a)||0))[0]||S.fichas[Object.values(m.cartas)[0]?.sid];
function vMazos(){
  if(mazoAbierto&&S.mazos[mazoAbierto])return vMazo(mazoAbierto);
  const ms=Object.entries(S.mazos).sort((a,b)=>b[1].mod-a[1].mod);
  $('vista').innerHTML=`<div class="fila entre"><h1>Mazos</h1><button type="button" class="pri" data-a="nuevoMazo">Nuevo mazo</button></div>${ms.length?`<div class="mazos">${ms.map(([id,m])=>{const r=analizar(m),fa=r.faltan.reduce((a,x)=>a+x.falta,0),co='WUBRG'.split('').filter(c=>r.col[c]);return `<button type="button" class="mazo" data-mazo="${esc(id)}">${imagen(portada(m)||{n:' '})}<div><h3>${esc(m.nombre)}</h3><span class="nota">${FORM[m.formato]} · ${plural(r.n,'carta','cartas')}</span><span class="pips">${co.map(c=>`<span class="pip ${c}">${c}</span>`).join('')}</span><span class="num">${dinero(r.valor)}</span><span class="nota ${fa?'falta':'sube'}">${!r.n?'Vacío':fa?`Te faltan ${fa}`:'Lo tienes completo'}</span></div></button>`}).join('')}</div>`:'<div class="vacio"><h2>Todavía no hay mazos</h2><p>Crea uno desde cero o pega una lista de internet. Verás qué cartas ya tienes, cuáles te faltan y cuánto cuestan.</p><button type="button" class="pri" data-a="nuevoMazo">Crear el primer mazo</button></div>'}`;
}
function vMazo(id){
  const m=S.mazos[id],r=analizar(m),fa=r.faltan.reduce((a,x)=>a+x.falta,0),mx=Math.max(1,...r.curva);
  const orden=[['cmd','Comandante'],...TIPOS,['otros','Otras'],['side','Solo en el banquillo']];
  const lin=({oid,c,f,falta})=>`<div class="lin"><span class="paso num"><button type="button" data-mm="${esc(oid)}" aria-label="Quitar una">−</button><span>${c.n||c.sb}</span><button type="button" data-mp="${esc(oid)}" aria-label="Añadir una">+</button></span><button type="button" class="nom" data-mc="${esc(oid)}"><span>${esc(c.nom)}</span><small class="num">${pips(f?.mana)} ${c.n&&c.sb?`+${c.sb} en banquillo `:''}${falta?`<span class="falta">te falta${falta>1?'n '+falta:''}</span>`:''}</small></button><span class="num">${dinero(f?precio(f,f.fin.includes('nonfoil')?'nonfoil':f.fin[0]):null)}</span></div>`;
  $('vista').innerHTML=`<p><a href="#mazos">‹ Todos los mazos</a></p><div class="fila entre"><div><h1>${esc(m.nombre)}</h1><p class="nota num">${FORM[m.formato]} · ${plural(r.n,'carta','cartas')}${r.sb?` · banquillo ${r.sb}`:''} · ${dinero(r.valor)}</p></div><div class="fila"><button type="button" class="pri" data-a="mAdd">Añadir cartas</button><button type="button" data-a="mImp">Pegar lista</button><button type="button" data-a="mExp">Copiar lista</button><button type="button" data-a="mEdit">Editar</button></div></div>
  <div class="dosc"><div style="display:grid;gap:18px;min-width:0">${orden.filter(([k])=>r.grupos[k]).map(([k,t])=>`<section class="bloque"><h2>${t} <span class="nota num">${r.grupos[k].reduce((a,x)=>a+(k==='side'?x.c.sb:x.c.n),0)}</span></h2><div>${r.grupos[k].map(lin).join('')}</div></section>`).join('')||'<div class="vacio"><h2>Mazo vacío</h2><p>Añade cartas una a una o pega una lista.</p></div>'}</div>
  <aside style="display:grid;gap:18px;min-width:0">${r.avisos.length&&r.n?`<div class="bloque"><h2>Por revisar</h2>${r.avisos.map(a=>`<p>${esc(a)}</p>`).join('')}</div>`:''}
  ${r.n?`<div class="bloque"><h2>${fa?`Te faltan ${plural(fa,'carta','cartas')}`:'Tienes todas las cartas'}</h2>${fa?`<p class="num">Comprarlas cuesta unos <b>${dinero(r.costeF)}</b> en ${WEBS[ls.get('web','cm')].n}${r.sinP?`, sin contar ${r.sinP} sin precio`:''}.</p><button type="button" data-a="mFaltan">Copiar las que faltan</button>`:''}</div>
  <div class="bloque"><h2>Curva de maná</h2><div class="curva num" role="img" aria-label="Cartas por coste: ${r.curva.map((n,i)=>`${i===7?'7 o más':i}: ${n}`).join(', ')}">${r.curva.map((n,i)=>`<div><span>${n||''}<i style="height:${Math.round(n/mx*80)}px"></i></span>${i===7?'7+':i}</div>`).join('')}</div><p class="pips">${'WUBRG'.split('').filter(c=>r.col[c]).map(c=>`<span class="pip ${c}">${c}</span><span class="num" style="margin-right:8px">${r.col[c]}</span>`).join('')}</p></div>`:''}</aside></div>`;
}
function editarMazo(id){
  const m=S.mazos[id];
  abrirHoja(id?'Editar mazo':'Nuevo mazo',`<form id="fM" style="display:grid;gap:14px"><label>Nombre<input name="nombre" required maxlength="80" value="${esc(m?.nombre||'')}" autocomplete="off"></label><label>Formato<select name="formato">${opc(FORM,m?.formato||'commander')}</select></label>${id?'':'<label>Lista de cartas (opcional)<textarea name="lista" placeholder="1 Sol Ring&#10;1 Llanowar Elves&#10;…"></textarea></label>'}<p id="fMe" class="nota" role="status"></p><div class="fila"><button class="pri">${id?'Guardar':'Crear mazo'}</button>${id?'<button type="button" class="peligro" id="mDel">Eliminar mazo</button>':''}</div></form>`);
  $('fM').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target)),nid=id||uid();
    if(!d.nombre.trim())return;
    e.submitter.disabled=true;
    await poner('mazos',nid,{...(m||{cartas:{},cmd:[]}),nombre:d.nombre.trim(),formato:d.formato});
    mazoAbierto=nid;location.hash='mazos/'+nid;
    if(d.lista?.trim())await importarMazo(nid,d.lista);else cerrarHoja()};
  if(id)$('mDel').onclick=()=>confirmar('Eliminar mazo',`Se borrará "${m.nombre}". Las cartas seguirán en tu biblioteca.`,'Eliminar mazo',async()=>{await quitar('mazos',id);mazoAbierto='';location.hash='mazos'});
}
const noEncontradas=mal=>mal.length?`<p class="falta">No he encontrado ${plural(mal.length,'carta','cartas')}:</p><p>${mal.slice(0,40).map(x=>esc(x.nombre||x.id)).join('<br>')}</p>`:'';
async function importarMazo(id,txt){
  const ls_=leerLista(txt);if(!ls_.length)return aviso('No he encontrado cartas en ese texto.');
  abrirHoja('Importando la lista','<p id="impP" role="status">Buscando las cartas…</p>');
  try{
    const {ok,mal}=await resolver(ls_,(i,n)=>{if($('impP'))$('impP').textContent=`Buscando las cartas: ${i} de ${n}…`});
    const m=structuredClone(S.mazos[id]);
    for(const x of ok){const c=m.cartas[x.f.oid]??={n:0,sb:0,sid:x.f.id,nom:x.f.n};if(x.zona==='side')c.sb+=x.n;else c.n+=x.n;if(x.zona==='cmd'&&!m.cmd.includes(x.f.oid))m.cmd.push(x.f.oid)}
    await poner('mazos',id,m);await cargarCK();
    if(mal.length)abrirHoja('Lista importada',`<p>${plural(ok.reduce((a,x)=>a+x.n,0),'carta añadida','cartas añadidas')}.</p>${noEncontradas(mal)}`);else{cerrarHoja();aviso('Lista importada')}
  }catch(e){if($('impP'))$('hojaB').innerHTML=errorRed(e)}
}
function cartaDeMazo(oid){
  const id=mazoAbierto,m=S.mazos[id],c=m.cartas[oid],f=S.fichas[c.sid];if(!f)return;
  const cmd=(m.cmd||[]).includes(oid);
  abrirHoja(c.nom,`<div class="ficha">${imagen(f,true)}<div><p>${pips(f.mana)}</p><p><b>${esc(f.tipo)}</b></p><p class="nota num">Tienes ${tengo()[oid]||0} en tu biblioteca</p>
    <div class="lin"><span></span><span>En el mazo</span><span class="paso num"><button type="button" data-z="n" data-v="-1" aria-label="Quitar una">−</button><span>${c.n}</span><button type="button" data-z="n" data-v="1" aria-label="Añadir una">+</button></span></div>
    <div class="lin"><span></span><span>En el banquillo</span><span class="paso num"><button type="button" data-z="sb" data-v="-1" aria-label="Quitar una">−</button><span>${c.sb}</span><button type="button" data-z="sb" data-v="1" aria-label="Añadir una">+</button></span></div>
    <div class="fila"><button type="button" id="cCmd" aria-pressed="${cmd}">${cmd?'Es el comandante':'Usar como comandante'}</button><button type="button" id="cEd">Cambiar edición</button><button type="button" data-ficha="${esc(f.id)}">Precios y copias</button></div><p class="txt">${esc(f.txt)}</p></div></div>`);
  $('hojaB').onclick=async e=>{const b=e.target.closest('[data-z]');if(!b)return;await enMazo(id,f,+b.dataset.v,b.dataset.z);S.mazos[id].cartas[oid]?cartaDeMazo(oid):cerrarHoja()};
  $('cCmd').onclick=async()=>{const cm=m.cmd||[];await poner('mazos',id,{...m,cmd:cmd?cm.filter(o=>o!==oid):[...cm,oid].slice(-2)});cartaDeMazo(oid)};
  $('cEd').onclick=()=>elegirEdicion(oid,async g=>{const n=structuredClone(S.mazos[id]);n.cartas[oid].sid=g.id;await poner('mazos',id,n);cartaDeMazo(oid)});
}
function textoMazo(m){
  const l=(o,z)=>{const c=m.cartas[o],f=S.fichas[c.sid];return `${c[z]} ${c.nom}${f?` (${f.set.toUpperCase()}) ${f.num}`:''}`},cs=Object.keys(m.cartas),cm=(m.cmd||[]).filter(o=>m.cartas[o]?.n);
  return [cm.length?'Commander\n'+cm.map(o=>l(o,'n')).join('\n'):'','Deck\n'+cs.filter(o=>m.cartas[o].n&&!cm.includes(o)).map(o=>l(o,'n')).join('\n'),cs.some(o=>m.cartas[o].sb)?'Sideboard\n'+cs.filter(o=>m.cartas[o].sb).map(o=>l(o,'sb')).join('\n'):''].filter(Boolean).join('\n\n');
}
async function copiar(t,ok){try{await navigator.clipboard.writeText(t);aviso(ok)}catch{abrirHoja('Copia este texto',`<textarea readonly>${esc(t)}</textarea>`)}}

/* ---------- precios ---------- */
function vPrecios(){
  const xs=lista(),web=ls.get('web','cm');
  if(!xs.length){$('vista').innerHTML='<h1>Precios</h1><div class="vacio"><h2>Sin cartas todavía</h2><p>Cuando añadas cartas verás aquí cuánto vale tu colección en cada web y qué cartas suben o bajan.</p><a class="bot pri" href="#escanear">Escanear cartas</a></div>';return}
  const caras=xs.map(x=>({...x,p:precio(x.f,x.acabado)})).filter(x=>x.p!=null).sort((a,b)=>b.p-a.p).slice(0,10);
  const mov=xs.map(x=>{const a=x.f?.ant?precio(x.f,x.acabado,web==='ck'?'tcg':web,x.f.ant.p):null,p=x.f?precio(x.f,x.acabado,web==='ck'?'tcg':web):null;return {...x,p,d:a!=null&&p!=null?p-a:0}}).filter(x=>Math.abs(x.d)>=.2).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,10);
  const mw=web==='ck'?'tcg':web,ref=ls.get('refresco',0);
  const fila=(x,d)=>`<div class="lin"><div class="img" style="width:42px;font-size:9px">${x.f?.mini?`<img src="${esc(x.f.mini)}" alt="" loading="lazy">`:''}</div><button type="button" class="nom" data-ficha="${esc(x.sid)}"><span>${esc(x.f.n)}</span><small>${esc(x.f.setN)}${x.acabado!=='nonfoil'?' · Foil':''}</small></button>${d}</div>`;
  const hs=Object.entries(S.historial).sort(),k=web==='cm'?'eur':'usd',ini=hs.find(([d])=>d>=new Date(Date.now()-31*864e5).toISOString().slice(0,10));
  const dif=web!=='ck'&&hs.length>1&&ini&&ini[0]!==hs.at(-1)[0]?hs.at(-1)[1][k]-ini[1][k]:null;
  $('vista').innerHTML=`<div class="fila entre"><div><h1>Precios</h1><p class="nota">${ref?'Actualizados el '+new Date(ref).toLocaleString('es-ES',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'Sin actualizar'}</p></div><button type="button" data-a="refrescar">Actualizar precios</button></div>
  <div class="bloque"><h2>Tu colección vale</h2><table><tbody class="num">${Object.keys(WEBS).map(w=>{const {t,sin}=total(w,xs),n=xs.reduce((a,x)=>a+x.n,0);return `<tr><td>${WEBS[w].n}${w===web?' <span class="nota">(principal)</span>':''}${sin&&sin<n?`<br><span class="nota">${plural(sin,'carta','cartas')} sin precio</span>`:''}</td><td class="d"><b style="font-size:21px">${sin>=n?'—':dinero(t,w)}</b></td></tr>`}).join('')}</tbody></table>${dif!=null?`<p class="num">Desde el ${ini[0].split('-').reverse().join('/')}: <span class="${dif<0?'falta':'sube'}">${dif>0?'+':''}${dinero(dif)}</span>, contando las cartas que has añadido o quitado.</p>`:''}
  <label>Web principal<select id="pWeb">${opc(Object.fromEntries(Object.entries(WEBS).map(([k,w])=>[k,w.n])),web)}</select></label></div>
  <div class="dosc" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))"><div class="bloque"><h2>Las más valiosas</h2><div>${caras.map(x=>fila(x,`<b class="num">${dinero(x.p)}</b>`)).join('')||'<p class="nota">Aún no hay precios.</p>'}</div></div>
  <div class="bloque"><h2>Suben y bajan${web==='ck'?' en TCGplayer':''}</h2><div>${mov.map(x=>fila(x,`<span class="num" style="text-align:right">${dinero(x.p,mw)}<br><small class="${x.d<0?'falta':'sube'}">${x.d>0?'+':''}${dinero(x.d,mw)}</small></span>`)).join('')||'<p class="nota">Aparecerán aquí cuando cambien los precios de un día para otro.</p>'}</div></div></div>`;
  $('pWeb').onchange=e=>{ls.set('web',e.target.value);pintar()};
}

/* ---------- ajustes ---------- */
let instalar=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();instalar=e;if(vistaActual==='ajustes')pintar()});
function vAjustes(){
  const c=gh.cfg(),arm=gh.delArmario(),app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  $('vista').innerHTML=`<h1>Ajustes</h1>
  <div class="bloque"><h2>Tus cartas en todos tus dispositivos</h2>${c?`<p>Conectado a <b>${esc(c.repo)}/${esc(c.carpeta)}</b>.</p><p class="nota" id="syncS" role="status">${esc(gh.estado())}</p><div class="fila"><button type="button" class="pri" data-a="sync">Sincronizar ahora</button><button type="button" data-a="qr">Vincular otro dispositivo</button><button type="button" class="peligro" data-a="ghOff">Desconectar</button></div>`:`<p class="nota">Ahora se guardan solo en este dispositivo. Conéctalo a tu repositorio privado de GitHub para verlas también en los demás y tener una copia.</p><div class="fila">${arm?`<button type="button" class="pri" data-a="ghArm">Usar la conexión del armario (${esc(arm.repo)})</button>`:''}<button type="button" data-a="qrLeer">Escanear código</button><button type="button" data-a="ghCon">Escribir los datos</button></div>`}</div>
  <div class="bloque"><h2>Importar y exportar</h2><p class="nota">Lee listas de texto y archivos CSV de ManaBox y Moxfield.</p><div class="fila"><button type="button" data-a="importar">Importar cartas</button><button type="button" data-a="csv">Exportar CSV</button><button type="button" data-a="copia">Guardar copia completa</button><label class="bot" style="color:var(--tinta);font-size:17px">Recuperar copia<input type="file" id="fCopia" accept=".json,application/json" hidden></label></div></div>
  ${app?'':`<div class="bloque"><h2>Instalar la app</h2>${instalar?'<button type="button" class="pri" data-a="instalar">Instalar en este dispositivo</button>':'<p>En iPhone, ábrela en Safari, pulsa Compartir y elige "Añadir a pantalla de inicio". En Android o en el ordenador, usa la opción Instalar del menú del navegador.</p>'}</div>`}
  <p class="nota">Datos e imágenes de <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>; precios de Card Kingdom de <a href="https://mtgjson.com" target="_blank" rel="noopener">MTGJSON</a>. App de aficionado no oficial, no aprobada ni respaldada por Wizards of the Coast. Magic: The Gathering y sus imágenes son propiedad de Wizards of the Coast.</p>`;
  $('fCopia').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const j=JSON.parse(await f.text());if(j.app!=='cartas-magic')throw 0;await gh.mezclar({coleccion:j.coleccion,mazos:j.mazos});pintar();aviso('Copia recuperada');gh.programar();refrescar().then(pintar).catch(()=>{})}catch{aviso('Ese archivo no es una copia de esta app.')}};
}
function descargar(n,t,tipo){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:tipo}));a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
function csv(){
  const q=v=>/[",\n]/.test(v)?`"${String(v).replace(/"/g,'""')}"`:v;
  return ['Name,Set code,Set name,Collector number,Foil,Quantity,Scryfall ID,Condition,Language,Location',...lista().filter(x=>x.f).map(x=>[x.f.n,x.f.set.toUpperCase(),x.f.setN,x.f.num,x.acabado==='nonfoil'?'normal':x.acabado,x.n,x.sid,x.estado,x.idioma,x.sitio].map(q).join(','))].join('\n');
}
function importarBiblio(){
  abrirHoja('Importar cartas',`<form id="fI" style="display:grid;gap:14px"><label class="bot" style="color:var(--tinta);font-size:17px">Elegir archivo CSV o de texto<input type="file" id="iF" accept=".csv,.txt,text/csv,text/plain" hidden></label><label>O pega la lista<textarea id="iT" placeholder="4 Lightning Bolt&#10;1 Sol Ring (C21) 263"></textarea></label><label>Caja o carpeta<input id="iS" list="sitios" placeholder="Opcional" autocomplete="off"></label>${listaSitios()}<button class="pri">Importar</button><p id="impP" role="status" class="nota"></p></form>`);
  $('iF').onchange=async e=>{const f=e.target.files[0];if(f){$('iT').value=await f.text();$('impP').textContent=`${f.name} cargado. Pulsa Importar.`}};
  $('fI').onsubmit=async e=>{e.preventDefault();const xs=leerLista($('iT').value),sitio=$('iS').value;if(!xs.length){$('impP').textContent='No he encontrado cartas en ese texto.';return}
    e.submitter.disabled=true;
    try{const {ok,mal}=await resolver(xs,(i,n)=>{if($('impP'))$('impP').textContent=`Buscando las cartas: ${i} de ${n}…`});
      for(const x of ok)await meter(entrada(x.f,{...x,sitio}),x.n);
      cargarCK();abrirHoja('Importación terminada',`<p>${plural(ok.reduce((a,x)=>a+x.n,0),'carta añadida','cartas añadidas')} a tu biblioteca.</p>${noEncontradas(mal)}<button type="button" class="pri" data-a="cerrar">Ver la biblioteca</button>`);
    }catch(x){if($('impP'))$('impP').innerHTML=errorRed(x);e.submitter.disabled=false}};
}
function conexionManual(){
  const c=gh.cfg()||{};
  abrirHoja('Conectar con GitHub',`<p>Es el mismo repositorio privado y el mismo tipo de token que usas en el armario. Las cartas van en su propia carpeta.</p><form id="fG" style="display:grid;gap:14px"><div class="dos"><label>Usuario<input name="owner" required autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(c.owner||'')}"></label><label>Repositorio privado<input name="repo" required autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(c.repo||'mis-datos')}"></label><label>Carpeta<input name="carpeta" autocapitalize="off" autocomplete="off" spellcheck="false" value="${gh.CARPETA}"></label><label>Token<input name="token" type="password" required autocomplete="off"></label></div><button class="pri">Conectar</button><p id="gM" class="falta" role="status"></p></form>`);
  $('fG').onsubmit=async e=>{e.preventDefault();$('gM').textContent='';const d=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()])),b=e.submitter;b.disabled=true;const r=await gh.conectar(d);b.disabled=false;if(r)$('gM').textContent=r;else cerrarHoja()};
}

/* ---------- navegación y acciones ---------- */
const VISTAS={biblioteca:vBiblioteca,mazos:vMazos,escanear:()=>escaner.vista(),precios:vPrecios,ajustes:vAjustes};
function pintar(){
  // El escáner se actualiza solo: repintarlo apagaría la cámara. Tampoco se repinta mientras se escribe en la búsqueda.
  if(vistaActual==='escanear'||$('hoja').open||document.activeElement?.id==='fQ')return;
  const y=scrollY;VISTAS[vistaActual]?.();scrollTo(0,y);
}
function ir(){
  const [v,x]=location.hash.slice(1).split('/'),n=VISTAS[v]?v:'biblioteca';
  if(vistaActual==='escanear'&&n!=='escanear')escaner.parar();
  mazoAbierto=n==='mazos'?x||'':'';vistaActual=n;
  for(const a of document.querySelectorAll('nav a'))a.hash==='#'+n?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  VISTAS[n]();scrollTo(0,0);
}
const anadirMazo=()=>{const id=mazoAbierto;elegirCarta(async f=>{await enMazo(id,f,1);aviso(`${f.n} añadida`);anadirMazo()})};
const ACC={
  cerrar:cerrarHoja,anadir:()=>elegirCarta(f=>verFicha(f.id,ACC.anadir)),importar:importarBiblio,mas:()=>{F.max+=240;pAlbum()},rev:()=>{F.rev=!F.rev;pintar()},
  nuevoMazo:()=>editarMazo(),mEdit:()=>editarMazo(mazoAbierto),mAdd:anadirMazo,
  mImp:()=>{const id=mazoAbierto;abrirHoja('Pegar lista','<form id="fL" style="display:grid;gap:14px"><label>Una carta por línea<textarea id="lT" placeholder="1 Sol Ring&#10;1 Llanowar Elves&#10;&#10;Sideboard&#10;2 Naturalize"></textarea></label><button class="pri">Añadir al mazo</button></form>');$('fL').onsubmit=e=>{e.preventDefault();importarMazo(id,$('lT').value)}},
  mExp:()=>copiar(textoMazo(S.mazos[mazoAbierto]),'Lista copiada'),
  mFaltan:()=>copiar(analizar(S.mazos[mazoAbierto]).faltan.map(x=>`${x.falta} ${x.c.nom}`).join('\n'),'Lista de las que faltan copiada'),
  refrescar:async b=>{b.disabled=true;b.textContent='Actualizando…';try{await refrescar(true);aviso('Precios actualizados')}catch(e){console.error(e);aviso('No se han podido actualizar los precios.')}pintar()},
  sync:()=>gh.sincronizar(true),qr:()=>vincular.mostrar(),qrLeer:()=>vincular.escanear(),ghCon:conexionManual,
  ghArm:async b=>{b.disabled=true;const e=await gh.conectar(gh.delArmario());if(e){aviso(e);b.disabled=false}},
  ghOff:()=>confirmar('Desconectar','Este dispositivo dejará de sincronizarse. Tus cartas seguirán aquí y en GitHub.','Desconectar',async()=>gh.desconectar()),
  csv:()=>descargar(`cartas-${hoy()}.csv`,csv(),'text/csv'),copia:()=>descargar(`copia-cartas-${hoy()}.json`,JSON.stringify(gh.cuerpo()),'application/json'),
  instalar:async()=>{await instalar?.prompt();instalar=null;pintar()}};
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a],[data-ficha],[data-col],[data-mazo],[data-mc],[data-mp],[data-mm]');if(!b)return;const d=b.dataset;
  if(d.a)ACC[d.a]?.(b);
  else if(d.ficha)verFicha(d.ficha);
  else if(d.col){F.col=F.col.includes(d.col)?F.col.filter(c=>c!==d.col):[...F.col,d.col];pintar()}
  else if(d.mazo)location.hash='mazos/'+d.mazo;
  else if(d.mc)cartaDeMazo(d.mc);
  else{const o=d.mp||d.mm,c=S.mazos[mazoAbierto].cartas[o];await enMazo(mazoAbierto,{oid:o,id:c.sid,n:c.nom},d.mp?1:-1,c.n?'n':'sb');pintar()}
});
document.addEventListener('input',e=>{if(e.target.id==='fQ'){F.q=e.target.value;F.max=120;pAlbum()}});
document.addEventListener('change',e=>{const k=e.target.dataset?.f;if(k){F[k]=e.target.value;F.max=120;pAlbum()}});
addEventListener('hashchange',()=>{if(location.hash.startsWith('#vincular='))return vincular.desdeEnlace();ir()});

(async()=>{
  if(!location.hash.startsWith('#vincular='))ir();
  try{
    idb=await abrirDB();
    for(const c of['coleccion','mazos','fichas','historial'])S[c]=await todo(c);
    S.cargado=true;
  }catch(e){console.error(e);$('vista').innerHTML='<h1>No se pueden guardar datos</h1><p>Este navegador no deja guardar cartas. Sal del modo privado o prueba con otro.</p>';return}
  await cargarCK();
  if(location.hash.startsWith('#vincular='))await vincular.desdeEnlace();else pintar();
  gh.cfg()?gh.sincronizar():refrescar().then(pintar).catch(console.error);
  addEventListener('online',()=>gh.sincronizar());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){gh.sincronizar();if(!gh.cfg())refrescar().then(pintar).catch(()=>{})}});
  navigator.storage?.persist?.().catch(()=>{});
})();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
