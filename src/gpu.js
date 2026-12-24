// Which graphics hardware draws the reef, and what else the browser offers.
// A page cannot list the adapters of a machine. It can only ask with different
// wishes and compare the answers, so equal answers are shown once.
const KEY='pelagia-gpu',wishes={default:{},fast:{powerPreference:'high-performance'},saving:{powerPreference:'low-power'},software:{forceFallbackAdapter:true}}
export const saved={
 get(){try{const v=localStorage.getItem(KEY);return v==='webgl'||v in wishes?v:null}catch{return null}},
 set(v){try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}}
}
const brands={nvidia:'NVIDIA',amd:'AMD',intel:'Intel',apple:'Apple',qualcomm:'Qualcomm',arm:'Arm',microsoft:'Microsoft',google:'Google','img-tec':'Imagination',samsung:'Samsung'}
const isSoftware=(info,adapter)=>!!(info.isFallbackAdapter??adapter?.isFallbackAdapter)||/swiftshader|llvmpipe|lavapipe|basic render/i.test([info.architecture,info.description,info.device].join(' '))
// Browsers fill in different parts of this, and may leave all of it empty.
export function adapterName(info={},adapter){
 const brand=brands[info.vendor?.toLowerCase()]||info.vendor||'',words=s=>(s||'').split(/[-_ ]/).filter(Boolean).map(w=>/\d/.test(w)&&w.length<6?w.toUpperCase():w[0].toUpperCase()+w.slice(1)).join(' ')
 let name=info.description||(/^(0x)?[0-9a-f]+$/i.test(info.device||'0')?'':info.device)||words(info.architecture)
 if(brand&&!name.toLowerCase().includes(brand.toLowerCase()))name=(brand+' '+name).trim()
 if(/swiftshader/i.test(name))name='SwiftShader'
 return (name||'名称非公開の GPU')+(isSoftware(info,adapter)?'（CPU で描画）':'')
}
// "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x2504) Direct3D11 vs_5_0 ps_5_0, D3D11)"
export function webglName(text=''){
 if(/swiftshader/i.test(text))return 'SwiftShader（CPU で描画）'
 let s=text.trim();const angle=/^ANGLE \((.*)\)$/.exec(s)
 if(angle){const parts=angle[1].split(/, (?![^(]*\))/);s=parts[1]||parts[0]}
 s=s.replace(/^ANGLE Metal Renderer: /,'').replace(/ Direct3D.*$/,'').replace(/ \(0x[0-9a-f]+\)/ig,'').replace(/^Vulkan [\d.]+ \((.*)\)$/,'$1').replace(/^(Mesa )?(DRI )?/,'').replace(/ ?\((R|TM)\)/g,'').replace(/\s+/g,' ').trim()
 return (s||'名称非公開の GPU')+(/llvmpipe|basic render/i.test(s)?'（CPU で描画）':'')
}
const infoOf=async a=>a.info||await a.requestAdapterInfo?.()||{}
const ask=async wish=>{try{return await navigator.gpu?.requestAdapter(wishes[wish])||null}catch{return null}}
// Two chips can share a name when details are withheld; their limits still differ.
async function describe(adapter){
 const info=await infoOf(adapter),limits=[];for(const k in adapter.limits)limits.push(adapter.limits[k])
 return {api:'WebGPU',name:adapterName(info,adapter),id:JSON.stringify([info.vendor,info.architecture,info.device,info.description,isSoftware(info,adapter),limits,[...adapter.features].sort()])}
}
// A device on the wished-for adapter, or null when only WebGL is left.
export async function open(wish,features){
 const adapter=await ask(wish in wishes?wish:'default')||(wish&&wish!=='default'?await ask('default'):null)
 if(!adapter)return null
 const about=await describe(adapter)
 try{return {about,device:await adapter.requestDevice({requiredFeatures:features.filter(f=>adapter.features.has(f))})}}catch(e){console.warn(e);return null}
}
export function describeWebGL(gl){
 const ext=gl.getExtension('WEBGL_debug_renderer_info')
 return {api:'WebGL 2',name:webglName(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)),id:'webgl'}
}
// Everything that can be switched to, with the present one marked.
export async function choices(current){
 const list=[]
 for(const wish in wishes){
 const a=await ask(wish);if(!a)continue
 const d=await describe(a);if(!list.some(o=>o.id===d.id))list.push({...d,wish})
 }
 if(current.id==='webgl')list.push({...current,wish:'webgl'})
 else{
 const gl=document.createElement('canvas').getContext('webgl2')
 if(gl){list.push({...describeWebGL(gl),wish:'webgl'});gl.getExtension('WEBGL_lose_context')?.loseContext()}
 }
 for(const o of list)o.current=o.id===current.id
 // Same name twice: say what tells them apart.
 const extra={fast:'高性能',saving:'省電力',default:'標準'}
 for(const o of list)if(o.api==='WebGPU'&&list.filter(q=>q.api===o.api&&q.name===o.name).length>1)o.note=extra[o.wish]
 return list
}
export function choose(wish){
 saved.set(wish)
 const url=new URL(location.href);url.searchParams.delete('gl');url.searchParams.delete('buffer')
 if(url.href===location.href)location.reload()
 else location.replace(url)
}
