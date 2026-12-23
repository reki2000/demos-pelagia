import * as T from 'three/webgpu'
import {positionWorld,cameraPosition,positionGeometry,normalGeometry,attribute,texture,uv,vec2,vec3,float,sin,cos,uniform,mix,abs,pow,varying} from 'three/tsl'
import {Q} from './quality.js'
import {clock,submerge,sunlight,waterTint,shadowScene,shadowMaterial,sunDir} from './water.js'
const V=T.Vector3
export const names='カクレクマノミ ナンヨウハギ キイロハギ ハシナガチョウチョウウオ タテジマキンチャクダイ チョウハン ニシキヤッコ ツノダシ キンギョハナダイ デバスズメダイ アケボノハゼ シリキルリスズメダイ トゲチョウチョウウオ フレームエンゼル ニセモチノウオ クレナイニセスズメ パウダーブルータン ヒフキアイゴ ムラサメモンガラ ミナミハコフグ マンジュウイシモチ プテラポゴン・カウデルニ オヤビッチャ ソメワケヤッコ ニシキテグリ ロイヤルグラマ ミスジリュウキュウスズメダイ ヨスジフエダイ ハマクマノミ クダゴンベ クギベラ ハナグロチョウチョウウオ'.split(' ')
// Shoulder (u,v), tip reach, fan half-angle, caudal joint, dorsal/ventral
// insertions at midbody, ray colour. Measurements in atlas percentages.
const anatomy=[
 [37,62,16,39,74,26,78,0xf16b22],[33,56,15,27,75,23,78,0x254cc0],
 [33,62,15,26,74,27,79,0xffdf44],[34,58,14,32,72,14,83,0xdeb469],
 [39,54,17,30,78,22,78,0x3262ae],[36,57,14,29,73,21,80,0xffde64],
 [36,54,16,28,76,21,77,0xfcb347],[34,57,14,26,57,32,79,0xeee3af],
 [30,55,16,29,66,29,71,0xff9563],[32,52,17,27,73,23,70,0x79c7bd],
 [28,51,13,24,79,35,67,0xf1d4bd],[30,55,15,29,70,25,74,0x3c72dd],
 [35,58,15,25,70,24,81,0xcccac1],[33,58,16,29,72,22,77,0xf76a20],
 [30,55,14,27,76,27,72,0x5597ac],[32,52,15,27,74,28,72,0xba49c7],
 [32,58,15,24,73,21,81,0x789ddd],[34,56,17,29,73,25,79,0xe7c944],
 [34,55,14,28,76,24,80,0x8e958c],[39,60,13,44,67,25,75,0xf3c645],
 [35,56,16,33,68,26,74,0xf2ae87],[32,53,17,30,56,27,71,0xc8b9a5],
 [31,53,17,28,71,22,78,0xacc5cf],[32,55,16,29,74,20,80,0xffdc43],
 [31,57,19,44,73,31,76,0x298cae],[29,55,16,30,73,25,76,0xae58b7],
 [31,57,16,30,71,21,77,0xc3d2dc],[32,56,18,23,75,27,73,0xfad265],
 [30,56,19,40,74,22,79,0xd94832],[37,56,17,38,77,32,71,0xdd8b73],
 [38,53,17,24,76,29,70,0x339b92],[35,56,15,29,76,17,80,0x7ad3c7]
]
function finMap(id,u,v){
 const [ax,, , ,joint,top,bottom]=anatomy[id]
 const tail=joint*.01
 const smooth=T.MathUtils.smoothstep
 const caudal=smooth(u,tail-.038,tail+.055)
 const taper=smooth(u,.47,tail)
 const nose=smooth(u,ax*.01-.105,ax*.01+.015)
 const back=top*.01+(.425-top*.01)*taper
 const belly=bottom*.01+(.576-bottom*.01)*taper
 const dorsal=smooth(back-v,-.044,.065)*nose*(1-caudal)
 const ventral=smooth(v-belly,-.044,.065)*nose*(1-caudal)
 return [dorsal,ventral,caudal]
}// Position along a trailing filament or streamer, 0 at its root and 1 at the tip.
const streamers={7:[.46,.98,0,.34],12:[.66,1,0,.32],8:[.76,1,0,1],10:[.2,.6,0,.3],21:[.7,1,0,1]}
function filament(id,u,v){
 const s=streamers[id];if(!s)return 0
 const smooth=T.MathUtils.smoothstep
 if(id===10)return smooth(.3-v,0,.24)*smooth(u,.16,.3)
 return smooth(u,s[0],s[1])*(v>=s[2]&&v<=s[3]?smooth(s[3]-v,0,.08):0)
}
// How each kind of fish drives itself: trunk wave, tail beat, dorsal and anal
// ripple, pectoral stroke. A boxfish hardly bends; a wrasse rows.
const gaits={default:[1,1,1,1],1:[.6,.95,1,1.45],2:[.6,.95,1,1.45],16:[.6,.95,1,1.45],14:[.42,.65,1,1.7],30:[.42,.65,1,1.7],18:[.5,.85,3.2,.8],19:[.0,.95,1.8,1.35],24:[.5,.7,1.5,1.5],0:[1.15,1,1.2,1.4],28:[1.15,1,1.2,1.4],27:[1.1,1.1,.7,.7],8:[1.1,1.15,.8,.8],9:[.9,1,1,1.2],10:[1.25,1,1.2,.8],29:[.7,.8,.8,.8]}
// How far the trunk bends in a turn, and how limp the tail membrane is.
const softness={default:[1,1],18:[.75,1.7],19:[.12,1.3],1:[1,1.25],2:[1,1.25],16:[1,1.25],27:[1,.85]}
// Share of the view height above which a fish gets the detailed mesh. Between
// that and Q.near a mesh half as dense looks the same.
const CLOSE=.14,MID=Q.near<CLOSE
function specimen(img,extra,id){
 const rows=[0,94,185,266,349,432,533],c=document.createElement('canvas'),ctx=c.getContext('2d'),r=id>>2
 let w=c.width=384,h=c.height=id>=24?1:Math.round((rows[r+1]-rows[r])*1.92)
 if(id>=24){
 const [x,y,bottom,width]=[[82,0,99,258],[468,0,100,267],[95,100,199,222],[451,101,199,284],[98,200,300,229],[441,200,292,302],[50,301,400,312],[486,293,400,217]][id-24]
 h=c.height=Math.ceil(384*(bottom-y)/width)+4
 const k=extra.width/800
 ctx.drawImage(extra,x*k,y*k,width*k,(bottom-y)*k,0,2,384,h-4)
 }else ctx.drawImage(img,-384*(id%4),-Math.round(rows[r]*1.92))
 const pixels=ctx.getImageData(0,0,w,h),d=pixels.data,queue=[],visited=new Uint8Array(w*h)
 function visit(k){
 if(visited[k]||k<0||k>=w*h)return
 visited[k]=1
 let v=Math.max(d[k*4],d[k*4+1],d[k*4+2])
 if(v<18){d[k*4+3]=0;queue.push(k)}
 }
 for(let i=0;i<w;i++){visit(i);visit(i+w*(h-1))}
 for(let i=0;i<h;i++){visit(i*w);visit(i*w+w-1)}
 while(queue.length){let k=queue.pop();visit(k+1);visit(k-1);visit(k+w);visit(k-w)}
 for(let j=0;j<h;j++){let a=-1;for(let i=0;i<w;i++){let k=4*(j*w+i)+3;if(d[k]){if(a>=0&&(i-a<17))for(let q=a+1;q<i;q++)d[4*(j*w+q)+3]=255;a=i}}}
 for(let i=0;i<w;i++){let a=-1;for(let j=0;j<h;j++){let k=4*(j*w+i)+3;if(d[k]){if(a>=0&&(j-a<22||id===0||id===1))for(let q=a+1;q<j;q++)d[4*(q*w+i)+3]=255;a=j}}}
 ctx.putImageData(pixels,0,0)
 const thumb=c.toDataURL()
 // Clip both sides to the same mask contour. Shared rim vertices stay
 // coincident during swimming, including on the snout and the fin tips.
 const edge=new Float32Array(w*h)
 for(let k=0;k<w*h;k++)edge[k]=d[4*k+3]&&k>=w&&k%w?Math.min(edge[k-1],edge[k-w])+1:0
 for(let k=w*h-1;k>=0;k--)edge[k]=k>=w*(h-1)||k%w===w-1?0:Math.min(edge[k],edge[k+1]+1,edge[k+w]+1)
 // Soften the stair-stepped mask, then cut the mesh along its half-way level.
 const soft=new Float32Array(w*h),pass=new Float32Array(w*h),R=2
 for(let k=0;k<w*h;k++)soft[k]=d[4*k+3]?1:0
 for(let n=0;n<2;n++){
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0;for(let i=-R;i<=R;i++)s+=soft[y*w+Math.min(w-1,Math.max(0,x+i))];pass[y*w+x]=s/(2*R+1)}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0;for(let i=-R;i<=R;i++)s+=pass[Math.min(h-1,Math.max(0,y+i))*w+x];soft[y*w+x]=s/(2*R+1)}
 }
 function build(nx){
 const pos=[],uvs=[],idx=[],weights=[],geo=new T.BufferGeometry()
 const ny=Math.ceil(nx*h/w),stride=nx+1,grid=[],rim=new Map()
 const thickness=[19,18].includes(id)?.146:[10,14,15].includes(id)?.071:.093
 function vertex(u,v,z){
 const i=pos.length/3
 pos.push(u-.5,(.5-v)*h/w,z);uvs.push(u,1-v);const f=finMap(id,u,v);weights.push(...f,filament(id,u,v))
 return i
 }
 function margin(u,v){
 const x=Math.min(w-1.001,Math.max(0,u*w-.5)),y=Math.min(h-1.001,Math.max(0,v*h-.5)),i=x|0,j=y|0,a=x-i,b=y-j,k=j*w+i
 const s=(soft[k]*(1-a)+soft[k+1]*a)*(1-b)+((soft[k+w]||0)*(1-a)+(soft[k+w+1]||0)*a)*b
 return s<.2?0:Math.max(.5,edge[Math.floor(v*h)*w+Math.floor(u*w)]||0)
 }
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
 const u=i/nx,v=j/ny,m=i&&j&&i<nx&&j<ny?margin(u,v):0
 const node={u,v,id:grid.length,inside:m>0}
 if(m){
 const length=(u-.405)/.39
 const width=thickness*Math.sqrt(Math.max(0,1-length*length))
 const vertical=Math.max(0,1-((v-.5)/.405)**2)
 const [upper,lower,tail]=finMap(id,u,v)
 const flesh=(1-tail)*(1-Math.max(upper,lower))
 const z=.00042+flesh*flesh*(.0012+width*Math.sqrt(vertical)*Math.sqrt(1-Math.exp(-m/24)))
 node.left=vertex(u,v,-z);node.right=vertex(u,v,z)
 }
 grid.push(node)
 }
 function join(a,b){
 if(!a.inside)return join(b,a)
 const key=a.id*grid.length+b.id
 if(rim.has(key))return rim.get(key)
 let lo=0,hi=1
 for(let k=0;k<7;k++){
 const t=(lo+hi)/2
 if(margin(a.u+(b.u-a.u)*t,a.v+(b.v-a.v)*t))lo=t
 else hi=t
 }
 const t=(lo+hi)/2
 const index=vertex(a.u+(b.u-a.u)*t,a.v+(b.v-a.v)*t,0)
 const pair={left:index,right:index}
 rim.set(key,pair)
 return pair
 }
 function triangle(a,b,c){
 if(!a.inside&&!b.inside&&!c.inside)return
 const poly=[]
 if(a.inside)poly.push(a)
 if(a.inside!==b.inside)poly.push(join(a,b))
 if(b.inside)poly.push(b)
 if(b.inside!==c.inside)poly.push(join(b,c))
 if(c.inside)poly.push(c)
 if(c.inside!==a.inside)poly.push(join(c,a))
 for(let i=2;i<poly.length;i++){
 const p=poly[0],q=poly[i-1],r=poly[i]
 idx.push(p.left,q.left,r.left,p.right,r.right,q.right)
 }
 }
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
 const k=j*stride+i
 triangle(grid[k],grid[k+1],grid[k+stride])
 triangle(grid[k+1],grid[k+1+stride],grid[k+stride])
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(idx);geo.computeVertexNormals()
 geo.setAttribute('weightsFin',new T.Float32BufferAttribute(weights,4))
 return geo
 }
 // Extend the texture past the rim for bilinear filtering and mipmaps.
 // The guide thumbnail above keeps the original transparent background.
 // Remove dark matte pixels from the head before mirroring the two sides.
 // Propagate opaque interior colours outward while retaining thin fin detail.
 const mask=new Uint8Array(w*h)
 for(let k=0;k<mask.length;k++){
 const inset=k%w<w*.44?6:2
 mask[k]=edge[k]>=inset?1:0
 }
 for(let pass=1;pass<=12;pass++){
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const k=y*w+x
 if(mask[k])continue
 let r=0,g=0,b=0,count=0
 for(let j=Math.max(0,y-1);j<=Math.min(h-1,y+1);j++)
 for(let i=Math.max(0,x-1);i<=Math.min(w-1,x+1);i++){
 const n=j*w+i
 if(!mask[n]||mask[n]>pass)continue
 r+=d[n*4];g+=d[n*4+1];b+=d[n*4+2];count++
 }
 if(count){
 mask[k]=pass+1
 d[k*4]=r/count;d[k*4+1]=g/count;d[k*4+2]=b/count;d[k*4+3]=255
 }
 }
 }
 // A data texture keeps colour under zero alpha, which a canvas would discard.
 const flipped=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=4*((h-1-y)*w+x),k=y*w+x;flipped[a]=d[k*4];flipped[a+1]=d[k*4+1];flipped[a+2]=d[k*4+2];flipped[a+3]=soft[k]*255}
 const tex=new T.DataTexture(flipped,w,h);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
 const geo=build(Q.hero),mid=MID?build(56):null,lite=build(34),pos=geo.attributes.position.array
 const [sx,sy]=anatomy[id]
 let shoulder=0
 for(let i=0;i<pos.length;i+=3){
 if(Math.abs(pos[i]+.5-sx*.01)<.012&&Math.abs(pos[i+1]-(.5-sy*.01)*h/w)<.018)shoulder=Math.max(shoulder,pos[i+2])
 }
 return {geo,mid,lite,thumb,tex,shoulder:shoulder-.003,ratio:h/w}
}// Landmarks in each fish's 250 x 125 reference frame. Eye centre/radius,
// tip of the mouth, corner offset and rear edge of the operculum.
const landmarks=[
 [61,55,6.5,39,66,12,3,81],[56,52,7,27,78,15,3,78],[65,59,5.7,32,90,14,-1,78],[63,69,5.8,22,85,12,0,86],
 [58,54,6,34,67,12,4,77],[60,66,6,35,78,12,1,81],[53,54,6,31,64,11,2,66],[63,61,5.2,31,82,11,0,78],
 [50,56,6.2,30,65,15,3,71],[55,53,6.3,33,60,13,3,76],[43,50,5.8,27,57,13,3,64],[47,55,5.5,27,63,11,2,68],
 [63,69,5.3,34,82,11,2,82],[54,55,6.1,32,64,12,3,74],[46,56,6.4,19,65,17,4,69],[46,57,5.7,24,64,13,3,69],
 [57,53,5.6,34,86,11,1,73],[59,52,5.6,21,66,14,2,81],[70,27,5.6,14,68,12,3,88],[68,45,6.3,38,69,10,2,88],
 [58,60,7.7,36,65,17,8,80],[56,55,7.1,33,61,14,6,75],[45,56,6.3,22,67,13,5,68],[49,56,6.8,25,69,13,2,70],
 [38,55,6.4,13,74,13,-1,65],[34,58,6.6,12,68,17,2,55],[34,63,6.4,13,74,14,2,53],[43,55,6.5,14,73,23,8,69],
 [35,50,6.7,13,62,14,3,55],[58,65,6.7,13,71,25,1,85],[62,56,4.7,15,73,16,-3,81],[43,66,6.4,15,79,11,2,68]
]
function faceRig(id,ratio,phase,effort,turn,gape){
 const [x,y,r,mx,my,len,slant,g]=landmarks[id]
 const eye=uniform(new V(x/250,y/125,r/250))
 const lips=uniform(new V(mx/250,my/125,len/250))
 const slope=uniform(slant/125),op=uniform(g/250)
 const p=uv(),row=p.y.oneMinus(),u=p.x
 const cycle=clock.mul(uniform(5.25+(id%7)*.32)).add(phase)
 const breath=cycle.add(sin(cycle.mul(.237)).mul(.39))
 const mouth=pow(sin(breath).mul(.5).add(.5),1.5).max(gape)
 const valve=pow(sin(breath.sub(1.58)).mul(.5).add(.5),1.28)
 const reach=u.sub(lips.x).div(lips.z).clamp(0,1)
 const jawLine=lips.y.add(slope.mul(reach)).sub(sin(reach.mul(3.14159)).mul(.008))
 const jawDist=row.sub(jawLine).mul(uniform(ratio))
 const corner=reach.smoothstep(.05,1).oneMinus()
 const aperture=mouth.mul(effort.mul(.006).add(.009).add(gape.mul(.03))).add(.0018)
 const jaw=jawDist.smoothstep(-.013,.012).mul(aperture).mul(corner)
 const oral=abs(jawDist).smoothstep(.0003,aperture.mul(.52).add(.0013)).oneMinus().mul(corner)
 const chin=row.sub(eye.y.mul(.28).add(.434))
 const gillDist=u.sub(op).add(chin.mul(chin).mul(.45))
 const gillSpan=abs(chin).smoothstep(.095,.226).oneMinus()
 const pump=valve.mul(.82).add(.14).mul(gillSpan)
 const plate=gillDist.smoothstep(-.082,-.007).mul(gillDist.smoothstep(-.004,.017).oneMinus())
 const slit=abs(gillDist.sub(.002)).smoothstep(.0003,valve.mul(.0065).add(.002)).oneMinus().mul(pump)
 const iris=vec2(u.sub(eye.x),row.sub(eye.y).mul(uniform(ratio))).div(eye.z)
 const radius=iris.length()
 const cornea=radius.smoothstep(.08,1.19).oneMinus()
 const side=positionGeometry.z.mul(900).clamp(-1,1)
 const protrude=plate.mul(pump).mul(.015).add(cornea.mul(eye.z).mul(.41))
 const delta=vec3(jaw.mul(.24).add(plate.mul(pump).mul(.005)),jaw.negate(),side.mul(protrude))
 function finish(rgb){
 // Short gaze changes, with periods of fixation between them.
 const glance=sin(cycle.mul(.28)).mul(6).clamp(-1,1)
 const shift=vec2(glance.mul(.152).add(turn.mul(.1)),cos(cycle.mul(.19)).mul(.096))
 const pupil=iris.sub(shift).length().smoothstep(.58,.72).oneMinus()
 const cover=radius.smoothstep(.64,.94).oneMinus()
 const rim=mix(rgb,vec3(.058,.057,.037),cover.mul(.37))
 const dark=mix(rim,vec3(.0015,.003,.006),pupil)
 const view=cameraPosition.sub(positionWorld).normalize()
 const spot=iris.sub(shift.mul(.36)).sub(vec2(view.x.mul(.18).sub(.245),view.y.mul(-.14).sub(.36))).length().smoothstep(.045,.218).oneMinus()
 const sky=abs(iris.y.add(.48)).smoothstep(0,.38).oneMinus().mul(cornea)
 const reflection=vec3(.58,.9,1).mul(spot.mul(.68).add(sky.mul(.095)))
 return mix(dark.mul(slit.mul(-.68).add(1)),vec3(.015,.004,.005),oral.mul(.92)).add(reflection)
 }
 return {delta,finish}
}
const STRIDE=28
function instances(count){
 const array=new Float32Array(count*STRIDE),buffer=new T.InstancedInterleavedBuffer(array,STRIDE);buffer.setUsage(T.DynamicDrawUsage)
 return {array,buffer,n:0}
}
function instanced(geo,inst){
 const g=new T.InstancedBufferGeometry();g.index=geo.index
 for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k])
 ;['iPos','iQuat','iFin','iGait','iBody','iMisc','iFlex'].forEach((k,i)=>g.setAttribute(k,new T.InterleavedBufferAttribute(inst.buffer,4,i*4)))
 g.instanceCount=0
 return g
}
const at=k=>attribute(k,'vec4')
const spin=(q,v)=>v.add(q.xyz.cross(q.xyz.cross(v).add(v.mul(q.w))).mul(2))
// Sideways offset wanted at a point along the spine, tail membrane included.
function sway(u,mode,lobe){
 const own=at('iFlex'),g=at('iGait'),b=at('iBody'),lag=at('iFin'),rear=u.smoothstep(.5,.95)
 const reach=mix(u.mul(u).mul(.155).add(.018).mul(mode.gait.x).mul(own.w),rear.mul(.135).mul(mode.gait.y),rear).mul(b.x)
 const phase=g.x.sub(u.mul(6.6).mul(own.z)),k=u.sub(.4),bend=mix(b.y,b.z,u.smoothstep(.22,.78)).mul(mode.soft.x)
 // The tail is a limp sheet: a wave runs out to its edge, its lobes trail its
 // middle, and it streams behind whatever the peduncle just did.
 const tail=u.smoothstep(mode.joint.sub(.038),mode.joint.add(.055)),tip=u.sub(mode.joint).div(mode.joint.sub(.97).negate()).clamp(0,1.15)
 const billow=sin(phase.sub(tip.mul(1.9)).sub(lobe.mul(3.2))).mul(b.x.mul(.085).add(.03)).mul(tip).add(lag.y.mul(tip).mul(tip.mul(.6).add(.4)).mul(.24))
  .add(sin(clock.mul(4.1).add(lobe.mul(8)).sub(tip.mul(4.2)).add(at('iMisc').x)).mul(tip).mul(.017)).mul(mode.soft.y).mul(tail)
 return sin(phase).mul(reach).add(bend.mul(k).mul(k)).add(billow)
}
// Walk the spine in short links of fixed length. Offsetting points sideways on
// their own would stretch the body and swell every fin at each stroke.
function trunk(u,mode,lobe=float(0),links=6){
 const k=u.sub(.4),reach=abs(k).lessThan(.004).select(float(.004),k),step=reach.div(links)
 let last=sway(float(.4),mode,lobe),z=last,x=float(0),slope=float(0)
 for(let i=1;i<=links;i++){
 const next=sway(step.mul(i).add(.4),mode,lobe);slope=next.sub(last).div(step).toVar()
 const c=slope.mul(slope).add(1).inverseSqrt().toVar()
 x=x.add(step.mul(c.sub(1)));z=z.add(step.mul(slope).mul(c));last=next.toVar()
 }
 const f=at('iFlex'),arch=mix(f.x,f.y,u.smoothstep(.22,.78)).mul(mode.soft.x)
 return {x,y:arch.mul(k).mul(k),z,slope}
}
function bodyMaterial(model,id){
 const mode={gait:uniform(new T.Vector4(...(gaits[id]||gaits.default))),soft:uniform(new T.Vector2(...(softness[id]||softness.default))),joint:uniform(anatomy[id][4]*.01)}
 const w=attribute('weightsFin','vec4'),upper=w.x,lower=w.y,tail=w.z,trail=w.w,p=positionGeometry,u=uv().x,v=uv().y
 const iPos=at('iPos'),q=at('iQuat'),lag=at('iFin'),g=at('iGait'),b=at('iBody'),misc=at('iMisc'),beat=g.x,stroke=g.y,turn=g.w,open=b.w
 const body=trunk(u,mode,abs(v.sub(.5))),pelvic=lower.mul(u.smoothstep(.39,.53).oneMinus()),anal=lower.sub(pelvic),median=upper.add(anal)
 // Ripples run backward along the fins; membranes trail the body by the lag
 // springs, and filaments read ever later links of the same chain.
 const ripple=sin(beat.mul(1.1).add(clock.mul(2.2)).add(misc.x).sub(u.mul(15)).add(v.mul(2.4)))
 const loose=mix(mix(lag.x,lag.y,trail.smoothstep(0,.5)),lag.z,trail.smoothstep(.5,1))
 // Upright fins hinge at the back and belly: they lean, and so get shorter in
 // profile, instead of being pulled out sideways.
 const push=ripple.mul(.017).mul(mode.gait.z).mul(median).add(sin(stroke.sub(v.mul(5))).mul(pelvic).mul(.02)).add(lag.x.mul(median.mul(.12).add(pelvic.mul(.14))))
 const tall=upper.add(lower).mul(.11).add(.0001),raw=push.div(tall),tilt=raw.div(abs(raw).mul(.7).add(1))
 const streamer=loose.mul(trail).mul(.34).add(sin(beat.mul(.8).sub(trail.mul(5))).mul(trail).mul(.018))
 const flex=tall.mul(sin(tilt)).add(streamer),sink=tall.mul(cos(tilt).oneMinus()).mul(lower.sub(upper))
 const shut=open.oneMinus()
 const drop=upper.mul(-.052).add(lower.mul(.05)).mul(shut).mul(trail.mul(.7).oneMinus()).add(lag.w.mul(tail.mul(.05).add(trail.mul(.14)).add(pelvic.mul(.05)))).add(p.y.mul(tail).mul(shut.mul(-.3).add(.04)))
 const back=median.mul(.03).add(pelvic.mul(.045)).mul(shut).sub(streamer.mul(streamer).mul(1.3))
 const face=faceRig(id,model.ratio,misc.x,g.z,turn,misc.w)
 // Turn each cross-section with the spine; shifting it alone would shear the head.
 const lean=body.slope.div(body.slope.mul(body.slope).add(1).sqrt())
 const girth=vec3(p.z.mul(lean).negate(),0,p.z.mul(lean.mul(lean).oneMinus().sqrt().sub(1)))
 const local=p.add(face.delta).add(girth).add(vec3(body.x.add(back),drop.add(body.y).add(sink),body.z.add(flex)))
 const position=spin(q,local.mul(iPos.w)).add(iPos.xyz)
 const m=new T.MeshBasicNodeMaterial({transparent:true,alphaTest:.03});m.positionNode=position
 const n=varying(spin(q,vec3(normalGeometry.x.sub(body.slope.mul(normalGeometry.z)),normalGeometry.y,normalGeometry.z))).normalize()
 const tex=texture(model.tex);let col=tex.rgb
 // Continue the saddle marking beneath the independent clownfish fin.
 if(id===0){
 const row=v.oneMinus()
 const patch=vec3(u.sub(.439).div(.092),row.sub(.62).div(.184),0).length().smoothstep(.84,1.09).oneMinus()
 const line=u.sub(abs(row.sub(.592)).pow(2).mul(.91)).sub(.446)
 const band=mix(vec3(.012,.005,.009),vec3(.64,.698,.79),line.smoothstep(.006,.013))
 const orange=mix(vec3(.27,.034,.003),vec3(.84,.105,.002),v.smoothstep(.21,.61)).mul(sin(u.mul(97).add(v.mul(28))).mul(.025).add(1))
 col=mix(col,mix(orange,band,line.smoothstep(-.01,-.004)),patch)
 }
 const sun=vec3(...sunDir.toArray()),view=cameraPosition.sub(positionWorld).normalize(),film=upper.max(lower).max(tail)
 const facing=n.dot(view),flesh=film.oneMinus()
 // Atlas colours are studio-lit; mute them slightly before relighting.
 const grey=col.dot(vec3(.3,.55,.15));col=mix(vec3(grey),col,.86).mul(misc.y)
 const light=sunlight(positionWorld,mix(n,vec3(0,.45,0).add(n.mul(.4)),film),{taps:Math.min(2,Q.taps),bias:.3})
 const h=view.add(sun).normalize(),nh=n.dot(h).max(0)
 const scale=sin(u.mul(210).add(v.mul(40))).mul(sin(v.mul(150))).mul(.22).add(.9)
 // Broad side-on flash, strongest when a whole shoal turns together.
 const flash=pow(nh,9).mul(misc.z).mul(scale).mul(flesh)
 const gloss=pow(nh,46).mul(.34).mul(flesh)
 const back2=pow(view.negate().dot(sun).max(0),2).mul(film)
 let lit=face.finish(col).mul(light).add(col.mul(vec3(1,1.05,.9)).mul(back2).mul(1.3))
 lit=lit.add(mix(col,vec3(.62,.85,.92),.7).mul(flash)).add(vec3(.6,.86,.95).mul(gloss))
 // Light scattered in front of the turning edge ties the outline to the water.
 const rim=pow(facing.abs().oneMinus(),3).mul(flesh).mul(.42)
 m.colorNode=submerge(mix(lit,waterTint(view.negate()).mul(1.25),rim))
 const rays=pow(sin(v.mul(88).add(u.mul(21))).mul(.5).add(.5),3)
 // The soft outline belongs to the profile. Seen nose-on, that same faded rim is
 // the seam down the middle of the fish, so there and on flesh it stays solid.
 const profile=abs(spin(q,vec3(body.slope.negate(),0,1).normalize()).dot(view)).smoothstep(.45,.85)
 const cover=mix(float(1),tex.a.smoothstep(.22,.62),profile.mul(film.smoothstep(.1,.5)))
 m.opacityNode=cover.mul(film.smoothstep(.45,1).mul(rays.mul(-.5).add(1)).mul(.34).oneMinus())
 return {m,position,mode}
}
function finGeometry(model,id,radial,rays){
 const [x,y,len,arc]=anatomy[id],root=x*.01,level=y*.01,geo=new T.BufferGeometry(),positions=[],params=[],indices=[]
 // Both membranes are open, double-sided sheets with a narrow vertical hinge.
 for(const side of [-1,1]){
 const base=positions.length/3
 for(let i=0;i<=rays;i++)for(let j=0;j<=radial;j++){
 const ray=i/rays*2-1,reach=j/radial,chord=len*.01*(1-.23*ray*ray+.065*ray),angle=ray*arc*Math.PI/180-.22,radius=chord*reach
 positions.push(root-.5+radius*Math.cos(angle),(.5-level)*model.ratio+ray*.014+radius*Math.sin(angle),model.shoulder*side)
 params.push(ray,reach,side)
 const k=base+i*(radial+1)+j
 if(i<rays&&j<radial)indices.push(k,k+1,k+radial+1,k+radial+1,k+1,k+radial+2)
 }}
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('fan',new T.Float32BufferAttribute(params,3));geo.setIndex(indices)
 return geo
}
function finMaterial(model,id,mode){
 const [x,y,,,,,,tone]=anatomy[id],root=uniform(x*.01),pivot=uniform((.5-y*.01)*model.ratio),p=positionGeometry
 const m=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide})
 const fan=attribute('fan','vec3'),ray=fan.x,r=fan.y,side=fan.z
 const iPos=at('iPos'),q=at('iQuat'),lag=at('iFin'),g=at('iGait'),b=at('iBody'),stroke=g.y,effort=g.z,turn=g.w
 const load=turn.mul(side)
 const phi=stroke.add(side.mul(.34)).sub(r.mul(1.05)).add(ray.mul(.45)).add(load.mul(.68))
 const sweep=sin(phi.add(sin(phi).mul(.19))).mul(.5).add(.5)
 // Braking and turning hold the fin out; a dash presses it to the flank.
 const power=sweep.mul(effort.mul(.42).add(.5)).mul(mode.gait.w.mul(.3).add(.7)).mul(b.w.mul(.85).add(.15))
 const spread=power.mul(.95).add(b.w.mul(.24)).add(load.mul(.3)).add(r.mul(.14)).max(.03)
 const dx=p.x.sub(root.sub(.5)),rib=cos(ray.mul(12*Math.PI))
 const pitch=cos(phi).mul(.35).sub(.06).add(load.mul(.18)).mul(b.w)
 const blade=p.y.sub(pivot).mul(b.w.mul(.5).add(.5)).mul(.94)
 const bow=r.mul(r.oneMinus()).mul(.022).add(rib.mul(.0013).mul(r))
 const lateral=dx.mul(sin(spread)).add(bow).add(ray.mul(r).mul(.022).mul(cos(phi)))
 const drag=r.mul(r).mul(.02).mul(sin(phi.sub(.9)))
 const t=trunk(root,mode,float(0),2)
 const local=vec3(dx.mul(cos(spread)).add(root.sub(.5)).add(drag),pivot.add(blade).add(dx.mul(pitch)).add(r.mul(r).mul(lag.w).mul(.03)),p.z.add(side.mul(lateral)).add(t.z).add(lag.x.mul(r).mul(r).mul(.05)))
 m.positionNode=spin(q,local.mul(iPos.w)).add(iPos.xyz)
 const vein=pow(rib.mul(.5).add(.5),4),border=r.smoothstep(id===0?.775:.91,id===0?.855:.99),base=uniform(new T.Color(tone))
 const pigment=base.mul(cos(phi.add(ray)).mul(.125).add(.93)).mul(r.mul(.26).add(.7)).mul(vein.mul(.21).add(.92))
 const membrane=mix(pigment,vec3(.72,.88,1),vein.mul(.066).add(r.mul(.037)))
 const fin=mix(membrane,id===0?vec3(.011,.005,.014):base.mul(.48),border),view=cameraPosition.sub(positionWorld).normalize()
 const through=pow(view.negate().dot(vec3(...sunDir.toArray())).max(0),2).mul(1.2)
 m.colorNode=submerge(fin.mul(sunlight(positionWorld,null,{taps:1})).add(fin.mul(through)))
 // Rays stay solid; the skin between them lets the background through.
 m.opacityNode=vein.mul(id===0?.12:.34).add(id===0?.88:.44).sub(r.mul(id===0?.14:.2)).add(border.mul(id===0?.16:.19)).clamp(0,1).mul(r.smoothstep(0,.16))
 return m
}
// One set of draw calls per species, split into a detailed and a light mesh.
export class Species{
 constructor(scene,atlas,extra,id,count){
 this.id=id;this.model=specimen(atlas,extra,id);this.thumb=this.model.thumb
 const {m,position,mode}=bodyMaterial(this.model,id),fm=finMaterial(this.model,id,mode),sm=shadowMaterial(position)
 this.levels=[[this.model.geo,14,48],...MID?[[this.model.mid,7,24]]:[],[this.model.lite,3,8]].map(([geo,radial,rays],i)=>{
 // A shadow texel is coarser than the light mesh, so shadows always use that.
 const inst=instances(count),bg=instanced(geo,inst),dark=geo===this.model.lite?bg:instanced(this.model.lite,inst),fg=instanced(finGeometry(this.model,id,radial,rays),inst)
 const add=(g,m,to,order)=>{const o=new T.Mesh(g,m);o.frustumCulled=false;o.renderOrder=order;to.add(o);return o}
 return {inst,body:add(bg,m,scene,0),fin:add(fg,fm,scene,5),shadow:add(dark,sm,shadowScene,0)}
 })
 }
 fill(list,camera,planes,hidden){
 for(const l of this.levels)l.inst.n=0
 const eye=camera.position
 for(const f of list)f.range=f.p.distanceTo(eye)
 // Far to near, so soft edges blend over what is behind them.
 if(list.length>1)list.sort((a,b)=>b.range-a.range)
 for(const f of list){
 if(hidden(f))continue
 let seen=true
 for(const pl of planes)if(pl.distanceToPoint(f.p)<-f.size-1.2){seen=false;break}
 if(!seen)continue
 const share=f.size/f.range,l=this.levels[share<=Q.near?this.levels.length-1:MID&&share<=CLOSE?1:0].inst,a=l.array,o=l.n++*STRIDE,q=f.q
 a[o]=f.p.x;a[o+1]=f.p.y;a[o+2]=f.p.z;a[o+3]=f.size
 a[o+4]=q.x;a[o+5]=q.y;a[o+6]=q.z;a[o+7]=q.w
 a[o+8]=f.lag[0];a[o+9]=f.lag[1];a[o+10]=f.lag[2];a[o+11]=f.lagY
 a[o+12]=f.cadence;a[o+13]=f.stroke;a[o+14]=f.effort;a[o+15]=f.turn
 a[o+16]=f.amp;a[o+17]=f.bendH;a[o+18]=f.bendT;a[o+19]=f.open
 a[o+20]=f.phase;a[o+21]=f.tone;a[o+22]=f.flash;a[o+23]=f.gape
 a[o+24]=f.archH;a[o+25]=f.archT;a[o+26]=f.wave;a[o+27]=f.supple
 }
 for(const l of this.levels){
 const n=l.inst.n
 l.body.geometry.instanceCount=l.fin.geometry.instanceCount=l.shadow.geometry.instanceCount=n;l.body.visible=l.fin.visible=l.shadow.visible=n>0
 if(n)l.inst.buffer.needsUpdate=true
 }}
}
