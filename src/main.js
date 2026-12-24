import * as T from 'three/webgpu'
import {Q,choices,choice,tier,choose,params,governor} from './quality.js'
import {clock,focal,FOV,NEAR,FAR,focus as lensFocus,dome,particles,waterPass,surgeAt} from './water.js'
import {reef,sand,benthos,gardens,sandHeight,openRadius} from './scenery.js'
import {Species,names as fishNames} from './fish.js'
import * as gpu from './gpu.js'
import {GPUFeatureName} from 'three/src/renderers/webgpu/utils/WebGPUConstants.js'
import {Sound} from './sound.js'
import {Critter} from './critters.js'
import {Floor,FIRST,critterNames} from './crawl.js'
import {Ocean,counts} from './swim.js'
const names=[...fishNames,...critterNames]
const $=s=>document.querySelector(s),canvas=$('canvas'),panel=$('aside'),focus=$('#focus'),tip=$('#tip'),msg=$('#msg')
const paths={controls:"M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z",book:'M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21',play:'M8 5V19M16 5V19',resume:'M6 4L20 12L6 20Z',close:'M6 6L18 18M6 18L18 6',sound:'M11 4L5 9H2V15H5L11 20ZM16 10L21 15M21 10L16 15',quality:'M3 7H12M18 7H21M3 17H6M12 17H21M15 4V10M9 14V20',on:'M11 4L5 9H2V15H5L11 20ZM15 8Q19 12 15 16M18 5Q25 12 18 19',full:'M4 9V4H9M15 4H20V9M4 15V20H9M15 20H20V15',home:'M12 2V6M12 18V22M2 12H6M18 12H22M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M13 12A1 1 0 1 1 11 12A1 1 0 1 1 13 12'}
const icon=k=>'<svg viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
for(let b of document.querySelectorAll('button[id]:not(#focus):not(#mute):not(#gpu)')){b.innerHTML=icon(b.id)+b.innerHTML;b.setAttribute('aria-label',b.title||b.textContent)}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(FOV,1,NEAR,FAR),V=T.Vector3
let renderer,W,H,selected=null,paused=false,t=0,drag,ocean,bottom,everyone=[],rocks=[],species=[],drawWater,moveDome
function resize(){
 W=innerWidth;H=innerHeight;camera.aspect=W/H
 renderer.setPixelRatio(Math.min(devicePixelRatio,Q.dpr,Math.sqrt(Q.pixels/W/H))*governor.scale);renderer.setSize(W,H);stale=true
}
let stale=true
const shown={p:new T.Vector3(),q:new T.Quaternion(),f:0}
let chaseAngle=0,orbit=0,lift=.14,dolly=1,catchup=0
function follow(dt){
 const {p,size,forward:d}=selected
 const heading=Math.atan2(-d.x,-d.z)
 const small=selected.critter,look=p.clone().addScaledVector(d,.1*size)
 if(small)look.copy(p).y+=selected.middle*size
 let wanted=heading+selected.flank*(1.01+.25*Math.sin(t*.46+selected.phase))
 if(small&&selected.open!==undefined&&selected.kind!=='walk'&&selected.kind!=='side')wanted=selected.open+.3*Math.sin(t*.2+selected.phase)
 // Beside a rock, film from the open side instead of through the stone.
 if(!small)for(const [x,y,z,s] of rocks)if(p.y<y+.35&&Math.hypot(p.x-x,p.z-z)<2.9*s){
 const open=Math.atan2(p.x-x,p.z-z);wanted=open+clamp(Math.atan2(Math.sin(wanted-open),Math.cos(wanted-open)),-.6,.6)
 }
 const delta=Math.atan2(Math.sin(wanted-chaseAngle),Math.cos(wanted-chaseAngle))
 chaseAngle+=clamp(delta*(1-Math.exp(-dt*3.1)),-.95*dt,.95*dt)
 const angle=chaseAngle+orbit
 let dist=clamp(size*focal/Math.min(.39*camera.aspect,.72),small?.55:1.3,5.5)*(small?1.08:1)*dolly
 const offset=new V(Math.sin(angle)*Math.cos(lift),Math.sin(lift),Math.cos(angle)*Math.cos(lift))
 target.copy(small?look:p).addScaledVector(offset,dist)
 target.y=clamp(target.y,sandHeight(target.x,target.z)+(small?.16:.32),5)
 if(!small)for(const [x,y,z,s] of rocks){const dx=target.x-x,dz=target.z-z,distance=Math.hypot(dx,dz)||.01,edge=2.05*s;if(distance<edge&&target.y<y+1.5*s){if(p.y<y+.35){target.x=x+dx/distance*edge;target.z=z+dz/distance*edge}else target.y=y+1.5*s-(distance>1.2*s?(distance-1.2*s)*1.4:0)}}
 target.x=clamp(target.x,-12.6,12.6);target.z=clamp(target.z,-9.5,12.6)
 catchup+=dt
 camera.position.lerp(target,1-Math.exp(-dt*(catchup<.5?5:10)))
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(camera.position,look,up))
 camera.quaternion.slerp(q,1-Math.exp(-dt*14))
}
// Focus on the followed fish, otherwise on whatever swims near the middle.
function autofocus(dt){
 let goal=7.5
 if(selected)goal=selected.p.distanceTo(camera.position)
 else{
 let best=.16;const v=new V()
 for(const f of everyone){
 if(f.id>31&&f.kind!=='cruise')continue
 v.copy(f.p).applyMatrix4(camera.matrixWorldInverse)
 if(v.z>-1.2||v.z<-14||f.size<.45)continue
 const off=Math.hypot(v.x,v.y)/-v.z-f.size/-v.z*.5+(f===lastFocus?-.05:0)
 if(off<best){best=off;goal=-v.z;lastFocus=f}
 }}
 lensFocus.value+=(goal-lensFocus.value)*(1-Math.exp(-dt*(selected?6:1.8)))
}
let lastFocus=null
const frustum=new T.Frustum(),matrix=new T.Matrix4(),lastEye=new V(),line=new T.Line3(),near=new V(),looking=new V()
function covered(f){
 if(f===selected)return false
 if(f.range<f.size*.5)return true
 if(!selected)return false
 line.set(camera.position,selected.p);line.closestPointToPoint(f.p,true,near)
 return near.distanceTo(f.p)<f.size*.32&&near.distanceTo(selected.p)>.1
}
function render(now){
 const real=last?Math.max(0,(now-last)*.001):0,dt=Math.min(real,.12);last=now
 if(governor.tick(real))resize()
 if(!paused)t+=dt*.73
 clock.value=t
 // A resumed or teleported camera is not a charging predator.
 const jump=camera.position.distanceTo(lastEye),pace=dt&&jump<1?jump/dt:0;lastEye.copy(camera.position)
 if(!paused)ocean.step(dt*.73,{eye:camera.position,eyeSpeed:selected?0:pace,look:camera.getWorldDirection(looking),selected})
 if(!paused)bottom.step(dt*.73,{eye:camera.position,selected})
 if(sound&&mix.on)sound.follow(paused?0:pace,clamp((camera.position.y+1)/5,0,1))
 move(dt)
 // A diver never hangs quite still: drift with the surge and roll a little.
 // Applied for drawing only, so it never accumulates in the controls.
 const s=now*.001;swayAmount+=((paused||calm.matches?0:selected?.45:1)-swayAmount)*(1-Math.exp(-dt*2))
 const k=swayAmount,rest=camera.quaternion.clone(),still=camera.position.clone()
 camera.rotateX(k*(Math.sin(s*.62)*.0105+Math.sin(s*1.31+2)*.0035));camera.rotateY(k*(Math.sin(s*.43+1)*.014+Math.sin(s*1.07)*.004));camera.rotateZ(k*Math.sin(s*.51+.6)*.0085)
 camera.position.x+=k*Math.sin(s*.47)*.07;camera.position.y+=k*(Math.sin(s*.71+1)*.055+Math.sin(s*1.6)*.012);camera.position.z+=k*Math.cos(s*.39)*.05
 camera.updateMatrixWorld();autofocus(dt);moveDome(camera)
 // Paused with a resting camera: the picture on screen is already right.
 const same=paused&&!stale&&shown.p.distanceTo(camera.position)<1e-4&&1-Math.abs(shown.q.dot(camera.quaternion))<1e-9&&Math.abs(shown.f-lensFocus.value)<2e-3
 if(!same){
 stale=!paused;shown.p.copy(camera.position);shown.q.copy(camera.quaternion);shown.f=lensFocus.value
 frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
 for(const k of species)k.fill(k.fish,camera,frustum.planes,covered)
 drawWater()
 }
 camera.quaternion.copy(rest);camera.position.copy(still)
}
let last=0,swayAmount=0
const calm=matchMedia('(prefers-reduced-motion: reduce)')
function track(f){
 if(f){
 const view=camera.position.clone().sub(f.p)
 const heading=Math.atan2(-f.forward.x,-f.forward.z)
 chaseAngle=Math.atan2(view.x,view.z)
 f.flank=Math.sin(chaseAngle-heading)<0?-1:1
 orbit=0;lift=f.critter&&f.home&&!['cruise','school','drift','hang'].includes(f.kind)?.42:.14;dolly=1;catchup=0
 }
 selected=f;stale=true;if(f&&sound&&mix.on)sound.bubbles(audio.currentTime+.02,5,0,.9)
 panel.hidden=true;focus.style.display=f?'flex':'none';tip.hidden=true
 if(f)focus.innerHTML=names[f.id]+icon('close')
 wheel=0
}
$('#book').onclick=()=>{panel.hidden=false;tip.hidden=true}
$('#close').onclick=()=>panel.hidden=true
focus.onclick=()=>track(null);$('#home').onclick=reset
for(const [key,label] of choices){
 const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-pressed',String(key===choice));if(key==='auto')b.title='端末に合わせて調整';b.onclick=()=>choose(key);$('#tiers').append(b)
}
$('#now').textContent=choice==='auto'?'自動（現在: '+choices.find(c=>c[0]===tier)[1]+'）':''
// One small panel at a time.
const drawers={controls:'#pad',quality:'#levels',sound:'#mixer',gpu:'#gpus'}
function toggle(id){for(const k in drawers){const e=$(drawers[k]);e.hidden=k!==id||!e.hidden;$('#'+k).setAttribute('aria-expanded',String(!e.hidden))}return !$(drawers[id]).hidden}
$('#quality').onclick=()=>toggle('quality')
$('#play').onclick=()=>{paused=!paused;if(audio)applySound();let b=$('#play');b.innerHTML=icon(paused?'resume':'play');b.title=paused?'再生':'一時停止';b.setAttribute('aria-label',b.title)}
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
// Sound starts from a click or key, as browsers require. The choice is kept.
const mix={on:false,music:.7,water:.7}
try{Object.assign(mix,JSON.parse(localStorage.getItem('pelagia-sound')))}catch{}
let sound,audio
function applySound(){
 if(mix.on&&!audio){
 try{audio=new AudioContext();sound=new Sound(audio)}catch(e){console.warn(e);mix.on=false;return}
 setInterval(()=>{if(audio.state==='running')sound.fill(audio.currentTime+2)},400);sound.fill(audio.currentTime+2)
 }
 if(audio){
 const t=audio.currentTime
 if(mix.on&&!document.hidden)audio.resume()
 sound.master.gain.setTargetAtTime(mix.on?1:0,t,.25);sound.music.gain.setTargetAtTime(mix.music**1.6*1.4,t,.1);sound.water.gain.setTargetAtTime(mix.water**1.6*1.4*(paused?.25:1),t,.2)
 clearTimeout(applySound.rest);if(!mix.on||document.hidden)applySound.rest=setTimeout(()=>audio.suspend(),document.hidden?0:1500)
 }
 $('#sound').innerHTML=icon(mix.on?'on':'sound');$('#mute').textContent=mix.on?'オン':'オフ';$('#mute').setAttribute('aria-pressed',String(mix.on))
}
function keepSound(){applySound();try{localStorage.setItem('pelagia-sound',JSON.stringify(mix))}catch{}}
$('#sound').onclick=()=>{
 if(toggle('sound')&&!mix.on){mix.on=true;keepSound()}
}
$('#mute').onclick=()=>{mix.on=!mix.on;keepSound()}
for(const k of ['music','water']){const e=$('#vol-'+k);e.value=mix[k]*100;e.oninput=()=>{mix[k]=e.value/100;mix.on=true;keepSound()}}
$('#mute').textContent=mix.on?'オン':'オフ';$('#mute').setAttribute('aria-pressed',String(mix.on))
if(mix.on){const wake=()=>{removeEventListener('pointerup',wake,true);removeEventListener('keydown',wake,true);applySound()};addEventListener('pointerup',wake,true);addEventListener('keydown',wake,true)}
document.addEventListener('visibilitychange',()=>{if(audio)applySound()})
const heard=new V()
// Which side something is on, and how loud it is from here.
function hear(f,power){
 if(!mix.on||!sound)return
 heard.copy(f.p).applyMatrix4(camera.matrixWorldInverse);const d=heard.length()
 sound.whoosh(heard.x/Math.max(d,.5),power*f.size/(.4+d*d*.22),f.size)
}
// Picking: intersect the view ray with each fish as an ellipsoid.
const ray=new T.Raycaster(),turnBack=new T.Quaternion(),o=new V(),d=new V(),shape=new V()
function hit(e){
 ray.setFromCamera(new T.Vector2(e.clientX/W*2-1,1-e.clientY/H*2),camera)
 let best=Infinity,found
 if(!ocean)return
 for(const f of everyone){
 if(covered(f))continue
 turnBack.copy(f.q).invert();const slack=1+f.range*.012/f.size
 const own=species[f.id]
 o.copy(ray.ray.origin).sub(f.p).applyQuaternion(turnBack)
 if(f.critter){shape.copy(own.half).addScalar(.03);o.addScaledVector(own.centre,-f.size)}else shape.set(.47,.4*own.model.ratio,.14)
 shape.multiplyScalar(f.size*slack);o.divide(shape);d.copy(ray.ray.direction).applyQuaternion(turnBack).divide(shape)
 const a=d.dot(d),b=o.dot(d),q=b*b-a*(o.dot(o)-1);if(q<0)continue
 const k=(-b-Math.sqrt(q))/a;if(k>0&&k<best){best=k;found=f}
 }
 return found
}
const keys=new Set(),held=new Map(),eye=new V(),target=new V(),up=new V(0,1,0)
let yaw=0,pitch=0,wheel=0
const clamp=T.MathUtils.clamp
function reset(){
 track(null);eye.set(0,0,0);yaw=pitch=wheel=0;keys.clear();held.clear()
}
function move(dt){
 const down=k=>Number(keys.has(k)||[...held.values()].includes(k))
 const x=down('KeyD')-down('KeyA'),y=down('KeyE')-down('KeyQ'),z=down('KeyS')-down('KeyW')
 const h=down('ArrowLeft')-down('ArrowRight'),v=down('ArrowUp')-down('ArrowDown')
 if(x||y||z||h||v||wheel){
 if(selected)track(null)
 tip.hidden=true
 }
 yaw+=h*dt*1.25;pitch=clamp(pitch+v*dt,-1.25,1.25)
 const turn=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'))
 let step=wheel*(1-Math.exp(-dt*11));wheel-=step;if(Math.abs(wheel)<.001)wheel=0
 const speed=dt*(down('ShiftLeft')||down('ShiftRight')?5:2.35)
 eye.add(new V(x,0,z).clampLength(0,1).multiplyScalar(speed).addScaledVector(new V(0,0,1),step).applyQuaternion(turn))
 eye.y+=y*speed;eye.clamp(new V(-9,-4.9,-10),new V(9,4,10))
 // Low down, slide around the rocks instead of through them.
 for(const [x,y,z,s] of rocks){const dx=eye.x-x,dz=eye.z-z,d=Math.hypot(dx,dz)||.01,edge=2*s;if(eye.y<y+.5&&d<edge){eye.x=x+dx/d*edge;eye.z=z+dz/d*edge}}
 target.copy(eye)
 if(selected){follow(dt)}
 else{
 camera.position.lerp(target,1-Math.exp(-dt*15))
 camera.quaternion.slerp(turn,1-Math.exp(-dt*15))
 }
 camera.zoom=Math.max(1,camera.aspect/1.95)
 camera.updateProjectionMatrix()
}
for(const [label,index] of [['イソギンチャク',0],['海藻の茂み',1]]){
 const b=document.createElement('button');b.textContent=label
 b.onclick=()=>{
 reset();const [x,y,z]=gardens[index]
 eye.set(x+(index?1.35:-.28),y+1.24,z+(index?2.95:2.25))
 pitch=-.34;yaw=index?.28:-.06;pad.hidden=true;controls.setAttribute('aria-expanded','false')
 }
 $('#sites').append(b)
}
{
 const b=document.createElement('button');b.textContent='海底の生きもの'
 b.onclick=()=>{reset();eye.set(.2,-4.35,-1.6);pitch=-.13;yaw=.3;pad.hidden=true;controls.setAttribute('aria-expanded','false')}
 $('#sites').append(b)
}
const pad=$('#pad'),controls=$('#controls')
controls.onclick=()=>toggle('controls')
for(let b of pad.querySelectorAll('button')){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.key)}
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>held.delete(e.pointerId)
}
canvas.onpointerdown=e=>{
 if(!panel.hidden){panel.hidden=true;return}
 if(drag)return
 drag={x:e.clientX,y:e.clientY,id:e.pointerId,yaw,pitch,orbit,lift,moved:false}
 canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 tip.hidden=true
 if(drag){
 if(e.pointerId!==drag.id)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<4)return
 drag.moved=true
 if(selected){orbit=drag.orbit-dx*3/H;lift=clamp(drag.lift+dy*2/H,-.78,.85);return}
 // Grab the scene: it follows the pointer, as it does when orbiting a fish.
 yaw=drag.yaw+dx*2.7/H;pitch=clamp(drag.pitch+dy*2.2/H,-1.25,1.25)
 canvas.style.cursor='grabbing';return}
 let f=hit(e);canvas.style.cursor=f?'pointer':'grab'
 if(f&&!selected&&panel.hidden){tip.hidden=false;tip.textContent=names[f.id];tip.style.left=Math.min(W-tip.offsetWidth-8,e.clientX+16)+'px';tip.style.top=e.clientY-38+'px'}
}
canvas.onpointerup=e=>{if(drag?.id!==e.pointerId)return;if(!drag.moved)track(hit(e));drag=null;canvas.style.cursor='grab'}
canvas.onpointercancel=e=>{if(drag?.id===e.pointerId)drag=null}
canvas.onwheel=e=>{e.preventDefault();if(selected){dolly=clamp(dolly*Math.exp(e.deltaY*.001),.62,1.85);return}wheel=clamp(wheel+e.deltaY*(e.deltaMode?.28:.007),-4,4)}
window.onkeydown=e=>{
 if(e.key==='Escape'){if(!panel.hidden)panel.hidden=true;else if(selected)track(null);else reset()}
 if(e.code==='KeyR')reset()
 if(!panel.hidden)return
 if(/^(Key[WASDQE]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code)){e.preventDefault();keys.add(e.code)}
 if(e.code==='Space'&&e.target===document.body&&!e.repeat)$('#play').click()
}
window.onkeyup=e=>keys.delete(e.code)
window.onblur=()=>{keys.clear();held.clear();drag=null;wheel=0}
// Keep the chosen quality when dropping to a simpler backend.
function fallback(mode){
 const url=new URL(location.href);url.searchParams.delete('buffer');url.searchParams.delete('gl');url.searchParams.set(mode,'')
 location.replace(url)
}
const features=Object.values(GPUFeatureName)
// The label at the bottom right, and the list behind it.
function showHardware(about){
 const b=$('#gpu');b.textContent=about.api+' · '+about.name;b.hidden=false
 b.onclick=async()=>{
 if(!toggle('gpu'))return
 const box=$('#adapters');box.textContent='調べています…'
 const list=await gpu.choices(about);box.textContent=''
 for(const o of list){
 const e=document.createElement('button'),api=document.createElement('small');api.textContent=o.api;e.append(api,o.name+(o.note?'（'+o.note+'）':''));e.setAttribute('aria-pressed',String(o.current))
 e.onclick=()=>o.current?toggle('gpu'):gpu.choose(o.wish);box.append(e)
 }
 const chips=list.filter(o=>o.api==='WebGPU'&&!/CPU/.test(o.name)).length
 $('#gpunote').textContent=chips>1?'選ぶと再読み込みします。':/Windows/.test(navigator.userAgent)&&/Chrome/.test(navigator.userAgent)
 ?'別の GPU があっても、Windows 版 Chrome は1つしか見せません。変えるには Windows の「設定 → ディスプレイ → グラフィック」か chrome://flags/#force-high-performance-gpu を使います。'
 :'ブラウザが見せている GPU だけを表示しています。選ぶと再読み込みします。'
 }
}
async function start(){
 const [atlas,extra,body,cuts]=await Promise.all(['IMGf','IMGe','IMGb','IMGc'].map(async src=>{let i=new Image();i.src=src;await i.decode();return i}))
 const indirect=params.has('buffer'),wish=gpu.saved.get(),got=params.has('gl')||wish==='webgl'&&!indirect?null:await gpu.open(wish,features)
 renderer=new T.WebGPURenderer({canvas:indirect?document.createElement('canvas'):canvas,antialias:false,forceWebGL:!got,device:got?.device})
 await renderer.init();renderer.onDeviceLost=info=>{console.warn(info);if(renderer.backend.isWebGPUBackend)fallback(indirect?"gl":"buffer")};console.log(renderer.backend.constructor.name,renderer.backend.isWebGPUBackend)
 showHardware(renderer.backend.isWebGPUBackend?got.about:gpu.describeWebGL(renderer.backend.gl))
 resize();window.onresize=resize
 moveDome=dome(scene);const bommies=reef(scene,body,cuts);rocks=[...gardens,...bommies]
 sand(scene,rocks);const ground=benthos(scene,bommies);particles(scene)
 const n=counts(Q.crowd)
 bottom=new Floor({...ground,sand:sandHeight,rocks,crowd:Q.crowd,radius:openRadius})
 for(let id=0;id<names.length;id++){
 species.push(id<FIRST?new Species(scene,atlas,extra,id,n[id]):new Critter(scene,id-FIRST,bottom.list.filter(f=>f.id===id)))
 const b=document.createElement('button');b.innerHTML='<img alt="" src="'+species[id].thumb+'">'+names[id];$('#grid').append(b)
 b.onclick=()=>track(species[id].fish.reduce((a,b)=>b.p.distanceTo(camera.position)<a.p.distanceTo(camera.position)?b:a))
 }
 ocean=new Ocean({crowd:Q.crowd,floor:sandHeight,radius:openRadius,rocks,current:surgeAt})
 ocean.onburst=f=>hear(f,1.5);ocean.giants=bottom.list.filter(f=>f.kind==='cruise');everyone=[...ocean.fish,...bottom.list]
 for(const s of species.slice(0,FIRST))s.fish=ocean.fish.filter(f=>f.id===s.id)
 // Let shoals settle before the first frame.
 for(let i=0;i<150;i++)ocean.step(1/30)
 if(params.has('debug'))window.pelagia={ocean,bottom,species,camera,scene,renderer,track,governor,tier,setEye:(...a)=>eye.set(...a),turn:(y,p)=>{yaw=y;pitch=p}}
 drawWater=waterPass(renderer,scene,camera)
 if(indirect&&renderer.backend.isWebGPUBackend){
 const ctx=canvas.getContext('2d'),rt=new T.RenderTarget(64,64)
 canvas.style.width='100%';canvas.style.height='100%'
 const srgb=new Uint8ClampedArray(256)
 for(let i=0;i<256;i++)srgb[i]=255*T.ColorManagement.workingToColorSpace(new T.Color(i/255,0,0),T.SRGBColorSpace).r
 async function frame(now){
 try{
 let ratio=Math.min(1,Math.sqrt(1200000/W/H)),w=Math.ceil(W*ratio/64)*64,h=Math.round(w*H/W)
 rt.setSize(w,h);renderer.setRenderTarget(rt);render(now)
 let pixels=await renderer.readRenderTargetPixelsAsync(rt,0,0,w,h)
 for(let i=0;i<pixels.length;i++)pixels[i]=srgb[pixels[i]]
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0)
 msg.hidden=true;requestAnimationFrame(frame)
 }catch(e){console.warn(e);fallback('gl')}
 }
 requestAnimationFrame(frame)
 }else{render(0);msg.hidden=true;renderer.setAnimationLoop(render)}
}
start().catch(e=>{console.error(e.stack)
 // A chosen adapter that cannot draw must not lock the visitor out.
 if(gpu.saved.get()&&!params.has('gl')){gpu.choose(null);return}
 msg.textContent='描画を開始できません。ブラウザのハードウェア アクセラレーションをご確認ください。'})
