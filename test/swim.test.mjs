// Behaviour checks without a GPU: node --test test/
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three/webgpu'
import {Ocean} from '../src/swim.js'
const make=(crowd=1)=>new Ocean({crowd,floor:()=>-5.5,radius:()=>12,rocks:[[-4.35,-3.04,-7.4,1],[4.5,-3.4,-8.6,1.14]],current:(p,o)=>o.set(Math.sin(p.x),0,.3)})
const run=(o,seconds,each,view)=>{for(let i=0;i<seconds*60;i++){o.step(1/60,view);each?.(i)}}

test('fish stay finite, in the water and mostly apart for a minute',()=>{
 const o=make();let bad=0,crossed=0,n=0
 run(o,60,i=>{
 for(const f of o.fish){
 if(![f.p.x,f.p.y,f.p.z,f.yaw,f.speed,...f.lag,f.lagY,f.open,f.bendT].every(Number.isFinite))bad++
 if(f.p.y<-5.6||f.p.y>7.5||Math.hypot(f.p.x,f.p.z)>27)bad++
 }
 if(i%60===0)for(const f of o.fish)for(const g of f.near){n++;if(f.p.distanceTo(g.p)<.18*(f.size+g.size))crossed++}
 })
 assert.equal(bad,0);assert.ok(crossed/n<.03,`${crossed}/${n} pairs overlap`)
})
test('a shoal agrees on a heading but is not in lockstep',()=>{
 const o=make(),s=o.schools.find(s=>s.id===9);let sum=0,k=0
 // Compare neighbours: a loose shoal may mill as a whole.
 run(o,30,i=>{if(i>300&&i%30===0){const m=s.members.filter(f=>!f.burst);for(const f of m)for(const g of f.near)if(g.school===s){sum+=f.forward.dot(g.forward);k++}}})
 const mean=sum/k;assert.ok(mean>.45&&mean<.995,'local alignment '+mean)
})
test('a fast start bends, bolts, coasts with folded fins and spreads',()=>{
 const o=make();run(o,5)
 const s=o.schools.find(s=>s.id===8),f=s.members.reduce((a,b)=>b.near.length>a.near.length?b:a)
 for(const g of s.members){g.cool=0;g.burst=0;g.alarm=0}
 const from=f.p.clone().add(new V(.3,0,0)),start=f.p.clone();o.alarms=0
 o.startle(f,from);let bend=0,fast=0,shut=1,far=0,lag=0
 run(o,1.2,()=>{bend=Math.max(bend,Math.abs(f.bendH));fast=Math.max(fast,f.speed);shut=Math.min(shut,f.open);far=Math.max(far,f.p.distanceTo(start));lag=Math.max(lag,Math.abs(f.lag[2]))})
 assert.ok(bend>.6,'bend '+bend);assert.ok(fast>f.cruise*2.5,'speed '+fast);assert.ok(shut<.25,'fins '+shut)
 assert.ok(far>f.size*1.2,'distance '+far);assert.ok(lag>.1,'filaments '+lag);assert.ok(o.alarms>5,'alarm reached '+o.alarms)
})
test('ordinary turns and climbs flex the body, tail after head',()=>{
 const o=make();let turn=0,climb=0,lag=0,n=0;const roamers=o.fish.filter(f=>f.kind==='roam')
 run(o,40,()=>{for(const f of roamers)if(!f.burst){
 if(Math.abs(f.yawRate)>.8){turn+=Math.abs(f.bendH);lag+=Math.abs(f.bendH-f.bendT);n++}
 climb=Math.max(climb,Math.abs(f.archH))
 }})
 assert.ok(n>100);assert.ok(turn/n>.4,'bend '+turn/n);assert.ok(lag/n>.03,'tail lag '+lag/n);assert.ok(climb>.2,'arch '+climb)
})
test('no two fish of a shoal share a stroke',()=>{
 const o=make();run(o,5)
 const list=o.fish.filter(f=>f.kind==='shoal'),was=list.map(f=>f.cadence),amp=list.map(()=>0);let n=0
 run(o,20,()=>{n++;list.forEach((f,i)=>amp[i]+=f.amp)})
 const spread=v=>{const m=v.reduce((a,b)=>a+b)/v.length;return Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)/m}
 for(const s of o.schools.filter(s=>s.kind==='shoal'&&s.members.length>9)){
 const at=list.map((f,i)=>i).filter(i=>list[i].school===s)
 const beat=spread(at.map(i=>list[i].cadence-was[i])),width=spread(at.map(i=>amp[i]/n))
 console.log('species',s.id,'beat',beat.toFixed(2),'width',width.toFixed(2))
 assert.ok(beat>.1,'beat rates too alike: '+beat);assert.ok(width>.12,'strokes too alike: '+width)
 }
})
test('clownfish never leave their anemone',()=>{
 const o=make(),s=o.schools[0];let far=0
 run(o,60,()=>{for(const f of s.members)far=Math.max(far,f.p.distanceTo(s.home))})
 assert.ok(far<2.4,'strayed '+far)
})
test('a full tank costs little per frame',()=>{
 const o=make();run(o,1);const t=performance.now();run(o,5);const ms=(performance.now()-t)/300
 assert.ok(ms<6,ms+' ms');console.log(o.fish.length,'fish',ms.toFixed(2),'ms/frame')
})
