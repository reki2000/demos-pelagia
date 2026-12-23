import * as T from 'three/webgpu'
import {positionWorld,cameraPosition,positionView,positionGeometry,texture,uv,vec2,vec3,vec4,float,sin,cos,uniform,mix,abs,pow,attribute,varying,cameraViewMatrix,cameraProjectionMatrix,screenCoordinate,fract,instanceIndex} from 'three/tsl'
import {Q} from './quality.js'
const V=T.Vector3
export const clock=uniform(0),SURFACE=8,FLOOR=-5.5
export const FOV=44,NEAR=.1,FAR=90,focal=.5/Math.tan(FOV/2*Math.PI/180)
export const sunDir=new V(-.42,.80,-.43).normalize()
const sun=vec3(...sunDir.toArray())
// The same sun seen from above the surface, bent back by refraction.
const air=new V(sunDir.x*1.33,0,sunDir.z*1.33);air.y=Math.sqrt(Math.max(.05,1-air.lengthSq()))

// One tiling map: R = refracted-light caustics, G and B = smooth noise.
function waterMap(){
 const n=256,rnd=(s=>()=>((s=s*16807%2147483647)/2147483647))(77),tau=Math.PI*2
 const waves=[],soft=[]
 for(let i=0;i<22;i++){
 const a=rnd()*tau,k=2+rnd()*5
 waves.push([Math.round(Math.cos(a)*k),Math.round(Math.sin(a)*k),rnd()*tau,.55+rnd()*.6])
 }
 for(let i=0;i<44;i++){
 const a=rnd()*tau,k=1+Math.pow(rnd(),1.7)*13
 soft.push([Math.round(Math.cos(a)*k),Math.round(Math.sin(a)*k),rnd()*tau,1/Math.pow(k,.85),i%2])
 }
 const light=new Float32Array(n*n),m=n*2
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){
 const x=i/m,y=j/m;let gx=0,gy=0
 for(const [a,b,c,w] of waves){const s=Math.cos((a*x+b*y)*tau+c)*w/Math.hypot(a,b,.5);gx+=a*s;gy+=b*s}
 const px=(x+gx*.0135+2)*n,py=(y+gy*.0135+2)*n,ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy
 for(const [u,v,w] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]])light[(iy+v)%n*n+(ix+u)%n]+=w/4
 }
 const data=new Uint16Array(n*n*4),half=T.DataUtils.toHalfFloat
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
 const k=j*n+i,c=[0,0]
 for(const [a,b,p,w,q] of soft)c[q]+=Math.sin((a*i+b*j)/n*tau+p)*w
 data.set([Math.min(1,light[k]*.235),.5+c[0]*.165,.5+c[1]*.165,1].map(v=>half(Math.min(1,Math.max(0,v)))),k*4)
 }
 const t=new T.DataTexture(data,n,n,T.RGBAFormat,T.HalfFloatType)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
 return t
}
const map=waterMap()
export const noise=p=>texture(map,p)
// Slide a point along the sun direction to the surface, so that every material
// reads the same light pattern and beams line up with the caustics below them.
const alongSun=p=>p.xz.sub(vec2(sunDir.x/sunDir.y,sunDir.z/sunDir.y).mul(p.y))
export function caustic(p){
 const q=alongSun(p).mul(.17),s=clock
 const a=texture(map,q.add(vec2(s.mul(.026),s.mul(.018)))).r
 const b=texture(map,vec2(q.x.mul(.83).sub(q.y.mul(.62)),q.x.mul(.62).add(q.y.mul(.83))).sub(vec2(s.mul(.017),s.mul(.028)))).r
 return a.min(b).mul(p.y.add(9).div(17).clamp(.25,1).mul(4.6))
}
export function beam(p){
 const q=alongSun(p),s=clock
 const a=texture(map,q.mul(.085).add(vec2(s.mul(.0035),0))).level(2).g
 const b=texture(map,q.mul(.29).sub(vec2(0,s.mul(.006)))).level(2).b
 return a.mul(.55).add(b.mul(.45)).smoothstep(.52,.74)
}
export function waterTint(dir){
 const up=dir.y
 let c=mix(vec3(.002,.036,.095),vec3(.003,.088,.255),up.smoothstep(-.65,.06))
 c=mix(c,vec3(.008,.24,.47),up.smoothstep(.0,.8).mul(.85))
 const toward=dir.dot(sun).mul(.5).add(.5)
 return c.add(vec3(.018,.22,.25).mul(pow(toward,7)))
}
// The only place where distance changes colour: red goes first, then green, and
// what is lost is replaced by the water seen in that direction.
export function submerge(rgb,haze=1,p=positionWorld){
 const ray=p.sub(cameraPosition),d=ray.length(),dir=ray.div(d.max(.001))
 const cloud=texture(map,p.xz.mul(.021).add(vec2(clock.mul(.0021),p.y.mul(.03)))).level(2).g
 const silt=p.y.smoothstep(FLOOR+2.4,FLOOR).mul(.22)
 const dense=d.mul(d.mul(.018).add(1)).mul(cloud.mul(.9).add(.5).add(silt)).mul(haze)
 const through=vec3(dense.mul(-.088).exp(),dense.mul(-.037).exp(),dense.mul(-.03).exp())
 return rgb.mul(through).add(waterTint(dir).mul(vec3(1).sub(through)))
}

// Everything that casts a shadow is drawn once from the sun; the map stores how
// far toward the sun the first surface is.
const span=15,side=new V().crossVectors(new V(0,1,0),sunDir).normalize(),rise=new V().crossVectors(sunDir,side)
const shadowRT=new T.RenderTarget(Q.shadow,Q.shadow,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true})
const shadowCam=new T.OrthographicCamera(-span,span,span,-span,.1,80),middle=uniform(new V())
export const shadowScene=new T.Scene();shadowScene.background=new T.Color(0,0,0)
const sunHeight=p=>p.sub(middle).dot(sun)
export function shadowMaterial(position){
 const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
 if(position)m.positionNode=position
 m.colorNode=vec3(sunHeight(positionWorld).add(40));m.fog=false
 return m
}
export function shade(p,taps=Q.taps,bias=.16,blur=.11){
 const r=p.sub(middle),s=vec2(...[side,rise].map(a=>r.dot(vec3(...a.toArray())))).div(span*2),h=r.dot(sun).add(40+bias)
 const read=c=>texture(shadowRT.texture,c.div(Q.shadow)).level(0).r.sub(h).smoothstep(0,.12)
 let sum=float(0)
 for(let i=0;i<taps;i++){
 const a=i*2.39996,k=taps>1?Math.sqrt((i+.5)/taps)*blur/span:0
 const c=vec2(s.x.add(.5+Math.cos(a)*k),float(.5+Math.sin(a)*k).sub(s.y)).mul(Q.shadow)
 if(taps===1){sum=sum.add(read(c));continue}
 // Compare first, then interpolate: depths themselves must not be blended.
 const g=c.sub(.5).floor(),f=c.sub(.5).sub(g),o=(x,y)=>read(g.add(vec2(x+.5,y+.5)))
 sum=sum.add(mix(mix(o(0,0),o(1,0),f.x),mix(o(0,1),o(1,1),f.x),f.y))
 }
 const inside=abs(s).x.max(abs(s).y).smoothstep(.44,.5).oneMinus()
 return sum.div(taps).mul(inside).oneMinus()
}
export function drawShadows(renderer,camera){
 const f=new V(0,0,-1).applyQuaternion(camera.quaternion)
 const c=camera.position.clone().add(f.setY(0).multiplyScalar(8)).setY(-2)
 // Whole-texel steps keep the edges from crawling as the camera moves.
 const cell=span*2/Q.shadow,a=c.dot(side),b=c.dot(rise)
 c.addScaledVector(side,Math.round(a/cell)*cell-a).addScaledVector(rise,Math.round(b/cell)*cell-b)
 middle.value.copy(c)
 shadowCam.position.copy(c).addScaledVector(sunDir,40);shadowCam.up.copy(rise);shadowCam.lookAt(c);shadowCam.updateMatrixWorld()
 const target=renderer.getRenderTarget()
 renderer.setRenderTarget(shadowRT);renderer.render(shadowScene,shadowCam);renderer.setRenderTarget(target)
}
// Light arriving at a surface; n may be null when a photo already holds shading.
export function sunlight(p,n,{taps=Q.taps,bias=.16,glow=1}={}){
 const direct=n?n.dot(sun).mul(.8).add(.2).max(0):float(.72)
 const sky=n?n.y.mul(.5).add(.5):float(.6)
 const lit=direct.mul(shade(p,taps,bias)).mul(caustic(p).mul(glow).add(.5))
 const height=p.y.smoothstep(FLOOR,SURFACE).mul(.45).add(.78)
 return vec3(.27,.42,.53).add(vec3(.20,.24,.25).mul(sky)).add(vec3(.92,1.02,1.0).mul(lit)).mul(height)
}

// Slow surge shared by weeds, corals, particles and fish. Keep both in step.
export const surge=p=>{
 const a=clock.mul(.95).add(p.x.mul(.21)).add(p.z.mul(.16))
 return vec3(sin(a).add(sin(a.mul(.43).add(1.7)).mul(.6)),sin(a.mul(1.6).add(p.x.mul(.5))).mul(.12),cos(a.mul(.81).add(p.z.mul(.13))).mul(.55))
}
export function surgeAt(p,out,t=clock.value){
 const a=t*.95+p.x*.21+p.z*.16
 return out.set(Math.sin(a)+Math.sin(a*.43+1.7)*.6,Math.sin(a*1.6+p.x*.5)*.12,Math.cos(a*.81+p.z*.13)*.55)
}

export function dome(scene){
 const m=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false})
 const dir=positionWorld.sub(cameraPosition).normalize(),tint=waterTint(dir)
 const d=float(SURFACE).sub(cameraPosition.y).div(dir.y.max(.03)),hit=cameraPosition.xz.add(dir.xz.mul(d)),s=clock
 const lod=d.mul(.05).clamp(0,5)
 // Each octave is two sheets drifting against each other, so crests form and
 // dissolve instead of sliding past as one rigid picture.
 const swell=(f,vx,vz,bias)=>{
 const q=hit.mul(f),v=vec2(s.mul(vx*f),s.mul(vz*f)),turned=vec2(q.y.mul(.94).add(q.x.mul(.34)),q.x.mul(.94).sub(q.y.mul(.34)))
 return texture(map,q.add(v)).level(bias).gb.add(texture(map,turned.sub(v.mul(.83)).add(.37)).level(bias).bg).sub(1).mul(.7)
 }
 const slope=swell(.034,.95,.6,lod.mul(.5)).mul(.8).add(swell(.11,-.75,.62,lod).mul(1.05)).add(swell(.31,.5,.42,lod.mul(1.3)).mul(.75))
 const n=vec3(slope.x,-1,slope.y).normalize(),c=dir.dot(n).negate()
 const s2=c.mul(c).oneMinus().mul(1.769)
 const open=s2.smoothstep(.62,1.07).oneMinus()
 const out=dir.mul(1.33).add(n.mul(c.mul(1.33).sub(s2.oneMinus().max(0).sqrt())))
 const aim=out.dot(vec3(...air.toArray())).max(0)
 const sky=vec3(.30,.66,.86).add(vec3(1,.96,.82).mul(pow(aim,260).mul(9).add(pow(aim,14).mul(.75))))
 const bounce=dir.sub(n.mul(dir.dot(n).mul(2)))
 const mirror=waterTint(bounce).mul(1.15).add(vec3(.12,.5,.6).mul(slope.x.add(slope.y).smoothstep(.1,.6)))
 const seen=mix(mirror,sky,open)
 const far=vec3(d.mul(-.06).exp(),d.mul(-.026).exp(),d.mul(-.022).exp())
 m.colorNode=mix(tint,seen,far.mul(dir.y.smoothstep(.02,.12)))
 const o=new T.Mesh(new T.SphereGeometry(86,48,32),m);o.frustumCulled=false;o.renderOrder=-18;scene.add(o)
 return camera=>{o.position.copy(camera.position)}
}

// Suspended matter, wrapped around the camera so it never runs out.
export function particles(scene){
 const layers=[
 {n:Q.dust,box:[15,11,15],size:[.004,.011],glow:.75},
 {n:Q.dust*.16|0,box:[9,7,9],size:[.01,.026],glow:.6},
 {n:Q.dust*.006|0,box:[3.4,2.6,3.4],size:[.006,.016],glow:.26},
 {n:Q.dust*.3|0,box:[22,2,22],size:[.007,.017],glow:.7,silt:true}]
 for(const {n,box,size,glow,silt} of layers){
 const seed=new Float32Array(n*4);for(let i=0;i<seed.length;i++)seed[i]=Math.random()
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3])
 g.setAttribute('seed',new T.InstancedBufferAttribute(seed,4));g.instanceCount=n
 const m=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false})
 const r=attribute('seed','vec4'),b=vec3(...box),phase=r.w.mul(40)
 const drift=vec3(sin(clock.mul(.31).add(phase)).mul(.16),clock.mul(r.w.mul(.03).add(silt?.0:.012)).negate().add(sin(clock.mul(.5).add(phase)).mul(.08)),cos(clock.mul(.27).add(phase)).mul(.16))
 const free=r.xyz.mul(b).add(drift).add(surge(r.xyz.mul(b)).mul(.16))
 const o=silt?vec3(cameraPosition.x,FLOOR+1.0,cameraPosition.z):cameraPosition
 const centre=free.sub(o).add(b.mul(.5)).mod(b).sub(b.mul(.5)).add(o)
 const view=cameraViewMatrix.mul(vec4(centre,1)).xyz,dist=view.z.negate()
 // Circle of confusion grows toward the lens; the same light is spread wider.
 const real=r.w.mul(r.w).mul(size[1]-size[0]).add(size[0])
 const blur=abs(dist.sub(focus).div(dist.max(.2)).div(focus)).mul(.05).mul(dist.min(3)).min(.034)
 const radius=real.add(blur)
 const pos=varying(centre,'vCentre'+n+(silt?'s':'')),q=positionGeometry.xy
 m.vertexNode=cameraProjectionMatrix.mul(vec4(view.add(vec3(q.mul(vec2(radius,radius.mul(r.x.mul(.5).add(.7)))),0)),1))
 const power=varying(real.div(radius).pow(1.35)),disc=varying(blur.div(radius)),depth=varying(dist),k=q.length()
 const soft=mix(k.smoothstep(.1,1).oneMinus(),k.smoothstep(.82,1).oneMinus().mul(k.mul(.35).add(.65)),disc)
 const lit=beam(pos).mul(1.7).add(.4)
 m.colorNode=submerge((silt?vec3(.75,.72,.6):mix(vec3(.62,.86,.9),vec3(.9,.8,.58),r.y.step(.8))).mul(lit),1,pos)
 m.opacityNode=soft.mul(power).mul(glow).mul(lit.min(1)).mul(depth.smoothstep(.15,.5)).mul(depth.smoothstep(box[0]*.3,box[0]*.5).oneMinus())
 const o3=new T.Mesh(g,m);o3.frustumCulled=false;o3.renderOrder=30;scene.add(o3)
 }
}

export const focus=uniform(7)
// Lens and water column, resolved in linear light.
export function waterPass(renderer,scene,camera){
 const rt=new T.RenderTarget(1,1,{type:T.HalfFloatType,samples:Q.msaa,depthTexture:new T.DepthTexture(1,1)})
 const post=new T.MeshBasicNodeMaterial({depthTest:false,depthWrite:false}),quad=new T.QuadMesh(post)
 const dims=uniform(new T.Vector2(1,1)),origin=uniform(new V()),direction=uniform(new T.Matrix3()),lens=uniform(focal)
 const coord=uv(),plane=coord.sub(.5).mul(vec2(dims.x.div(dims.y),-1)).div(lens)
 const sight=direction.mul(vec3(plane,-1)),ray=sight.normalize()
 const rangeAt=c=>texture(rt.depthTexture,c).x.mul(NEAR-FAR).add(FAR).reciprocal().mul(NEAR*FAR)
 const px=dims.y.div(850),depth=rangeAt(coord)
 // Signed circle of confusion in pixels; negative is in front of the subject.
 const coc=z=>{const c=z.sub(focus).div(z.max(.3));return c.sign().mul(abs(c).sub(.1).max(0)).mul(5.2).clamp(-11,4.6)}
 const wobble=texture(map,coord.mul(1.7).add(vec2(clock.mul(.011),clock.mul(-.008)))).level(1).gb.sub(.5).mul(depth.smoothstep(4,24)).mul(.0022)
 const here=coord.add(wobble),own=coc(depth)
 let near=float(0)
 for(let i=0;i<5;i++){const a=i*1.2566+.4;near=near.max(coc(rangeAt(here.add(vec2(Math.cos(a),Math.sin(a)).mul(px.mul(5)).div(dims)))).negate())}
 const jitter=fract(fract(screenCoordinate.xy.dot(vec2(.06711056,.00583715))).mul(52.9829189))
 const reach=abs(own).max(near).max(Q.msaa?.25:.55)
 let sum=texture(rt.texture,here).rgb,weight=float(1)
 for(let i=0;i<Q.dof;i++){
 const k=Math.sqrt((i+.6)/Q.dof),a=jitter.mul(Q.dof>10?.8:0).add(i*2.39996),dist=reach.mul(k)
 const p=here.add(vec2(cos(a),sin(a)).mul(dist).mul(px).div(dims))
 const z=rangeAt(p),c=coc(z)
 // Sharp things must not smear, and the background must not leak over them.
 const size=z.greaterThan(depth).select(abs(c).min(reach),abs(c)).max(Q.msaa?.25:.55)
 const w=size.sub(dist).add(1).clamp(0,1)
 sum=sum.add(texture(rt.texture,p).rgb.mul(w));weight=weight.add(w)
 }
 let col=sum.div(weight)
 // Sunbeams: brighter toward the sun, stopped by the first surface.
 const length=depth.mul(sight.length()).min(24)
 // Their light is soft, so it is gathered at half resolution and spread back
 // over pixels at a similar distance.
 let shafts=float(0)
 for(let i=0;i<Q.shafts;i++){
 const p=origin.add(ray.mul(length.mul(jitter.sub(.5).mul(.4).add(i+.5).div(Q.shafts))))
 let light=beam(p).mul(p.y.smoothstep(FLOOR-3,SURFACE).mul(.85).add(.15))
 if(Q.shaftShadow)light=light.mul(shade(p,1,.1))
 shafts=shafts.add(light)
 }
 const half=new T.RenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false})
 const thin=new T.MeshBasicNodeMaterial({depthTest:false,depthWrite:false}),gather=new T.QuadMesh(thin),small=uniform(new T.Vector2(1,1))
 thin.colorNode=vec3(shafts.div(Q.shafts),depth,0)
 const cell=coord.mul(small).sub(.5),base=cell.floor(),part=cell.sub(base)
 let glow=float(0),share=float(0)
 for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]]){
 const s=texture(half.texture,base.add(vec2(x+.5,y+.5)).div(small)).rg
 const w=(x?part.x:part.x.oneMinus()).mul(y?part.y:part.y.oneMinus()).add(.001).div(abs(s.y.sub(depth)).div(depth).mul(12).add(1))
 glow=glow.add(s.x.mul(w));share=share.add(w)
 }
 const phase=ray.dot(sun).mul(.5).add(.5).pow(3).mul(1.5).add(.42)
 col=col.add(vec3(.22,.82,.95).mul(glow.div(share)).mul(length.mul(-.075).exp().oneMinus()).mul(phase).mul(.36))
 const edge=coord.sub(.5).mul(vec2(1,.85)).length()
 col=col.mul(edge.smoothstep(.35,.85).mul(-.34).add(1))
 const grain=fract(sin(screenCoordinate.xy.add(fract(clock.mul(7.13)).mul(311)).dot(vec2(41.3,289.1))).mul(25731.7)).sub(.5)
 col=col.add(col.add(.02).sqrt().mul(grain).mul(.014))
 // Gentle shoulder so sunlit sand keeps its texture.
 post.colorNode=col.max(0).div(col.max(0).mul(.22).add(1)).mul(1.1)
 return ()=>{
 drawShadows(renderer,camera)
 const out=renderer.getRenderTarget(),size=out?dims.value.set(out.width,out.height):renderer.getDrawingBufferSize(dims.value)
 if(rt.width!==size.x||rt.height!==size.y){rt.setSize(size.x,size.y);small.value.set(Math.ceil(size.x/2),Math.ceil(size.y/2));half.setSize(small.value.x,small.value.y)}
 renderer.setRenderTarget(rt);renderer.render(scene,camera)
 origin.value.copy(camera.position);direction.value.setFromMatrix4(camera.matrixWorld);lens.value=focal*camera.zoom
 renderer.setRenderTarget(half);gather.render(renderer)
 renderer.setRenderTarget(out);quad.render(renderer)
 }
}
