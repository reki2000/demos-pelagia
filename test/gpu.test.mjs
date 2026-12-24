import {test} from 'node:test'
import assert from 'node:assert/strict'
import {adapterName,webglName,choices,open} from '../src/gpu.js'
test('hardware names are readable',()=>{
 assert.equal(adapterName({vendor:'nvidia',architecture:'ampere'}),'NVIDIA Ampere')
 assert.equal(adapterName({vendor:'intel',architecture:'gen-12lp'}),'Intel Gen 12LP')
 assert.equal(adapterName({vendor:'apple',architecture:'metal-3',device:'',description:''}),'Apple Metal 3')
 assert.equal(adapterName({vendor:'nvidia',device:'0x2504',description:'NVIDIA GeForce RTX 3060'}),'NVIDIA GeForce RTX 3060')
 assert.equal(adapterName({vendor:'google',architecture:'swiftshader'}),'SwiftShader（CPU で描画）')
 assert.equal(adapterName({}),'名称非公開の GPU')
 assert.equal(webglName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)'),'NVIDIA GeForce RTX 3060')
 assert.equal(webglName('ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)'),'Apple M1 Pro')
 assert.equal(webglName('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)'),'Intel UHD Graphics 620')
 assert.equal(webglName('ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)'),'Intel UHD Graphics 620 (KBL GT2)')
 assert.equal(webglName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'),'SwiftShader（CPU で描画）')
 assert.equal(webglName('Adreno (TM) 740'),'Adreno 740')
})
const card=(vendor,architecture,buffer=1)=>({info:{vendor,architecture},limits:{maxBufferSize:buffer},features:new Set(['a']),requestDevice:async d=>d})
const machine=pick=>{Object.defineProperty(globalThis,'navigator',{value:{gpu:{requestAdapter:async o=>pick(o)}},configurable:true});globalThis.document={createElement:()=>({getContext:()=>null})}}
test('two chips are listed once each, the present one marked',async()=>{
 machine(o=>o.forceFallbackAdapter?null:o.powerPreference==='low-power'?card('intel','gen-9'):card('nvidia','ampere'))
 const {about,device}=await open('saving',['a','b']);assert.deepEqual(device.requiredFeatures,['a'])
 const list=await choices(about)
 assert.deepEqual(list.map(o=>[o.name,o.wish,o.current]),[['NVIDIA Ampere','default',false],['Intel Gen 9','saving',true]])
})
test('one chip gives one entry; same-named chips are told apart',async()=>{
 machine(o=>o.forceFallbackAdapter?null:card('apple','metal-3'))
 assert.equal((await choices((await open(null,[])).about)).length,1)
 machine(o=>o.forceFallbackAdapter?null:card('amd','rdna-3',o.powerPreference==='low-power'?1:2))
 assert.deepEqual((await choices((await open(null,[])).about)).map(o=>o.note),['標準','省電力'])
})
test('a wish that cannot be met falls back, and no adapter means WebGL',async()=>{
 machine(o=>o.forceFallbackAdapter?null:card('arm','valhall'))
 assert.equal((await open('software',[])).about.name,'Arm Valhall')
 machine(()=>null);assert.equal(await open('fast',[]),null)
})
