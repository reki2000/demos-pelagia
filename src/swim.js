// Behaviour only: no rendering here, so it can run and be tested without a GPU.
// Fish face local -x. Yaw turns the nose toward +z, pitch lifts it.
import {Vector3 as V,Quaternion,Euler} from 'three/webgpu'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),TAU=Math.PI*2
let seed=9127
const rnd=()=>((seed=seed*16807%2147483647)/2147483647),span=(a,b)=>a+(b-a)*rnd()
// group: [id, count, length, home, radius, kind, speed, scaled by crowd?]
//  host   never leaves its anemone        bottom  hops over sand and rubble
//  perch  sits still, then hops           hover   hangs in one place
//  shoal  neighbours decide the heading   roam    wanders between way points
const groups=[
 [0,3,.62,[-4.5,-2.15,-7.0],[.75,.35,.7],'host',.5],[28,2,.7,[1.2,-2.7,9],[.8,.4,.7],'host',.5],
 [1,3,1.12,[1.4,.1,-7.2],[4.2,1.5,2.6],'roam',.85],[2,2,1.0,[2.6,.9,-6.6],[3.4,1.3,2.4],'roam',.7],[3,2,.8,[3.9,-1.6,-7.6],[1.9,1,1.6],'roam',.5],
 [4,1,1.5,[-1.8,-.7,-8],[5,1.6,3],'roam',.7],[5,2,.95,[-5.2,-.2,-7.9],[2.6,1.2,1.8],'roam',.6],[6,1,1.25,[5.6,-1.6,-6],[3,1.2,3],'roam',.6],
 [7,2,1.05,[.2,1.5,-8],[3.8,1.1,2.4],'roam',.6],[8,110,.4,[-1.9,.9,-9],[3.4,1.3,2.4],'shoal',.85,1],[9,130,.32,[2.9,-1.5,-9],[2.7,1.1,1.9],'shoal',.7,1],
 [10,2,.5,[-1.3,-4.75,-8.2],[1.2,.3,.9],'hover',.35],[11,5,.42,[.8,-3.4,-10.3],[1.8,.8,1.4],'roam',.55],[12,2,1.0,[-3.2,.7,-6],[3.6,1.2,2.4],'roam',.6],
 [13,1,.55,[5.6,-2.5,-7.6],[1.4,.6,1.2],'roam',.5],[14,1,.62,[2.6,-3.9,-7.6],[2,.6,1.5],'bottom',.6],[15,1,.5,[-3,-3.6,-6.2],[1.2,.5,1],'bottom',.5],
 [16,3,1.1,[7.6,.2,-.5],[3,1.5,4.5],'roam',.9],[17,2,1.15,[-7,-.6,-1.5],[3,1.5,3.6],'roam',.65],[18,1,1.2,[1.2,-3.7,-7.4],[4.4,.9,2.6],'bottom',.75],
 [19,1,.75,[-1.6,-3.2,-7],[3,.9,2],'roam',.38],[20,6,.46,[-6.1,-2.0,-8.6],[.8,.5,.6],'hover',.3],[21,7,.44,[5.3,-1.7,-8.1],[.9,.5,.6],'hover',.3],
 [22,14,.72,[4.6,1.5,-6.2],[3.6,1.1,2.6],'shoal',.75,1],[23,1,.9,[8.4,-1.5,3.8],[2.6,1.2,2.6],'roam',.55],[24,2,.5,[-2.7,-4.9,-6.9],[1.6,.2,1.2],'bottom',.28],
 [25,2,.45,[-5.4,-2.9,-6.2],[.7,.4,.6],'hover',.35],[26,6,.42,[4.4,-1.7,-10],[1.1,.6,.9],'hover',.35],[27,26,.85,[-.7,-2.6,-12.5],[3.4,.9,1.9],'shoal',.6,1],
 [29,1,.5,[.4,-2.75,-11],[.8,.2,.7],'perch',.4],[30,1,1.15,[-2.5,-1.2,5.5],[7,1.6,3.6],'roam',1],[31,2,.95,[-8,-1,2.6],[2.4,1.3,3],'roam',.55],
 [16,46,.8,[2.6,.3,-20.5],[4.6,1.3,2.2],'shoal',.8,1]]
export const counts=crowd=>{
 const n=new Array(32).fill(0)
 for(const g of groups)n[g[0]]+=g[7]?Math.max(5,Math.round(g[1]*crowd)):g[1]
 return n
}
// Neighbour search scratch: the seven nearest, and the two nearest large ones.
const near7=new Int32Array(7),dist7=new Float64Array(7),big=new Int32Array(9),bigDist=new Float64Array(9)
function insert(list,dist,n,cap,i,d){
 let k=n<cap?n:cap-1
 while(k>0&&dist[k-1]>d){dist[k]=dist[k-1];list[k]=list[k-1];k--}
 dist[k]=d;list[k]=i
 return n<cap?n+1:n
}
const a=new V(),b=new V(),c=new V(),flow=new V(),euler=new Euler(0,0,0,'YZX')
export class Ocean{
 constructor({crowd=1,floor,radius,rocks,current}){
 Object.assign(this,{floor,radius,rocks,current});this.fish=[];this.schools=[];this.time=0;this.tick=0;this.crossing=14;this.alarms=0
 for(const [id,n,length,home,reach,kind,speed,scaled] of groups){
 const count=scaled?Math.max(5,Math.round(n*crowd)):n
 const school={id,kind,home:new V(...home),reach:new V(...reach),members:[],anchor:new V(...home),goal:new V(...home),timer:0,scare:span(16,44),speed}
 this.schools.push(school)
 for(let i=0;i<count;i++){
 const size=length*span(.86,1.12),f={id,kind,school,size,p:new V(),v:new V(),q:new Quaternion(),forward:new V(),target:new V(),yaw:0,pitch:0,roll:0,yawRate:0,pitchRate:0,
 speed:speed*.4,cruise:speed*.75*span(.85,1.18),state:'cruise',timer:rnd()*4,phase:rnd()*TAU,cadence:rnd()*TAU,stroke:rnd()*TAU,effort:.4,turn:0,amp:.5,bendH:0,bendT:0,archH:0,archT:0,kick:0,
 open:.7,openV:0,lag:[0,0,0],lagV:[0,0,0],lagY:0,lagYV:0,gape:0,tone:span(.88,1.1),flash:kind==='shoal'?.62:.24,near:[],alarm:0,cool:span(0,3),hop:0,away:new V(),burst:0,side:1,drive:1,flank:1}
 // Every fish has its own way of swimming: beat rate, stroke width, length of
 // the body wave, how much of the trunk joins in, and rhythm of pulse and glide.
 Object.assign(f,{tempo:span(.76,1.28)*clamp((.7/size)**.3,.85,1.3),reach:span(.62,1.3),wave:span(.78,1.24),supple:span(.55,1.5),rowing:span(.75,1.3),rhythm:span(.75,2.3),glide:span(.38,.9),mood:rnd()*TAU})
 const r=kind==='shoal'?.8:.75
 do f.p.set(span(-1,1),span(-1,1),span(-1,1));while(f.p.lengthSq()>1)
 f.p.multiply(school.reach).multiplyScalar(r).add(school.home);f.p.y=Math.max(f.p.y,floor(f.p.x,f.p.z)+size*.3)
 f.yaw=kind==='shoal'?school.id:rnd()*TAU;f.leader=kind==='roam'&&i?school.members[0]:null
 school.members.push(f);this.fish.push(f);this.pick(f)
 }}
 }
 pick(f){
 const s=f.school
 if(f.leader){f.target.copy(f.leader.target).add(a.set(span(-1,1),span(-.5,.5),span(-1,1)).multiplyScalar(f.size*1.1));return}
 f.target.set(span(-1,1),span(-1,1),span(-1,1)).multiply(s.reach).add(s.home)
 if(f.kind==='bottom'||f.kind==='perch')f.target.y=this.ground(f.target)+f.size*.32
 }
 // Top of whatever is underneath: sand, or one of the rocky gardens.
 ground(p){
 let y=this.floor(p.x,p.z)
 for(const [x,top,z,s] of this.rocks){const d=Math.hypot(p.x-x,p.z-z)/s;if(d<1.9)y=Math.max(y,top-.1-Math.max(0,d-.75)*1.7)}
 return y
 }
 next(f){
 const r=rnd()
 f.gapeTo=0
 if(f.kind==='shoal'){f.state='cruise';f.timer=span(1,4);return}
 if(f.kind==='perch'){f.state=f.state==='rest'&&r<.35?'cruise':'rest';f.timer=f.state==='rest'?span(5,12):span(1,2);if(f.state==='cruise')this.pick(f);return}
 if(f.kind==='hover'){f.state=r<.72?'loiter':'cruise';f.timer=span(1.5,5);this.pick(f);return}
 if(f.kind==='bottom'){f.state=r<.4?'cruise':r<.66?'rest':'peck';f.timer=f.state==='cruise'?span(.8,2.4):span(1.4,4);if(f.state==='cruise')this.pick(f);return}
 if(f.kind==='host'){f.state=r<.55?'cruise':'loiter';f.timer=span(.6,2.4);this.pick(f);return}
 if(r<.5){f.state='cruise';f.timer=span(3,9);this.pick(f)}
 else if(r<.76){f.state='loiter';f.timer=span(1.8,5)}
 else if(r<.95&&f.p.y-this.ground(f.p)<2.6){
 f.state='peck';f.timer=span(3,6);f.target.copy(f.p).add(a.set(span(-1,1),0,span(-1,1)));f.target.y=this.ground(f.target)+f.size*.42
 }else{f.state='cruise';f.timer=span(2,5);if(r>.97)this.dash(f,a.copy(f.forward).applyAxisAngle(b.set(0,1,0),span(-1,1)),.55);else this.pick(f)}
 }
 // Fast start: bend into a C, throw the tail back, then coast with fins shut.
 dash(f,direction,power=1){
 if(f.burst||f.cool>0)return false
 f.away.copy(direction).setY(clamp(direction.y,-.45,.45)).normalize()
 const want=Math.atan2(f.away.z,-f.away.x),d=wrap(want-f.yaw)
 f.side=Math.abs(d)<.12?(rnd()<.5?-1:1):Math.sign(d);f.burst=1;f.clock=0;f.power=power*span(.85,1.15);f.goal=want;f.cool=span(2.2,4.5);this.onburst?.(f)
 return true
 }
 startle(f,from,hop=0){
 a.copy(f.p).sub(from);if(a.lengthSq()<1e-4)a.copy(f.forward)
 a.normalize().addScaledVector(f.forward,.55).add(b.set(span(-.4,.4),span(-.25,.35),span(-.4,.4)))
 if(!this.dash(f,a,1-hop*.05))return
 this.alarms++;f.hop=hop;f.source=from.clone()
 }
 step(dt,view={}){
 if(dt<=0)return
 const n=Math.ceil(dt/.034);for(let i=0;i<n;i++)this.advance(dt/n,view)
 }
 advance(dt,{eye,eyeSpeed=0,look,selected}){
 this.time+=dt;this.tick++
 const {fish}=this,t=this.time
 for(const s of this.schools){
 if(s.kind!=='shoal')continue
 s.timer-=dt
 if(s.timer<0){s.timer=span(5,11);s.goal.set(span(-1,1),span(-.8,.8),span(-1,1)).multiply(s.reach).multiplyScalar(.72).add(s.home)}
 s.anchor.lerp(s.goal,1-Math.exp(-dt*.34))
 s.scare-=dt
 if(s.scare<0){s.scare=span(22,55);const f=s.members[rnd()*s.members.length|0];this.startle(f,c.copy(f.p).add(b.set(span(-1,1),span(-.6,.2),span(-1,1))))}
 }
 // Every so often a larger fish passes just in front of the lens.
 this.crossing-=dt
 if(this.crossing<0&&eye&&look){
 this.crossing=span(26,48)
 if(!selected){
 const f=fish.filter(f=>[1,2,4,6,12,30].includes(f.id)&&f.p.distanceTo(eye)>3.5&&!f.burst).sort((x,y)=>x.p.distanceTo(eye)-y.p.distanceTo(eye))[0]
 if(f){
 a.set(-look.z,0,look.x).normalize();const s=a.dot(b.copy(f.p).sub(eye))<0?-1:1
 f.path=[2.9,.5,-2.6].map((k,i)=>eye.clone().addScaledVector(look,[2.5,1.75,2.2][i]).addScaledVector(a,s*k).add(b.set(0,-.35,0)))
 f.state='transit';f.timer=24
 }}
 }
 // Positions in one flat array: this scan is the busiest loop of the simulation.
 const n=fish.length,at=this.at??=new Float64Array(n*3)
 for(let i=0;i<n;i++){const p=fish[i].p;at[i*3]=p.x;at[i*3+1]=p.y;at[i*3+2]=p.z}
 for(let i=0;i<fish.length;i++){
 const f=fish[i]
 if((this.tick+i)%6===0){
 // Seven nearest companions, plus anybody else within touching distance.
 f.near.length=0
 const reach=(f.kind==='shoal'?1.7:1.4)**2,x=at[i*3],y=at[i*3+1],z=at[i*3+2],large=f.size*1.5
 let m=0,l=0
 for(let k=0,o=0;k<n;k++,o+=3){
 const dx=at[o]-x,dy=at[o+1]-y,dz=at[o+2]-z,d=dx*dx+dy*dy+dz*dz
 if(d>=reach||k===i)continue
 if(m<7||d<dist7[6])m=insert(near7,dist7,m,7,k,d)
 if(fish[k].size>large&&(l<9||d<bigDist[8]))l=insert(big,bigDist,l,9,k,d)
 }
 for(let k=0;k<m;k++)f.near.push(fish[near7[k]])
 for(let k=0;k<l&&f.near.length<9;k++)if(m===7&&bigDist[k]>dist7[6])f.near.push(fish[big[k]])
 }
 this.move(f,dt,t,eye,eyeSpeed,selected)
 at[i*3]=f.p.x;at[i*3+1]=f.p.y;at[i*3+2]=f.p.z
 }
 }
 move(f,dt,t,eye,eyeSpeed,selected){
 const {school:s,size,near}=f,p=f.p
 f.cool-=dt;f.timer-=dt
 if(f.timer<0&&!f.burst){if(f.state==='transit')f.path=null;this.next(f)}
 // Alarm arrives a moment after the neighbour that raised it.
 if(f.alarm>0&&(f.alarm-=dt)<=0&&f.threat)this.startle(f,f.threat,f.hopIn)
 if(eye&&f!==selected&&f.state!=='transit'&&!f.burst&&eyeSpeed>1.5&&f.cool<=0){
 const d=p.distanceTo(eye);if(d<.7+Math.min(1.6,eyeSpeed*.35)&&rnd()<dt*9)this.startle(f,eye)
 }
 if(f.kind==='shoal'&&f.cool<=0)for(const g of near)if(g.size>size*2.2&&g.speed>.4&&p.distanceTo(g.p)<.75&&rnd()<dt*1.6){this.startle(f,g.p);break}
 const want=c.set(0,0,0)
 let speed=f.cruise,rate=1.7,open=.7,lift=0,gape=0
 const toward=(q,w=1)=>{a.copy(q).sub(p);const d=a.length();want.addScaledVector(a,w/Math.max(d,.3));return d}
 if(f.state==='transit'&&f.path){
 speed=f.cruise*1.35;if(toward(f.path[0])<.55){f.path.shift();if(!f.path.length){f.path=null;f.state='cruise';f.timer=4;this.pick(f)}}
 }else if(f.kind==='shoal'){
 // Align, gather, separate; the shoal's own anchor only nudges stragglers.
 const mid=b.set(0,0,0);let m=0,crowding=0
 want.copy(f.forward).multiplyScalar(.9)
 for(const g of near){
 a.copy(g.p).sub(p);const d=a.length()||.01
 if(g.school===s){mid.add(g.p);m++;want.addScaledVector(g.forward,.17)}
 const gap=.62*(size+g.size)
 if(d<gap){const k=(gap-d)/gap;want.addScaledVector(a,-k*1.5/d);crowding+=k*(a.dot(f.forward)>0?1:-1)}
 }
 if(m){mid.divideScalar(m).sub(p);want.addScaledVector(mid,.62)}
 a.copy(s.anchor).sub(p);const off=Math.hypot(a.x/s.reach.x,a.y/s.reach.y,a.z/s.reach.z)
 want.addScaledVector(a.normalize(),.1+Math.max(0,off-.42)*1.35)
 want.y*=.55
 speed*=clamp(1-crowding*.5+Math.max(0,off-.6)*.7+.22*Math.sin(t*.9+f.phase),.3,1.8);rate=2.6
 }else if(f.state==='cruise'){
 const d=toward(f.target)
 if(d<.45+size*.3){if(f.kind==='bottom'||f.kind==='perch'){f.state='rest';f.timer=span(1,4)}else if(!f.leader&&rnd()<.4){f.state='loiter';f.timer=span(1.5,4)}else this.pick(f)}
 speed*=clamp(d*1.3,.3,1);if(f.kind==='host')rate=3.4
 }else if(f.state==='loiter'){
 want.copy(f.forward).add(a.set(Math.sin(t*.5+f.phase),Math.sin(t*.7+f.phase)*.1,Math.cos(t*.43+f.phase*2)).multiplyScalar(.5));want.y*=.3
 speed*=.1;rate=.9;open=1
 if(f.kind==='host'||f.kind==='hover')toward(s.home,.25)
 }else if(f.state==='rest'){
 want.copy(f.forward).setY(0);speed=0;rate=.5;open=.9;lift=this.ground(p)+size*.24-p.y
 }else if(f.state==='peck'){
 const d=toward(f.target);speed*=clamp(d*.9,.05,.8);open=.95
 if(d<.65){
 // Nose down, with quick bites and a short retreat after each.
 const bite=(t*1.15+f.phase)%1;want.normalize().multiplyScalar(.5).add(a.copy(f.forward).setY(-.75));gape=bite<.16?1:0
 speed=bite<.14?.55:bite<.34?-.32:.02;rate=1.3
 }}
 for(const g of near)if(f.kind!=='shoal'){
 a.copy(p).sub(g.p);const d=a.length()||.01,gap=.55*(size+g.size)
 if(d<gap){want.addScaledVector(a,2.6*(gap-d)/gap/d);if(d<gap*.8)p.addScaledVector(a,(gap*.8-d)*1.5*dt/d)}
 }
 // Keep clear of rock, sand, surface, the reef wall and the viewer.
 const down=this.ground(p),clear=p.y-down,need=f.kind==='bottom'||f.kind==='perch'||f.state==='peck'?size*.26:size*.55
 if(clear<need+.35){want.y+=(need+.35-clear)*2.2;if(clear<need)p.y+=(need-clear)*(1-Math.exp(-dt*7))}
 for(const [x,top,z,r] of this.rocks){
 const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz)
 if(d<1.75*r&&p.y<top+.1&&d>.01){const k=(1.75*r-d)*1.5;want.x+=dx/d*k;want.z+=dz/d*k}
 }
 if(p.y>4.6)want.y-=(p.y-4.6)*2
 const out=Math.hypot(p.x,p.z),limit=this.radius(p.x,p.z)
 if(out>limit-1.2){const k=(out-limit+1.2)*1.6;want.x-=p.x/out*k;want.z-=p.z/out*k}
 // Make way for anything big that is not a fish.
 for(const g of this.giants??[]){a.copy(p).sub(g.p);const d=a.length(),r=g.size*.62+size*.5+.25;if(d<r)want.addScaledVector(a,(r-d)*4/Math.max(d,.2))}
 if(eye&&f!==selected&&f.state!=='transit'){const d=p.distanceTo(eye),r=.75+size*.7;if(d<r)want.addScaledVector(a.copy(p).sub(eye),(r-d)*3/Math.max(d,.2))}
 // Steering
 if(want.lengthSq()<1e-5)want.copy(f.forward)
 let heading=Math.atan2(want.z,-want.x),climb=Math.asin(clamp(want.y/want.length(),-1,1))
 // A steep climb is swum as a slant plus extra tail work, not as a tilted plank.
 const steep=f.state==='peck'?.95:.4;climb=clamp(climb,-steep,steep)
 let drive=0,bend=null,stiffness=6
 if(f.burst){
 f.clock+=dt;const k=f.clock,P=f.power;heading=f.goal;climb=clamp(f.away.y*.6,-.45,.45);open=0
 if(k<.09){speed=f.speed*.7;rate=13;bend=f.side*1.15*P;stiffness=34}
 else if(k<.22){
 if(f.burst===1){f.burst=2;f.kick=.13;this.spread(f)}
 speed=size*7.5*P+1.1;rate=9;bend=-f.side*.75*P;stiffness=30;drive=1
 }else if(k<.42){speed=size*6.2*P+1;rate=4;bend=f.side*.16;stiffness=17;drive=.75}
 else{speed=f.cruise*1.1;rate=1.6;open=k<.85?.08:.9;if(k>1.15){f.burst=0;f.state='cruise';f.timer=span(1,3);if(f.kind!=='shoal')this.pick(f)}}
 }
 const error=wrap(heading-f.yaw),goalRate=clamp(error*3.4,-rate,rate)
 f.yawRate+=(goalRate-f.yawRate)*(1-Math.exp(-dt*(f.burst?26:5.5)))
 const before=f.yaw;f.yaw=wrap(f.yaw+f.yawRate*dt)
 const pr=clamp((climb-f.pitch)*2.6,-1.6,1.6);f.pitchRate+=(pr-f.pitchRate)*(1-Math.exp(-dt*6));f.pitch+=f.pitchRate*dt
 f.roll+=(clamp(-f.yawRate*.13,-.38,.38)+.035*Math.sin(t*2.1+f.phase)-f.roll)*(1-Math.exp(-dt*5))
 // Beat-and-coast: most fish swim in short pulses, not at a constant pace.
 const pulse=f.burst||f.kind==='host'?1:clamp(f.glide+.62*Math.sin(t*f.rhythm+f.phase)+.3*Math.sin(t*.67+f.phase*3),0,1)
 f.drive+=(pulse-f.drive)*(1-Math.exp(-dt*8))
 const target=f.burst?speed:speed*(.72+.5*f.drive),gain=f.burst&&f.clock>=.09&&f.clock<.42?17:target<f.speed?1.35:2.8,old=f.speed
 f.speed+=(target-f.speed)*(1-Math.exp(-dt*gain))
 const accel=(f.speed-old)/dt
 const cp=Math.cos(f.pitch);f.forward.set(-Math.cos(f.yaw)*cp,Math.sin(f.pitch),Math.sin(f.yaw)*cp)
 // Momentum: the body slides a little before it follows its nose.
 f.v.lerp(a.copy(f.forward).multiplyScalar(f.speed),1-Math.exp(-dt*(f.burst?15:5)))
 this.current(p,flow,t);p.addScaledVector(f.v,dt).addScaledVector(flow,dt*(f.state==='rest'?.01:.1))
 if(lift)p.y+=lift*(1-Math.exp(-dt*2.5))
 p.y+=.02*Math.cos(t*1.41+f.phase)*dt
 // Bodies: the head enters the turn first and the tail follows.
 // Intent counts as well as rate, so the nose leads before the body has turned.
 const curve=bend??clamp(goalRate*.3+f.yawRate*.42,-.92,.92)
 f.bendH+=(curve-f.bendH)*(1-Math.exp(-dt*stiffness));f.bendT+=((bend===null?f.bendH:curve)-f.bendT)*(1-Math.exp(-dt*(f.burst?stiffness*.8:3.2)))
 const arch=clamp(pr*.3+f.pitchRate*.55,-.6,.6)+.05*Math.sin(t*1.3+f.phase*2)
 f.archH+=(arch-f.archH)*(1-Math.exp(-dt*6));f.archT+=(f.archH-f.archT)*(1-Math.exp(-dt*3))
 const pace=Math.max(0,f.speed)/size,coast=f.burst&&f.clock>.42
 // Vigour drifts over tens of seconds. Effort levels off smoothly; a hard limit
 // here would give every cruising fish the same stroke.
 const vigour=1+.17*Math.sin(t*.31*f.rhythm+f.mood)+.1*Math.sin(t*.83+f.mood*3)
 const work=(pace*.72+Math.max(0,accel)*.6)*(.35+f.drive)+Math.abs(f.pitch)*.7+Math.abs(f.yawRate)*.22
 const swing=coast?.08:drive?1.5:(.24+1.05*(1-Math.exp(-work*.85)))*f.reach*vigour
 f.amp+=(swing-f.amp)*(1-Math.exp(-dt*(drive?24:5)))
 f.cadence+=dt*TAU*clamp((.6+pace*1.1*(.6+.4*f.drive)+Math.max(0,f.pitch)*.8)*f.tempo*(2-vigour)+drive*7,.35,9);f.cadence>1e4&&(f.cadence-=TAU*1500)
 const load=clamp(f.yawRate/1.6,-1,1)
 f.turn+=(load-f.turn)*(1-Math.exp(-dt*7));f.effort+=((f.state==='loiter'||f.state==='rest'?.75:.35)+Math.abs(load)*.4+(accel<-.3?.35:0)-f.effort)*(1-Math.exp(-dt*5))
 f.stroke+=dt*TAU*(f.burst?.3:.75+.35*f.effort+.35*Math.min(1.5,pace))*(size<.5?1.5:1)*f.rowing
 if(accel<-.35||Math.abs(load)>.6)open=f.burst&&f.clock<.6?open:1
 f.openV+=((open-f.open)*(f.burst?420:70)-f.openV*(f.burst?34:13))*dt;f.open=clamp(f.open+f.openV*dt,0,1.12)
 f.gape+=(gape-f.gape)*(1-Math.exp(-dt*18))
 // Membranes: a chain of under-damped springs dragged through the water.
 const wag=-f.yawRate*.3-Math.cos(f.cadence-5)*f.amp*.32*Math.min(1.4,.5+pace*.4)+flow.x*Math.sin(f.yaw)*.22+flow.z*Math.cos(f.yaw)*.22
 for(let k=0,input=clamp(wag,-1.6,1.6);k<3;k++){
 const w=[13,8.5,6][k];f.lagV[k]+=((input-f.lag[k])*w*w-f.lagV[k]*2*[.34,.3,.28][k]*w)*dt;f.lag[k]=clamp(f.lag[k]+f.lagV[k]*dt,-2,2);input=f.lag[k]*1.1
 }
 const sink=clamp(-f.pitchRate*.6-(f.v.y-flow.y*.1)*.5,-1,1)-(1-Math.min(1,pace))*.12
 f.lagYV+=((sink-f.lagY)*50-f.lagYV*5)*dt;f.lagY=clamp(f.lagY+f.lagYV*dt,-1.5,1.5)
 f.q.setFromEuler(euler.set(f.roll,f.yaw,-f.pitch))
 }
 // Alarm jumps from fish to fish with the delay of a real reaction.
 spread(f){
 if(f.hop>9||!f.source)return
 for(const g of f.near){
 if(g.school!==f.school||g.burst||g.alarm>0||g.cool>0||rnd()>.9-f.hop*.045)continue
 g.alarm=span(.035,.1);g.threat=f.source;g.hopIn=f.hop+1
 }
 f.source=null
 }
}
