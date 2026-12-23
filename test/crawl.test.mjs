import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three/webgpu'
import {Floor,FIRST,critterNames} from '../src/crawl.js'
const rocks=[[-4.35,-3.04,-7.4,1],[4.5,-3.4,-8.6,1.14],[8.5,-3.7,1.5,1.35],[-7.6,-3.55,3,1.22],[1,-3.65,9,1.35],[.7,-4.35,-11.4,.95]]
const sand=(x,z)=>-5.5+.1*Math.sin(x)
const perch=(x,z)=>{for(const [X,y,Z,s] of rocks){const d=Math.hypot(x-X,z-Z)/s;if(d<1.6)return {y:y-d*d*.4,n:new V((x-X)*.4,1,(z-Z)*.4).normalize()}}return {y:sand(x,z),n:new V(0,1,0)}}
const make=()=>new Floor({perch,sand,rocks,weeds:[[-4,-4,-6.3],[4,-4,-7.4]],radius:()=>12})
test('every kind is present and settled on something',()=>{
 const o=make(),ids=new Set(o.list.map(f=>f.id-FIRST))
 assert.equal(ids.size,critterNames.length)
 for(const f of o.list)if(['walk','side','creep'].includes(f.kind))assert.ok(Math.abs(f.p.y-sand(f.p.x,f.p.z))<1e-6)
})
test('ten minutes: finite, in the water, walkers out of the rocks',()=>{
 const o=make(),start=o.list.map(f=>f.p.clone());let inside=0,walked=0
 for(let i=0;i<600*20;i++){
 o.step(1/20,{eye:new V(0,0,0)})
 for(const f of o.list){
 assert.ok([f.p.x,f.p.y,f.p.z,f.yaw,f.q.w,f.gait].every(Number.isFinite))
 assert.ok(f.p.y>-6.3&&f.p.y<5.5,f.id+' y '+f.p.y);assert.ok(Math.hypot(f.p.x,f.p.z)<13.5,f.id+' out '+Math.hypot(f.p.x,f.p.z))
 if((f.kind==='walk'||f.kind==='side')&&rocks.some(([x,,z,s])=>Math.hypot(f.p.x-x,f.p.z-z)<1.7*s))inside++
 }}
 o.list.forEach((f,i)=>{if(f.kind==='walk'&&f.p.distanceTo(start[i])>.2)walked++})
 assert.equal(inside,0);assert.ok(walked>2,'walked '+walked)
})
test('garden eels hide from a close camera and come back',()=>{
 const o=make(),eel=o.list.find(f=>f.id===FIRST+21),y=eel.p.y
 for(let i=0;i<30;i++)o.step(1/30,{eye:eel.home.clone().add(new V(0,.4,.5))})
 assert.ok(eel.p.y<y-.3);for(let i=0;i<300;i++)o.step(1/30,{eye:new V(0,3,9)})
 assert.ok(eel.p.y>y-.05)
})
