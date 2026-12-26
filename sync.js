'use strict';
/* Sincronización con un repositorio privado de GitHub, y vinculación de dispositivos con QR. */
const b64u8=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const textoB64=t=>b64u8(new TextEncoder().encode(t));
const b64Texto=b=>new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g,'')),c=>c.charCodeAt(0)));

const gh=(()=>{
  const CARPETA='cartas-magic',ARCHIVO='cartas.json';
  let reloj=null,ocupado=false,otra=false,estado='';
  const cfg=()=>ls.get('github',null);
  // La app del armario vive en el mismo dominio: si ya está conectada en este navegador, se puede reutilizar su conexión
  const delArmario=()=>{try{const c=JSON.parse(localStorage.getItem('armario-github')||'null');return c?.token&&c.repo?{...c,carpeta:CARPETA}:null}catch{return null}};
  function pinta(t,avisar){estado=t;const e=$('syncS');if(e)e.textContent=t;if(avisar)aviso(t)}
  async function api(ruta,o={},c=cfg()){
    const r=await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${ruta}`,{method:o.method||'GET',cache:'no-store',headers:{Authorization:'Bearer '+c.token,Accept:o.raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},body:o.body?JSON.stringify(o.body):undefined});
    if(r.status===401||r.status===403)throw {gh:'auth',status:r.status};
    return r;
  }
  const ruta=()=>`/contents/${(cfg().carpeta||CARPETA).split('/').map(encodeURIComponent).join('/')}/${ARCHIVO}`;
  const rama=()=>{const c=cfg();return c.branch&&c.branch!==c.principal?c.branch:null};
  const ref=()=>rama()?'?ref='+encodeURIComponent(rama()):'';
  async function leer(){
    const r=await api(ruta()+ref());
    if(r.status===404)return {sha:null,datos:null};
    if(!r.ok)throw {gh:'http',status:r.status};
    const j=await r.json();
    return {sha:j.sha,datos:JSON.parse(j.content?b64Texto(j.content):await (await api(ruta()+ref(),{raw:true})).text())};
  }
  const cuerpo=()=>({app:'cartas-magic',version:1,coleccion:S.coleccion,mazos:S.mazos,borrados:borrados()});
  async function mezclar(rem){
    if(!rem)return;
    const b=borrados();
    for(const[k,t]of Object.entries(rem.borrados||{}))if(!(b[k]>=t))b[k]=t;
    ls.set('borrados',b);
    for(const c of SINC){
      for(const[id,r]of Object.entries(rem[c]||{})){
        if(!r||typeof r!=='object'||b[c+'/'+id]>=(r.mod||0))continue;
        if(!S[c][id]||(r.mod||0)>(S[c][id].mod||0))await guardarLocal(c,id,r);
      }
      for(const[id,l]of Object.entries(S[c]))if(b[c+'/'+id]>=(l.mod||0))await quitarLocal(c,id);
    }
  }
  async function subir(sha){
    const t=JSON.stringify(cuerpo());
    if(sha&&ls.get('github-ultimo','')===sha+t.length+':'+Object.values({...S.coleccion,...S.mazos}).reduce((a,x)=>Math.max(a,x.mod||0),0))return 'igual';
    const r=await api(ruta(),{method:'PUT',body:{message:'Actualizar cartas',content:textoB64(t),...(rama()?{branch:rama()}:{}),...(sha?{sha}:{})}});
    if(r.status===409||r.status===422)return 'conflicto';
    if(!r.ok)throw {gh:'http',status:r.status};
    const j=await r.json();
    ls.set('github-ultimo',j.content.sha+t.length+':'+Object.values({...S.coleccion,...S.mazos}).reduce((a,x)=>Math.max(a,x.mod||0),0));
    return 'ok';
  }
  async function sincronizar(manual){
    if(!cfg())return;
    if(!navigator.onLine){pinta('Sin conexión. Se sincronizará al volver.',manual);return}
    if(ocupado){otra=true;return}
    ocupado=true;pinta('Sincronizando…');
    try{
      let res;
      for(let i=0;i<3;i++){const {sha,datos}=await leer();await mezclar(datos);res=await subir(sha);if(res!=='conflicto')break}
      if(res==='conflicto')throw {gh:'http',status:409};
      pinta('Sincronizado a las '+new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}),manual);
    }catch(e){
      console.error(e);
      pinta(e?.gh==='auth'?'GitHub no acepta el token. Revisa que sea válido y tenga permiso de escritura.':e?.gh?`GitHub respondió con un error (${e.status}). Se reintentará más tarde.`:'No se pudo conectar con GitHub. Se reintentará más tarde.',manual);
    }
    ocupado=false;pintar();
    refrescar().then(pintar).catch(()=>{});
    if(otra){otra=false;programar()}
  }
  function programar(){if(!cfg())return;clearTimeout(reloj);pinta('Cambios pendientes de subir');reloj=setTimeout(()=>sincronizar(),4000)}
  // Comprueba el acceso antes de guardar la conexión. Devuelve un texto si algo falla.
  async function conectar(c){
    c={...c,branch:c.branch||'main',carpeta:(c.carpeta||CARPETA).replace(/^\/+|\/+$/g,'')};
    try{
      const r=await api('',{},c);
      if(!r.ok)return r.status===404?'No encuentro ese repositorio con este token.':`GitHub respondió ${r.status}.`;
      const j=await r.json();
      if(!j.private)return 'Ese repositorio es público. Usa uno privado para tus datos.';
      if(j.permissions&&!j.permissions.push)return 'El token no tiene permiso para escribir en ese repositorio.';
      ls.del('github-ultimo');ls.set('github',{...c,principal:j.default_branch||'main'});
    }catch(e){return e?.gh==='auth'?'GitHub no acepta ese token.':'No se pudo conectar con GitHub.'}
    pintar();sincronizar(true);return '';
  }
  function desconectar(){ls.del('github');ls.del('github-ultimo');estado='';pintar();aviso('Desconectado. Tus cartas siguen en este dispositivo.')}
  return {programar,sincronizar,conectar,desconectar,cfg,delArmario,cuerpo,mezclar,estado:()=>estado,CARPETA};
})();

const vincular=(()=>{
  let flujo=null;
  const enlace=()=>{const c=gh.cfg();return location.origin+location.pathname+'#vincular='+textoB64(JSON.stringify({o:c.owner,r:c.repo,b:c.branch,t:c.token})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
  function leer(t){const m=String(t).match(/#vincular=([A-Za-z0-9_-]+)/);if(!m)return null;try{const j=JSON.parse(b64Texto(m[1].replace(/-/g,'+').replace(/_/g,'/')));return j.o&&j.r&&j.t?{owner:j.o,repo:j.r,branch:j.b||'main',token:j.t}:null}catch{return null}}
  async function mostrar(){
    abrirHoja('Vincular otro dispositivo',`<p>En el otro dispositivo abre esta app y ve a <b>Ajustes → Escanear código</b>.</p><div class="qr" id="qrBox">Generando…</div><p class="nota">El código contiene tu token de GitHub. No lo compartas ni le hagas fotos.</p>`);
    await cargarScript('vendor/qrcode.js');const q=qrcode(0,'M');q.addData(enlace());q.make();$('qrBox').innerHTML=q.createSvgTag({cellSize:6,margin:2,scalable:true});
  }
  function parar(){flujo?.getTracks().forEach(t=>t.stop());flujo=null}
  async function escanear(){
    abrirHoja('Escanear código','<p>Apunta al código que muestra el otro dispositivo. También vale el de la app del armario.</p><video id="qrV" playsinline muted></video><p class="nota" id="qrS" role="status">Abriendo la cámara…</p>',parar);
    try{
      await cargarScript('vendor/jsQR.js');
      flujo=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
      const v=$('qrV');if(!v)return parar();v.srcObject=flujo;await v.play();$('qrS').textContent='Buscando el código…';
      const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});
      while(flujo){
        c.width=Math.min(640,v.videoWidth);c.height=Math.round(v.videoHeight*c.width/v.videoWidth);x.drawImage(v,0,0,c.width,c.height);
        const r=jsQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height),cf=r&&leer(r.data);
        if(cf){parar();$('qrS').textContent='Conectando…';const e=await gh.conectar(cf);if(e)$('qrS').textContent=e;else cerrarHoja();return}
        await espera(150);
      }
    }catch(e){console.error(e);if($('qrS'))$('qrS').textContent='No se pudo usar la cámara. Revisa el permiso en los ajustes del navegador.'}
  }
  async function desdeEnlace(){const c=leer(location.hash);if(!c)return;history.replaceState(null,'',location.pathname+'#ajustes');ir();const e=await gh.conectar(c);if(e)aviso(e)}
  return {mostrar,escanear,desdeEnlace};
})();
