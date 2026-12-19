#!/usr/bin/env node
// Registra il Reel di presentazione (1080×1920) con l'app vera e la converte in MP4 con i suoni veri
// degli strumenti. Uso, dalla radice del repository:
//   node video/registra.js [video/copione.js] [video/out]
// Servono Playwright con Chromium, ffmpeg, python3 con numpy. Vedi video/LEGGIMI.md.
//
// Come funziona: l'app gira dentro palco.html con un motore audio finto che non suona ma annota
// istante, note e strumenti di ogni accordo. Dopo la registrazione colonna.py ricostruisce l'audio
// con gli stessi campioni dell'app (assets/samples e video/campioni) e lo allinea con il lampo verde.
'use strict';
const {chromium}=require('playwright');
const {execFileSync}=require('child_process');
const http=require('http'),fs=require('fs'),path=require('path');

const ROOT=path.resolve(__dirname,'..');
const COP=require(path.resolve(process.argv[2]||path.join(__dirname,'copione.js')));
const OUT=path.resolve(process.argv[3]||path.join(__dirname,'out'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const TIPI={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png',
 '.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.wav':'audio/wav'};

function server(){return new Promise(res=>{
 const s=http.createServer((req,rsp)=>{
  const u=decodeURIComponent(new URL(req.url,'http://x').pathname);
  const f=path.join(ROOT,u);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||!fs.statSync(f).isFile()){rsp.writeHead(404);return rsp.end()}
  rsp.writeHead(200,{'Content-Type':TIPI[path.extname(f).toLowerCase()]||'application/octet-stream'});rsp.end(fs.readFileSync(f));
 });s.listen(0,'127.0.0.1',()=>res(s));
})}

// Il motore audio finto: prende i preset dal motore vero e annota ogni suono nella pagina del palco.
function motoreFinto(){
 const src=fs.readFileSync(path.join(ROOT,'WebVersion/js/audio_engine.js'),'utf8');
 const m=src.match(/this\.PRESETS = (\{[\s\S]*?\n {8}\});/);
 if(!m)throw new Error('non trovo i preset in audio_engine.js');
 return `(function(){
  const PRESETS=${m[1]};
  const light=(v,f,ms,c)=>{if(window.gui&&window.gui.highlight)window.gui.highlight(v,f,ms,c)};
  const snd=o=>{o.t=Date.now();o.channels=window.audioEngine.channels.slice();o.preset=window.audioEngine.currentPreset;try{(parent.__snd=parent.__snd||[]).push(o)}catch(e){}};
  window.audioEngine={
   ready:true,PRESETS,currentPreset:'Clear Mix',channels:PRESETS['Clear Mix'].slice(),
   ctx:{state:'running',currentTime:0,resume:()=>Promise.resolve()},fallbackCtx:null,
   unlockAndLoad(){},forceRecover:()=>Promise.resolve(),stopAll(){},playClick(){},logEvent(){},
   getAudioStatus:()=>'finto',getDebugLog:()=>'',getUserGain:()=>1,setUserGain(){},resetUserMix(){},
   applyPreset(name){if(!PRESETS[name])return;this.currentPreset=name;this.channels=PRESETS[name].slice();window.dispatchEvent(new CustomEvent('cv-channels-changed'))},
   playChord(notes,dur,c){snd({k:'chord',dur,notes:notes.map(n=>({v:n.voiceIdx,f:n.frequency||n.freq,g:1}))});notes.forEach((n,i)=>setTimeout(()=>light(n.voiceIdx,n.frequency||n.freq,300,c),i*30))},
   playChordWithVolumes(notes,vol,dur,c){snd({k:'chord',dur,notes:notes.map(n=>({v:n.voiceIdx,f:n.frequency||n.freq,g:vol&&vol[n.voiceIdx]!=null?vol[n.voiceIdx]:1}))});notes.forEach(n=>light(n.voiceIdx,n.frequency||n.freq,300,c))},
   playPitch(v,f,dur,c){snd({k:'pitch',dur,notes:[{v,f,g:1}]});light(v,f,300,c)},
  };
 })();`;
}

let pagina=null;
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 const raw=path.join(OUT,'raw');fs.rmSync(raw,{recursive:true,force:true});
 const srv=await server(),base='http://127.0.0.1:'+srv.address().port;
 const browser=await chromium.launch();
 const ctx=await browser.newContext({viewport:{width:1080,height:1920},hasTouch:true,recordVideo:{dir:raw,size:{width:1080,height:1920}}});
 const engine=motoreFinto();
 await ctx.route('**/*',r=>{const u=r.request().url();
  if(/fonts\.(googleapis|gstatic)\.com/.test(u))return r.continue();
  if(!u.startsWith(base))return r.abort();                      // niente rete: database, librerie audio, statistiche
  if(u.includes('/js/audio_engine.js'))return r.fulfill({body:engine,contentType:'text/javascript'});
  return r.continue()});
 // Nell'app: memoria di partenza e numeri casuali ripetibili (la stessa domanda a ogni registrazione).
 await ctx.addInitScript(([store,seed])=>{
  if(!location.pathname.startsWith('/WebVersion'))return;
  // Lo schermo intero porterebbe l'app fuori dal palco: qui non serve.
  Element.prototype.requestFullscreen=function(){return Promise.resolve()};Element.prototype.webkitRequestFullscreen=function(){};
  let a=seed>>>0;Math.random=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
  if(sessionStorage.getItem('__seeded'))return;sessionStorage.setItem('__seeded','1');
  localStorage.clear();
  for(const [k,v] of Object.entries(store))localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v));
 },[COP.memoria||{},COP.seme||1]);

 const t0=Date.now();const page=await ctx.newPage();pagina=page;
 const errs=[];page.on('pageerror',e=>{errs.push(e.message);console.error('errore nella pagina:',e.message)});
 await page.goto(base+'/video/palco.html');await page.evaluate(()=>document.fonts.ready);
 const sc=COP.schermo||{w:390,h:844,scala:1.9};
 await page.evaluate(s=>finestra(s.w,s.h,s.scala),sc);
 await page.evaluate(src=>{document.getElementById('app').src=src},'/WebVersion/index.html');
 const frame=await (await page.waitForSelector('#app')).contentFrame();
 await frame.waitForLoadState('load');
 if(COP.nascondi)await frame.addStyleTag({content:COP.nascondi});
 await frame.evaluate(()=>document.fonts.ready);
 // dove sta un elemento, aspettando che smetta di muoversi (telecamera o pagina ancora in movimento)
 const box=async(sel,fermo=true)=>{const l=frame.locator(sel).first();await l.waitFor({state:'visible',timeout:8000});
  let b=await l.boundingBox();for(let i=0;fermo&&i<15;i++){await wait(60);const c=await l.boundingBox();
   const fermo=Math.abs(c.x-b.x)<1&&Math.abs(c.y-b.y)<1;b=c;if(fermo)break}
  return {x:b.x+b.width/2,y:b.y+b.height/2,b}};
 // ogni scritta che compare, con l'istante: serve a controllare che si legga in tempo (leggibilita.py)
 let tZero=null;const testi=[];const scritta=(tipo,t)=>testi.push([tZero==null?0:(Date.now()-tZero)/1000,tipo,t]);
 const h={page,frame,wait,box,
  cap:(t,s,now)=>{scritta('titolo',[t,s].filter(Boolean).join(' / '));return page.evaluate(([t,s,n])=>cap(t,s,n),[t,s||'',!!now])},
  say:(t,now)=>{scritta('pillola',t||'');return page.evaluate(([t,n])=>say(t,n),[t,!!now])},
  big:t=>page.evaluate(t=>big(t),t),
  camera:(top,ms,s)=>page.evaluate(([t,m,s])=>camera(t,m,s),[top,ms,s]),
  nodot:()=>page.evaluate(()=>nodot()),
  dot:async sel=>{const p=await box(sel);await page.evaluate(([x,y])=>dot(x,y,true),[p.x,p.y])},
  outro:(cards,cta,logo)=>{scritta('finale',[...(cards||[]).map(c=>[c.n,c.t,c.s].filter(Boolean).join(' ')),cta||''].filter(Boolean).join(' / '));
   return page.evaluate(([c,t,l])=>outro(c,t,l),[cards,cta,logo])},
  mark:null,
 };
 if(COP.prepara)await COP.prepara(h);                             // prima del lampo: non entra nel video
 await wait(500);
 await page.evaluate(()=>{window.__snd=[]});
 await page.evaluate(()=>flash());const tStart=(Date.now()-t0)/1000;const LEAD=.45;
 tZero=t0+(tStart+LEAD)*1000;
 const ev=[];const mark=k=>ev.push([(Date.now()-t0)/1000-tStart-LEAD,k]);h.mark=mark;
 // un tocco "vero": il dito arriva, preme (cerchio pieno + onda), rilascia
 h.tap=async(sel,o={})=>{const {hold=140,after=420,glide=380}=o;
  let p=await box(sel,false);await page.evaluate(([x,y])=>dot(x,y,true),[p.x,p.y]);await wait(glide);
  const q=await box(sel);if(Math.abs(q.x-p.x)>2||Math.abs(q.y-p.y)>2){p=q;await page.evaluate(([x,y])=>dot(x,y,false),[p.x,p.y])}
  await page.mouse.move(p.x,p.y);await page.mouse.down();await page.evaluate(()=>press());mark('tap');await wait(hold);
  await page.mouse.up();await page.evaluate(()=>release());await wait(after)};
 h.at=()=>(Date.now()-t0)/1000-tStart-LEAD;                       // istante attuale nel video
 // un suono che non viene dall'app (per le grafiche): note MIDI per voce, strumento dei campioni dell'app
 // notes=[{v,m,g}]  o={k:'chord'|'pitch', dur (s), inst:'piano' oppure un elenco per voce}
 h.suona=(notes,o={})=>page.evaluate(([ns,o])=>{const f=m=>440*Math.pow(2,(m-69)/12);
  const ch=Array.isArray(o.inst)?o.inst:Array(7).fill(o.inst||'piano');
  (window.__snd=window.__snd||[]).push({k:o.k||'chord',dur:o.dur||.9,notes:ns.map(n=>({v:n.v,f:f(n.m),g:n.g==null?1:n.g})),t:Date.now(),channels:ch,preset:o.preset||null})},[notes,o]);

 await COP.gira(h);
 const tEnd=(Date.now()-t0)/1000;
 const snd=await page.evaluate(()=>window.__snd||[]);
 const video=page.video();await ctx.close();await browser.close();srv.close();
 const webm=await video.path();
 // il lampo verde: da lì in poi immagini e suoni sono allineati
 const px=execFileSync('ffmpeg',['-loglevel','error','-i',webm,'-vf','fps=60,crop=8:8:3:3,scale=1:1','-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:1<<27});
 let fi=-1;for(let i=0;i<px.length/3;i++){const r=px[3*i],g=px[3*i+1],b=px[3*i+2];if(g>180&&r<120&&b<120){fi=i;break}}
 if(fi<0)throw new Error('lampo di sincronizzazione non trovato');
 const vStart=fi/60+LEAD,dur=tEnd-tStart-LEAD;
 const suoni=snd.map(s=>({...s,t:(s.t-t0)/1000-tStart-LEAD})).filter(s=>s.t>=0);
 const evf=path.join(OUT,'eventi.json');
 fs.writeFileSync(evf,JSON.stringify({durata:dur,tocchi:ev.filter(e=>e[0]>=0),suoni,musica:h.musica||COP.musica||null,testi:testi.map(([t,k,x])=>[Math.max(0,t),k,x])},null,1));
 const wav=path.join(OUT,'colonna.wav');
 execFileSync('python3',[path.join(__dirname,'colonna.py'),evf,wav],{stdio:'inherit'});
 const mp4=path.join(OUT,COP.uscita||'reel.mp4');
 execFileSync('ffmpeg',['-y','-loglevel','error','-ss',vStart.toFixed(3),'-t',dur.toFixed(3),'-i',webm,'-i',wav,'-map','0:v','-map','1:a',
  '-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','slow','-crf','18','-profile:v','high','-c:a','aac','-b:a','192k','-ar','48000',
  '-shortest','-movflags','+faststart',mp4]);
 execFileSync('ffmpeg',['-y','-loglevel','error','-ss',String(COP.copertina||0.05),'-i',mp4,'-frames:v','1',path.join(OUT,'copertina.jpg')]);
 console.log('video:',mp4,'| durata',dur.toFixed(1),'s | suoni',suoni.length,'| errori nella pagina:',errs.length?errs:'nessuno');
})().catch(async e=>{console.error('errore:',e.message);
 if(pagina)try{await pagina.screenshot({path:path.join(OUT,'errore.png')});console.error('schermata:',path.join(OUT,'errore.png'))}catch(e2){}
 process.exit(1)});
