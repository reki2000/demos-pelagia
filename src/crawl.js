// Behaviour of everything that is not a fish. No rendering here, so it can be
// tested without a GPU. Local axes match the fish: nose toward -x, up is +y.
import {Vector3 as V,Quaternion} from 'three/webgpu'
export const FIRST=32
export const critterNames='タツノオトシゴ アオヒトデ コブヒトデ クモヒトデ ガンガゼ シラヒゲウニ オトヒメエビ アカシマシロヒゲエビ モンハナシャコ ニシキエビ アカモンガニ ヤドカリ ヒメシャコガイ ニセクロナマコ アオウミウシ ワモンダコ アオリイカ ミズクラゲ アオウミガメ ウミシダ イバラカンザシ チンアナゴ'.split(' ')
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),TAU=Math.PI*2
let seed=4711
const rnd=()=>((seed=seed*16807%2147483647)/2147483647),span=(a,b)=>a+(b-a)*rnd()
// [kind, count, size, where, behaviour, speed, height of its middle]
//  still  holds on, perhaps turning a little     creep  slides very slowly
//  walk   rests, then walks to a new spot        side   the same, but sideways
//  hang   floats beside weed, tail holding on    shy    draws back when approached
//  cruise, school, drift  swim in open water
const kinds=[
 [0,6,.62,'weed','hang',0,0],[1,5,.52,'rock','still',0,.04],[2,4,.5,'sand','creep',.006,.06],[3,4,.55,'rock','still',0,.04],
 [4,6,.62,'rock','still',0,.12],[5,4,.3,'sand','creep',.005,.2],[6,3,.5,'rock','still',0,.14],[7,4,.46,'rock','still',0,.14],
 [8,2,.7,'sand','walk',.22,.12],[9,2,1.05,'sand','walk',.1,.13],[10,3,.46,'sand','side',.2,.16],[11,5,.3,'sand','walk',.07,.25],
 [12,4,.62,'rock','still',0,.2],[13,3,.75,'sand','creep',.008,.09],[14,4,.24,'rock','still',0,.1],[15,1,1.05,'sand','walk',.13,.18],
 [16,5,.62,'open','school',.32,0],[17,7,.62,'open','drift',.07,-.1],[18,1,2.0,'open','cruise',.5,0],[19,4,.62,'rock','still',0,.25],
 [20,10,.17,'rock','shy',0,.4],[21,16,.6,'colony','shy',0,.45]]
const homes={16:[2.2,.6,-9],17:[-2.5,1.6,-9.5],18:[0,.4,-8.5]}
const UP=new V(0,1,0),a=new V(),b=new V(),tilt=new Quaternion(),spin=new Quaternion()
export class Floor{
 // perch(x,z) gives the solid surface below a point: {y,n}. taken lists [x,z,r]
 // already covered by weed; weeds are places to hold on to: [x,y,z].
 constructor({perch,sand,rocks,taken=[],weeds=[],crowd=1,radius}){
 Object.assign(this,{sand,rocks,radius});this.list=[];this.time=0
 const used=taken.map(t=>[...t]),free=(x,z,r)=>used.every(([X,Z,R])=>Math.hypot(x-X,z-Z)>R+r)
 const clear=(x,z,r)=>rocks.every(([X,,Z,s])=>Math.hypot(x-X,z-Z)>2.05*s+r)
 const colony=[-1.5,-4.6]
 for(const [kind,count,length,where,mode,speed,middle] of kinds){
 const n=count>9?Math.max(5,Math.round(count*(.4+.6*crowd))):count
 for(let i=0;i<n;i++){
 const size=length*span(.85,1.15),f={id:FIRST+kind,kind:mode,size,middle,speed,p:new V(),n:new V(0,1,0),q:new Quaternion(),forward:new V(-1,0,0),v:new V(),yaw:rnd()*TAU,turn:0,roll:0,pitch:0,
 phase:rnd()*TAU,gait:rnd()*TAU,go:0,hide:0,timer:span(0,6),state:'rest',target:new V(),tone:span(.88,1.12),hue:rnd(),flank:1,critter:true}
 if(where==='rock'){
 let best
 for(let k=0;k<90&&!best;k++){
 const [X,,Z,s]=rocks[(i*5+kind+(k/15|0))%rocks.length],ang=Math.atan2(-Z,-X)+span(-1.7,1.7),r=s*span(.25,1.45),x=X+Math.cos(ang)*r,z=Z+Math.sin(ang)*r,loose=k>60
 if(!free(x,z,size*(loose?.1:.42)))continue
 const hit=perch(x,z);if(hit.n.y>(loose?.3:.55)&&hit.y>sand(x,z)+.25)best=[x,hit.y,z,hit.n]
 }
 if(!best)continue
 f.p.set(best[0],best[1],best[2]);f.n.copy(best[3])
 }else if(where==='sand'){
 let x,z,k=0
 do{const g=span(0,TAU),r=span(2.5,10.5);x=Math.cos(g)*r;z=k<40&&i<2?-Math.abs(Math.sin(g)*r):Math.sin(g)*r}while(++k<200&&!(clear(x,z,size*.5)&&free(x,z,size*.6)&&Math.hypot(x-colony[0],z-colony[1])>1.6))
 f.p.set(x,sand(x,z),z)
 }else if(where==='colony'){
 let x,z,k=0
 do{const g=span(0,TAU),r=Math.sqrt(rnd())*1.35;x=colony[0]+Math.cos(g)*r;z=colony[1]+Math.sin(g)*r}while(++k<80&&!free(x,z,.1))
 f.p.set(x,sand(x,z),z);f.yaw=.4+span(-.35,.35)
 }else if(where==='weed'){
 const w=weeds.length?weeds[(i*7+2)%weeds.length]:[0,-3,-6];f.p.set(w[0],w[1]+span(.45,.8),w[2])
 }else{f.p.set(...homes[kind]).add(a.set(span(-1,1),span(-.6,.6),span(-1,1)).multiplyScalar(kind===17?3.4:.9));const out=Math.hypot(f.p.x,f.p.z);if(out>9){f.p.x*=9/out;f.p.z*=9/out}}
 if(where!=='open'&&where!=='weed')used.push([f.p.x,f.p.z,size*(where==='colony'?.1:.4)])
 f.home=f.p.clone();f.target.copy(f.p)
 // A camera beside a rock films from its open side.
 let near=1e9
 for(const [X,,Z,s] of rocks){const d=Math.hypot(f.p.x-X,f.p.z-Z);if(d<2.6*s&&d<near){near=d;f.open=Math.atan2(f.p.x-X,f.p.z-Z)}}
 // Shown from the side rather than from behind.
 if(f.open!==undefined&&(mode==='still'||mode==='hang'))f.yaw=f.open+(rnd()<.5?0:Math.PI)+span(-.55,.55)
 f.leader=mode==='school'&&i?this.list.find(g=>g.id===f.id):null
 this.list.push(f);this.pose(f)
 }}
 }
 pose(f){
 const c=Math.cos(f.yaw),s=Math.sin(f.yaw)
 tilt.setFromUnitVectors(UP,f.n);f.q.setFromAxisAngle(UP,f.yaw).premultiply(tilt)
 if(f.pitch)f.q.multiply(spin.setFromAxisAngle(a.set(0,0,1),-f.pitch))
 if(f.roll)f.q.multiply(spin.setFromAxisAngle(a.set(1,0,0),f.roll))
 f.forward.set(-c*Math.cos(f.pitch),Math.sin(f.pitch),s*Math.cos(f.pitch))
 }
 step(dt,{eye,selected}={}){
 if(dt<=0)return
 dt=Math.min(dt,.1);this.time+=dt
 const t=this.time
 for(const f of this.list){
 f.timer-=dt
 const range=eye?f.p.distanceTo(eye):99
 if(f.kind==='still')f.yaw+=Math.sin(t*.21+f.phase*3)*.02*dt
 else if(f.kind==='creep'){
 f.yaw+=Math.sin(t*.05+f.phase)*.03*dt;f.p.x-=Math.cos(f.yaw)*f.speed*dt;f.p.z+=Math.sin(f.yaw)*f.speed*dt
 if(Math.hypot(f.p.x-f.home.x,f.p.z-f.home.z)>.35)f.yaw+=wrap(Math.atan2(f.home.z-f.p.z,f.p.x-f.home.x)-f.yaw)*dt*.2
 f.p.y=this.sand(f.p.x,f.p.z)
 }else if(f.kind==='walk'||f.kind==='side')this.walk(f,dt,range<1.1&&f!==selected?eye:null)
 else if(f.kind==='hang'){
 f.p.set(f.home.x+Math.sin(t*.95+f.home.x*.21+f.home.z*.16)*.05,f.home.y+Math.sin(t*.7+f.phase)*.035,f.home.z+Math.cos(t*.77+f.phase)*.04)
 f.yaw+=Math.sin(t*.17+f.phase)*.16*dt;f.pitch=Math.sin(t*.6+f.phase)*.07;f.roll=Math.sin(t*.8+f.phase*2)*.05
 }else if(f.kind==='shy'){
 const want=range<1.35&&f!==selected?1:0
 // In at once, out again only slowly.
 f.hide+=(want-f.hide)*(1-Math.exp(-dt*(want?14:.7)))
 f.yaw+=Math.sin(t*.3+f.phase)*.05*dt
 if(f.id===FIRST+21)f.p.y=f.home.y-f.hide*f.size*.9
 }else this.swim(f,dt,t,eye,range,selected)
 this.pose(f)
 }}
 walk(f,dt,threat){
 if(threat&&f.state!=='flee'){
 a.copy(f.p).sub(threat).setY(0).normalize();f.target.copy(f.p).addScaledVector(a,.9);f.state='flee';f.timer=2.5
 // Nobody is chased into a rock or away from home for good.
 if(f.target.distanceTo(f.home)>1.7||this.blocked(f.target,f.size))f.target.copy(f.home)
 }
 const dx=f.target.x-f.p.x,dz=f.target.z-f.p.z,d=Math.hypot(dx,dz)
 if(f.timer<0||(f.state!=='rest'&&d<.06)){
 if(f.state==='rest'){
 let k=0;do f.target.set(f.home.x+span(-1.2,1.2),0,f.home.z+span(-1.2,1.2));while(++k<12&&this.blocked(f.target,f.size))
 f.state=k<12?'walk':'rest';f.timer=span(5,14)
 }else{f.state='rest';f.timer=span(3,11)}
 }
 let pace=0
 if(f.state!=='rest'&&d>.02){
 const heading=Math.atan2(dz,-dx)
 // A crab keeps whichever flank is closer to the goal in front.
 const aim=f.kind==='side'?heading+(Math.cos(heading+Math.PI/2-f.yaw)>0?1:-1)*Math.PI/2:heading
 const e=wrap(aim-f.yaw);f.yaw=wrap(f.yaw+clamp(e*3,-1.6,1.6)*dt)
 pace=f.speed*(f.state==='flee'?2.6:1)*clamp(1.15-Math.abs(e),0,1)*clamp(d*5,.2,1)
 f.p.x+=dx/d*pace*dt;f.p.z+=dz/d*pace*dt
 }
 f.p.y=this.sand(f.p.x,f.p.z)
 f.go+=((pace>.004?1:0)-f.go)*(1-Math.exp(-dt*7));f.gait+=pace/f.size*dt*17
 }
 blocked(p,size){return this.rocks.some(([x,,z,s])=>Math.hypot(p.x-x,p.z-z)<1.95*s+size*.5)||Math.hypot(p.x,p.z)>11.4}
 swim(f,dt,t,eye,range,selected){
 const want=a.set(0,0,0);let speed=f.speed
 if(f.kind==='drift'){
 // The bell pushes in pulses and sinks between them.
 f.gait+=dt*(2.1+.3*Math.sin(f.phase));const push=Math.max(0,Math.sin(f.gait))
 f.v.set(Math.sin(t*.11+f.phase)*.05,push*.15-.048-(f.p.y-f.home.y)*.03,Math.cos(t*.09+f.phase*2)*.05)
 f.v.x+=(f.home.x-f.p.x)*.022;f.v.z+=(f.home.z-f.p.z)*.022
 f.p.addScaledVector(f.v,dt);f.pitch=Math.sin(t*.23+f.phase)*.22;f.roll=Math.cos(t*.19+f.phase)*.2;f.yaw+=.03*dt;f.go=1
 return
 }
 const home=homes[f.id-FIRST],reach=f.kind==='cruise'?[7.5,1.7,4.6]:[4.4,1.2,2.6]
 if(f.leader){
 const k=f.phase;f.target.copy(f.leader.p).add(b.set(Math.sin(k*3)*.95,Math.sin(k*5)*.35,Math.cos(k*4)*.95))
 }else if(f.timer<0||f.p.distanceTo(f.target)<.9){f.timer=span(12,24);f.target.set(home[0]+span(-1,1)*reach[0],home[1]+span(-1,1)*reach[1],home[2]+span(-1,1)*reach[2])}
 want.copy(f.target).sub(f.p);const far=want.length();want.divideScalar(Math.max(far,.3))
 if(f.leader)speed*=clamp(far*1.4,.15,1.7)
 if(eye&&f!==selected&&range<1.2+f.size)want.addScaledVector(b.copy(f.p).sub(eye).divideScalar(Math.max(range,.2)),(1.2+f.size-range)*2)
 const out=Math.hypot(f.p.x,f.p.z),limit=this.radius(f.p.x,f.p.z)-f.size*.6
 if(out>limit-1){const k=(out-limit+1)*1.5;want.x-=f.p.x/out*k;want.z-=f.p.z/out*k}
 const low=-2.1;if(f.p.y<low)want.y+=(low-f.p.y)*2;if(f.p.y>3.6)want.y-=(f.p.y-3.6)*2
 for(const g of this.list)if(g!==f&&g.id===f.id){b.copy(f.p).sub(g.p);const d=b.length(),gap=f.size*1.1;if(d<gap&&d>.01)want.addScaledVector(b,(gap-d)/gap/d*1.6)}
 const e=wrap(Math.atan2(want.z,-want.x)-f.yaw),rate=f.kind==='cruise'?.42:1.1
 f.turn+=(clamp(e*1.2,-rate,rate)-f.turn)*(1-Math.exp(-dt*1.8));f.yaw=wrap(f.yaw+f.turn*dt)
 const climb=clamp(want.y/Math.max(.2,want.length()),-.6,.6)
 f.pitch+=(climb*.55-f.pitch)*(1-Math.exp(-dt*.9));f.roll+=(-f.turn*.75-f.roll)*(1-Math.exp(-dt*1.6))
 // Turtles row for a while, then glide.
 const row=f.kind==='cruise'?clamp(.65+.6*Math.sin(t*.33+f.phase)+Math.abs(f.turn),.18,1):1
 f.go+=(row-f.go)*(1-Math.exp(-dt*1.2));f.gait+=dt*(f.kind==='cruise'?1.5+.9*f.go:5)
 b.set(-Math.cos(f.yaw)*Math.cos(f.pitch),Math.sin(f.pitch),Math.sin(f.yaw)*Math.cos(f.pitch)).multiplyScalar(speed*(.62+.5*f.go))
 f.v.lerp(b,1-Math.exp(-dt*1.6));f.p.addScaledVector(f.v,dt)
 }
}
