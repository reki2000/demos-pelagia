// Rendering tiers. A tier is fixed at load time; "auto" also scales resolution
// while running, because that is the only setting that can change for free.
const tiers={
 low:{label:'低',pixels:900000,dpr:1,msaa:0,dof:8,shafts:8,shadow:512,taps:2,solidShadow:false,shaftShadow:false,crowd:.3,dust:900,strands:.4,near:.17,hero:72},
 medium:{label:'中',pixels:2000000,dpr:1.5,msaa:4,dof:14,shafts:12,shadow:1024,taps:3,solidShadow:true,shaftShadow:false,crowd:.62,dust:2600,strands:.7,near:.1,hero:112},
 high:{label:'高',pixels:3600000,dpr:2,msaa:4,dof:26,shafts:20,shadow:2048,taps:5,solidShadow:true,shaftShadow:true,crowd:1,dust:5200,strands:1,near:.065,hero:112}
}
export const params=new URLSearchParams(location.search)
const store={
 get(){try{return localStorage.getItem('pelagia-quality')}catch{return null}},
 set(v){try{localStorage.setItem('pelagia-quality',v)}catch{}}
}
export const choices=[['auto','自動'],...Object.entries(tiers).map(([k,v])=>[k,v.label])]
const valid=v=>v==='auto'||v in tiers?v:null
export const choice=valid(params.get('q'))||valid(store.get())||'auto'
function guess(){
 const touch=matchMedia('(pointer: coarse)').matches,cores=navigator.hardwareConcurrency||4,memory=navigator.deviceMemory||8
 if(params.has('gl')||cores<=4||memory<=4)return 'low'
 return touch||cores<8?'medium':'high'
}
export const tier=choice==='auto'?guess():choice
export const Q=tiers[tier]
export function choose(v){
 store.set(v)
 const url=new URL(location.href)
 // An explicit ?q= would otherwise override the new choice.
 if(url.searchParams.has('q'))url.searchParams.set('q',v)
 if(url.href===location.href)location.reload()
 else location.replace(url)
}
// Resolution governor for "auto". Returns true when the scale changed.
export const governor={scale:1,time:0,frames:0,good:0,
 tick(dt){
 if(choice!=='auto'||document.hidden||dt<=0||dt>.5)return false
 this.time+=dt;this.frames++
 if(this.time<1.5)return false
 const ms=this.time/this.frames*1000,before=this.scale
 this.time=this.frames=0
 if(ms>23){this.scale=Math.max(.5,this.scale*.85);this.good=0}
 // Recover slowly, and stop trying after it has proved too much twice.
 else if(ms<17.5&&this.scale<1&&++this.good>5&&(this.retries=(this.retries||0)+1)<3){this.scale=Math.min(1,this.scale*1.12);this.good=0}
 return this.scale!==before
 }}
