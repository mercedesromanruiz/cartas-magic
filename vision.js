'use strict';
/* Encuentra la carta dentro de la imagen y la endereza, esté cerca, lejos o algo girada. */
const vision=(()=>{
  const PROP=63/88,LADO=360;
  const trabajo=document.createElement('canvas');
  // Intensidad de los bordes verticales y horizontales, con los tres canales de color para no perder bordes de brillo parecido
  function bordes(img){
    const e=LADO/Math.max(img.width||img.videoWidth,img.height||img.videoHeight),w=Math.round((img.videoWidth||img.width)*e),h=Math.round((img.videoHeight||img.height)*e);
    trabajo.width=w;trabajo.height=h;const k=trabajo.getContext('2d',{willReadFrequently:true});k.imageSmoothingQuality='high';k.drawImage(img,0,0,w,h);
    const p=k.getImageData(0,0,w,h).data,V=new Float32Array(w*h),H=new Float32Array(w*h);
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
      const i=y*w+x;let v=0,z=0;
      for(let c=0;c<3;c++){
        const q=(dx,dy)=>p[(i+dy*w+dx)*4+c],a=q(-1,-1),b=q(1,-1),d=q(-1,1),f=q(1,1);
        v=Math.max(v,Math.abs(b+2*q(1,0)+f-a-2*q(-1,0)-d));z=Math.max(z,Math.abs(d+2*q(0,1)+f-a-2*q(0,-1)-b));
      }
      // Solo cuenta la dirección dominante; el tope evita que un borde corto y fuerte gane a uno largo y suave
      if(v>=z*.8&&v>24)V[i]=Math.min(1,v/90);
      if(z>=v*.8&&z>24)H[i]=Math.min(1,z/90);
    }
    return {V,H,w,h};
  }
  const PEND=Array.from({length:25},(_,i)=>(i-12)*.018);
  // Rectas casi verticales (o casi horizontales) con más borde debajo: pos = a + t·(otro eje − centro)
  function rectas(G,w,h,vertical){
    const n=vertical?w:h,m=vertical?h:w,c=m/2,ac=new Float32Array(PEND.length*n);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const g=G[y*w+x];if(!g)continue;const s=vertical?x:y,o=(vertical?y:x)-c;
      for(let t=0;t<PEND.length;t++){const a=Math.round(s-PEND[t]*o);if(a>=0&&a<n)ac[t*n+a]+=g}
    }
    const out=[],l=[];for(let i=0;i<ac.length;i++)if(ac[i]>m*.12)l.push(i);
    l.sort((a,b)=>ac[b]-ac[a]);
    for(const i of l){const t=PEND[i/n|0],a=i%n;if(out.every(r=>Math.abs(r.a-a)>3||Math.abs(r.t-t)>.045))out.push({a,t});if(out.length>=26)break}
    return out;
  }
  function apoyo(G,w,h,x0,y0,x1,y1,vertical){
    const N=36;let s=0,ll=0;
    for(let i=0;i<N;i++){
      const f=.05+.9*i/(N-1),x=x0+(x1-x0)*f,y=y0+(y1-y0)*f;let m=0;
      for(let d=-1;d<=1;d++){const X=Math.round(x+(vertical?d:0)),Y=Math.round(y+(vertical?0:d));if(X>=0&&Y>=0&&X<w&&Y<h)m=Math.max(m,G[Y*w+X])}
      if(m>0){s+=.5+.5*m;ll++}
    }
    return ll/N<.45?0:s/N;
  }
  // Devuelve hasta cinco cuadriláteros [si, sd, id, ii] en fracciones de la imagen, del más al menos probable
  function buscar(img){
    const {V,H,w,h}=bordes(img),vs=rectas(V,w,h,true).sort((a,b)=>a.a-b.a),hs=rectas(H,w,h,false).sort((a,b)=>a.a-b.a),cs=[];
    const cruce=(v,z)=>{const y=(z.a+z.t*(v.a-v.t*h/2-w/2))/(1-z.t*v.t);return [v.a+v.t*(y-h/2),y]};
    for(let i=0;i<vs.length;i++)for(let j=i+1;j<vs.length;j++){
      const L=vs[i],R=vs[j],an=R.a-L.a;if(an<w*.2||an<50||Math.abs(L.t-R.t)>.075)continue;
      for(let k=0;k<hs.length;k++)for(let m=k+1;m<hs.length;m++){
        const T=hs[k],B=hs[m],al=B.a-T.a,r=an/al;
        if(r<PROP*.9||r>PROP*1.1||Math.abs(T.t-B.t)>.075||Math.abs(L.t+R.t+T.t+B.t)>.13)continue;
        const q=[cruce(L,T),cruce(R,T),cruce(R,B),cruce(L,B)];
        if(q.some(([x,y])=>x<-w*.03||y<-h*.03||x>w*1.03||y>h*1.03))continue;
        const s=[apoyo(V,w,h,...q[0],...q[3],true),apoyo(V,w,h,...q[1],...q[2],true),apoyo(H,w,h,...q[0],...q[1],false),apoyo(H,w,h,...q[3],...q[2],false)],mn=Math.min(...s);
        if(!mn)continue;
        // Entre el borde de la carta y su marco interior, se prefiere el de fuera
        cs.push({q,v:(s[0]+s[1]+s[2]+s[3])/4*.7+mn*.3+.55*(an*al)/(w*h)-Math.abs(r/PROP-1)*1.5});
      }
    }
    cs.sort((a,b)=>b.v-a.v);const out=[];
    for(const c of cs){if(out.every(o=>c.q.some((p,i)=>Math.hypot(p[0]-o[i][0],p[1]-o[i][1])>w*.02)))out.push(c.q);if(out.length>=5)break}
    return out.map(q=>q.map(([x,y])=>[x/w,y/h]));
  }
  // Agranda (o reduce) un cuadrilátero respecto a sus propios lados
  function ampliar(q,iz,ar,de,ab){
    const P=(u,v)=>[0,1].map(k=>(1-u)*(1-v)*q[0][k]+u*(1-v)*q[1][k]+u*v*q[2][k]+(1-u)*v*q[3][k]);
    return [P(-iz,-ar),P(1+de,-ar),P(1+de,1+ab),P(-iz,1+ab)];
  }
  // Endereza el cuadrilátero a un lienzo de 888 × 1240
  function enderezar(img,q,A=888,B=1240){
    const W=img.width,H=img.height,p=q.map(([x,y])=>[x*W,y*H]);
    const x0=Math.max(0,Math.floor(Math.min(...p.map(a=>a[0])))-2),y0=Math.max(0,Math.floor(Math.min(...p.map(a=>a[1])))-2),x1=Math.min(W,Math.ceil(Math.max(...p.map(a=>a[0])))+2),y1=Math.min(H,Math.ceil(Math.max(...p.map(a=>a[1])))+2);
    const w=x1-x0,h=y1-y0,s=new Uint32Array(1),src=img.getContext('2d',{willReadFrequently:true}).getImageData(x0,y0,w,h).data;
    const [a,b,c,d]=p.map(v=>[v[0]-x0,v[1]-y0]);
    const dx1=b[0]-c[0],dy1=b[1]-c[1],dx2=d[0]-c[0],dy2=d[1]-c[1],sx=a[0]-b[0]+c[0]-d[0],sy=a[1]-b[1]+c[1]-d[1],det=dx1*dy2-dx2*dy1;
    const g=(sx*dy2-dx2*sy)/det,k=(dx1*sy-sx*dy1)/det;
    const m=[b[0]-a[0]+g*b[0],d[0]-a[0]+k*d[0],a[0],b[1]-a[1]+g*b[1],d[1]-a[1]+k*d[1],a[1]];
    const o=document.createElement('canvas');o.width=A;o.height=B;const ct=o.getContext('2d',{willReadFrequently:true}),im=ct.createImageData(A,B),D=im.data;
    for(let y=0,i=0;y<B;y++){const v=y/B;for(let x=0;x<A;x++,i+=4){
      const u=x/A,z=g*u+k*v+1,X=(m[0]*u+m[1]*v+m[2])/z,Y=(m[3]*u+m[4]*v+m[5])/z,xi=X|0,yi=Y|0;
      D[i+3]=255;if(X<0||Y<0||xi>=w-1||yi>=h-1)continue;
      const fx=X-xi,fy=Y-yi,j=(yi*w+xi)*4,w4=w*4;
      for(let n=0;n<3;n++)D[i+n]=(src[j+n]*(1-fx)+src[j+4+n]*fx)*(1-fy)+(src[j+w4+n]*(1-fx)+src[j+w4+4+n]*fx)*fy;
    }}
    ct.putImageData(im,0,0);return o;
  }
  function girar180(c){const o=document.createElement('canvas');o.width=c.width;o.height=c.height;const k=o.getContext('2d',{willReadFrequently:true});k.translate(c.width,c.height);k.rotate(Math.PI);k.drawImage(c,0,0);return o}
  return {buscar,ampliar,enderezar,girar180};
})();

/* Lista local de nombres en inglés y español: permite reconocer un título aunque se haya leído mal alguna letra */
const crearNombres=archivo=>{
  let carga=null;
  const comp=s=>plano(s).replace(/ /g,'');
  function listo(){
    return carga??=fetch(archivo).then(r=>{if(!r.ok)throw new Error(archivo+' '+r.status);return r.json()}).then(fs=>{
      const t=[],en=[],idi=[],ix=new Map;
      for(const f of fs)f.forEach((n,i)=>{const c=comp(n);if(!c)return;const id=t.length;t.push(c);en.push(f[0]);idi.push(i?'es':f.length>1?'en':'');
        for(let j=0;j<c.length-1;j++){const b=c.slice(j,j+2);let a=ix.get(b);if(!a)ix.set(b,a=[]);if(a.at(-1)!==id)a.push(id)}});
      return {t,en,idi,ix,n:new Uint8Array(t.length)};
    }).catch(e=>{console.error(e);carga=null;return null});
  }
  function puntuar(D,q){
    const n=D.n.fill(0),bs=new Set;for(let j=0;j<q.length-1;j++)bs.add(q.slice(j,j+2));
    for(const b of bs)for(const id of D.ix.get(b)||[])n[id]++;
    const c=[];for(let i=0;i<n.length;i++)if(n[i]>=2||n[i]===bs.size){const s=2*n[i]/(bs.size+D.t[i].length-1);if(s>.5)c.push([i,s])}
    return c.sort((a,b)=>b[1]-a[1]).slice(0,25).map(([i])=>({i,s:parecido(q,D.t[i])}));
  }
  // {en, idioma, s: parecido de 0 a 1, dudoso: hay otra carta casi igual de parecida}
  async function mejor(texto){
    const D=await listo();if(!D)return null;
    const p=plano(texto).split(' ').filter(Boolean),vs=[[p.join(''),0]];
    if(p.length>1){vs.push([p.slice(1).join(''),.03],[p.slice(0,-1).join(''),.03]);if(p.length>2)vs.push([p.slice(1,-1).join(''),.06])}
    const m=new Map;
    for(const [q,menos] of vs)if(q.length>=(menos?6:3))for(const {i,s} of puntuar(D,q)){const v=s-menos,a=m.get(D.en[i]);if(!a||v>a.s)m.set(D.en[i],{en:D.en[i],idioma:D.idi[i],s:v})}
    const o=[...m.values()].sort((a,b)=>b.s-a.s);if(!o.length)return null;
    // Con tan pocas letras, un parecido parcial es casualidad
    if(p.join('').length<6&&o[0].s<.99&&!(p.join('').length>3&&o[0].s>=.85))return null;
    return {...o[0],dudoso:o[0].s<.99&&!!o[1]&&o[0].s-o[1].s<.06};
  }
  // Todos los nombres de una carta a partir del inglés
  async function de(en){const D=await listo();return D?D.t.filter((_,i)=>D.en[i]===en):[]}
  return {listo,mejor,de};
};
const nombres=crearNombres('nombres.json'),fichas=crearNombres('fichas.json');
