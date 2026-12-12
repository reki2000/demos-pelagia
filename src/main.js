import * as T from 'three/webgpu'
import {positionWorld,normalWorld,cameraPosition,attribute,positionView,positionLocal,texture,uv,vec2,vec3,sin,cos,uniform,mix,abs,pow,normalView} from 'three/tsl'
const $=s=>document.querySelector(s),canvas=$('canvas'),panel=$('aside'),focus=$('#focus'),tip=$('#tip'),msg=$('#msg')
const paths={controls:"M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z",book:'M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21',play:'M8 5V19M16 5V19',resume:'M6 4L20 12L6 20Z',close:'M6 6L18 18M6 18L18 6',sound:'M11 4L5 9H2V15H5L11 20ZM16 10L21 15M21 10L16 15',on:'M11 4L5 9H2V15H5L11 20ZM15 8Q19 12 15 16M18 5Q25 12 18 19',full:'M4 9V4H9M15 4H20V9M4 15V20H9M15 20H20V15',home:'M12 2V6M12 18V22M2 12H6M18 12H22M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M13 12A1 1 0 1 1 11 12A1 1 0 1 1 13 12'}
const icon=k=>'<svg viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
for(let b of document.querySelectorAll('button[id]:not(#focus)')){b.innerHTML=icon(b.id)+b.innerHTML;b.setAttribute('aria-label',b.title||b.textContent)}
const names='カクレクマノミ ナンヨウハギ キイロハギ ハシナガチョウチョウウオ タテジマキンチャクダイ チョウハン ニシキヤッコ ツノダシ キンギョハナダイ デバスズメダイ アケボノハゼ シリキルリスズメダイ トゲチョウチョウウオ フレームエンゼル ニセモチノウオ クレナイニセスズメ パウダーブルータン ヒフキアイゴ ムラサメモンガラ ミナミハコフグ マンジュウイシモチ プテラポゴン・カウデルニ オヤビッチャ ソメワケヤッコ ニシキテグリ ロイヤルグラマ ミスジリュウキュウスズメダイ ヨスジフエダイ ハマクマノミ クダゴンベ クギベラ ハナグロチョウチョウウオ'.split(' ')
const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.1,90),clock=uniform(0),focal=.5/Math.tan(22*Math.PI/180)
let renderer,W,H,selected=null,paused=false,t=0,drag,seed=232
const rnd=()=>((seed=seed*16807%2147483647)/2147483647),fish=[],V=T.Vector3
function resize(){
 W=innerWidth;H=innerHeight;camera.aspect=W/H;renderer.setSize(W,H)
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(3200000/W/H)))
}
function reef(img){
 const tex=new T.Texture(img);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
 const g=new T.PlaneGeometry(1,1,142,128),p=g.attributes.position
 for(let i=0;i<p.count;i++){
 let x=p.getX(i),y=p.getY(i)*2,d=30-16*Math.min(1,Math.max(0,(-y+.65*Math.abs(x)+.13*Math.sin(x*6)-.1)*1.55))
 let edge=Math.sign(x)*Math.pow(Math.abs(x)*2,5)
 let sy=y*1.07/focal+Math.sign(y)*Math.pow(Math.max(0,Math.abs(y)-.43)/.57,2)*2
 p.setXYZ(i,(x*1.78*1.07/focal+(1-.5*1.78*1.07/focal)*edge)*d,sy*d,-d)
 }
 const m=new T.MeshBasicNodeMaterial(),u=vec2(uv().x,uv().y.mul(2).sub(.5)),x=u.x.mul(60),y=u.y.mul(60),a=clock.mul(.65)
 let wave=sin(x.add(y).add(a)).add(sin(y.mul(2).sub(x).add(a.mul(.83)))).add(cos(x.mul(1.7).add(y).sub(a)))
 let swell=u.y.smoothstep(.78,1).mul(.003).add(.00048)
 tex.wrapT=T.MirroredRepeatWrapping
 let bg=texture(tex,u.add(vec2(wave,sin(y.add(wave).add(a))).mul(swell)))
 let ripple=pow(abs(sin(wave.mul(1.7))),12).mul(.095).mul(u.y.oneMinus().pow(2))
 let ray=pow(abs(sin(u.x.sub(.27).div(u.y.oneMinus().add(.22).max(.1)).mul(11).add(sin(a).mul(.45)))),8)
 m.colorNode=bg.rgb.mul(ripple.add(.93)).add(vec3(.008,.031,.046).mul(ray).mul(u.y))
 const sea=vec3(.007,.107,.22)
 m.colorNode=mix(m.colorNode,sea,abs(u.y.sub(.5)).smoothstep(.48,.61))
 m.side=T.DoubleSide
 scene.background=new T.Color(.007,.107,.22)
 for(let i=0;i<4;i++){
 const wall=new T.Mesh(g,m)
 wall.rotation.y=i*Math.PI/2
 if(i%2)wall.scale.x=-1
 scene.add(wall)
 }
 for(const top of [true,false]){
 const g2=new T.PlaneGeometry(110,110)
 const cap=new T.MeshBasicNodeMaterial()
 const p=uv().sub(.5).mul(110)
 const q=p.mul(top?vec2(.31,2.8):vec2(.9,1.65))
 const flow=sin(q.x.mul(3.1).add(q.y.mul(2)).add(a)).add(cos(q.y.mul(4).sub(a))).mul(.024)
 const coord=vec2(sin(q.x.add(sin(q.y.mul(.35)).mul(.29)).add(flow)),sin(q.y.add(sin(q.x.mul(2.3)).mul(.68)).add(flow)))
 const patch=top?vec2(.42,.963).add(coord.mul(vec2(.24,.032))):vec2(.536,.047).add(coord.mul(vec2(.064,.037)))
 const water=texture(tex,patch).rgb
 const radius=p.length()
 const glow=sin(q.x.mul(5).add(q.y.mul(2)).add(a)).mul(.06).add(.94)
 cap.colorNode=mix(water.mul(glow),top?vec3(.015,.42,.65):vec3(.014,.17,.23),radius.smoothstep(0,28).mul(.8).add(.16))
 cap.opacityNode=radius.smoothstep(top?13:10,top?27:20).oneMinus()
 cap.transparent=true;cap.depthWrite=false;cap.side=T.DoubleSide
 const plane=new T.Mesh(g2,cap)
 plane.rotation.x=-Math.PI/2;plane.position.y=top?11.9:-6.7;scene.add(plane)
 }
}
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
}
function bodyWave(u,beat){
 return sin(beat.sub(u.mul(6.6))).mul(u.mul(u).mul(.148).add(.012))
}
function pairedFins(mesh,model,id,stroke,beat,turn,effort){
 const [x,y,len,arc,,,,tone]=anatomy[id]
 const root=x*.01,level=y*.01
 const geo=new T.BufferGeometry(),positions=[],params=[],indices=[]
 const radial=14,rays=48
 // Both membranes are open, double-sided sheets with a narrow vertical hinge.
 for(const side of [-1,1]){
 const base=positions.length/3
 for(let i=0;i<=rays;i++)for(let j=0;j<=radial;j++){
 const ray=i/rays*2-1,reach=j/radial
 const chord=len*.01*(1-.23*ray*ray+.065*ray)
 const angle=ray*arc*Math.PI/180-.22
 const radius=chord*reach
 positions.push(root-.5+radius*Math.cos(angle),(.5-level)*model.ratio+ray*.014+radius*Math.sin(angle),model.shoulder*side)
 params.push(ray,reach,side)
 const k=base+i*(radial+1)+j
 if(i<rays&&j<radial)indices.push(k,k+1,k+radial+1,k+radial+1,k+1,k+radial+2)
 }}
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('fan',new T.Float32BufferAttribute(params,3));geo.setIndex(indices)
 const m=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide})
 const fan=attribute('fan','vec3'),ray=fan.x,r=fan.y,side=fan.z
 const sideLoad=turn.mul(side)
 const phi=stroke.add(side.mul(.34)).sub(r.mul(.89)).add(ray.mul(.45)).add(sideLoad.mul(.68))
 const sweep=sin(phi.add(sin(phi).mul(.19))).mul(.5).add(.5)
 const power=sweep.mul(effort.mul(.3).add(.72))
 const spread=power.mul(.91).add(.205).add(sideLoad.mul(.22)).add(r.mul(.14))
 const dx=positionLocal.x.sub(root-.5)
 const pivot=uniform((.5-level)*model.ratio)
 const rib=cos(ray.mul(12*Math.PI))
 const pitch=cos(phi).mul(.35).sub(.06).add(sideLoad.mul(.18))
 const blade=positionLocal.y.sub(pivot).mul(power.mul(.34).add(.73))
 const bow=r.mul(r.oneMinus()).mul(.06).add(rib.mul(.0013).mul(r))
 const lateral=dx.mul(sin(spread)).add(bow).add(ray.mul(r).mul(.026).mul(cos(phi)))
 const drag=r.mul(r).mul(.017).mul(sin(phi.sub(.9)))
 const local=vec3(dx.mul(cos(spread)).add(root-.5).add(drag),pivot.add(blade).add(dx.mul(pitch)),positionLocal.z.add(side.mul(lateral)))
 m.positionNode=local.add(vec3(0,0,bodyWave(uniform(root),beat)))
 const vein=pow(rib.mul(.5).add(.5),4)
 const sheen=cos(phi.add(ray)).mul(.125).add(.93)
 const border=r.smoothstep(id===0?.775:.91,id===0?.855:.99)
 const base=uniform(new T.Color(tone))
 const pigment=base.mul(sheen).mul(r.mul(.26).add(.7)).mul(vein.mul(.21).add(.92))
 const membrane=mix(pigment,vec3(.72,.88,1),vein.mul(.066).add(r.mul(.037)))
 const fin=mix(membrane,id===0?vec3(.011,.005,.014):base.mul(.48),border)
 m.colorNode=seaLight(fin,true)
 m.opacityNode=vein.mul(.12).add(id===0?.95:.74).sub(r.mul(id===0?.14:.38)).add(border.mul(id===0?.16:.19)).min(1).mul(r.smoothstep(0,.16))
 const fins=new T.Mesh(geo,m);fins.frustumCulled=false;mesh.add(fins)
}

let extra
function specimen(img,id){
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
 let tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 let b=document.createElement('button');b.innerHTML='<img src="'+c.toDataURL()+'">'+names[id];$('#grid').append(b);b.onclick=()=>track(fish[id])
 // Clip both sides to the same mask contour. Shared rim vertices stay
 // coincident during swimming, including on the snout and the fin tips.
 const geo=new T.BufferGeometry(),pos=[],uvs=[],idx=[],weights=[]
 const edge=new Float32Array(w*h)
 for(let k=0;k<w*h;k++)edge[k]=d[4*k+3]&&k>=w&&k%w?Math.min(edge[k-1],edge[k-w])+1:0
 for(let k=w*h-1;k>=0;k--)edge[k]=k>=w*(h-1)||k%w===w-1?0:Math.min(edge[k],edge[k+1]+1,edge[k+w]+1)
 const nx=112,ny=Math.ceil(nx*h/w),stride=nx+1,grid=[],rim=new Map()
 const thickness=[19,18].includes(id)?.146:[10,14,15].includes(id)?.071:.093
 function vertex(u,v,z){
 const i=pos.length/3
 pos.push(u-.5,(.5-v)*h/w,z);uvs.push(u,1-v);weights.push(...finMap(id,u,v))
 return i
 }
 function margin(u,v){
 return edge[Math.floor(v*h)*w+Math.floor(u*w)]||0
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
 for(let k=0;k<5;k++){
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
 // Extend the texture past the rim for bilinear filtering and mipmaps.
 // The guide thumbnail above keeps the original transparent background.
 const padded=document.createElement('canvas')
 padded.width=w;padded.height=h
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
 padded.getContext('2d').putImageData(pixels,0,0)
 tex.image=padded;tex.needsUpdate=true
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(idx);geo.computeVertexNormals()
 geo.setAttribute('weightsFin',new T.Float32BufferAttribute(weights,3))
 const [sx,sy]=anatomy[id]
 let shoulder=0
 for(let i=0;i<pos.length;i+=3){
 if(Math.abs(pos[i]+.5-sx*.01)<.012&&Math.abs(pos[i+1]-(.5-sy*.01)*h/w)<.018)shoulder=Math.max(shoulder,pos[i+2])
 }
 return {geo,tex,shoulder:shoulder-.003,ratio:h/w}
}
// Landmarks in each fish's 250 x 125 reference frame. Eye centre/radius,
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
function faceRig(id,ratio,phase,effort,turn){
 const [x,y,r,mx,my,len,slant,g]=landmarks[id]
 const eye=uniform(new V(x/250,y/125,r/250))
 const lips=uniform(new V(mx/250,my/125,len/250))
 const slope=uniform(slant/125),op=uniform(g/250)
 const p=uv(),row=p.y.oneMinus(),u=p.x
 const cycle=clock.mul(uniform(5.25+(id%7)*.32)).add(uniform(phase))
 const breath=cycle.add(sin(cycle.mul(.237)).mul(.39))
 const mouth=pow(sin(breath).mul(.5).add(.5),1.5)
 const valve=pow(sin(breath.sub(1.58)).mul(.5).add(.5),1.28)
 const reach=u.sub(lips.x).div(lips.z).clamp(0,1)
 const jawLine=lips.y.add(slope.mul(reach)).sub(sin(reach.mul(3.14159)).mul(.008))
 const jawDist=row.sub(jawLine).mul(uniform(ratio))
 const corner=reach.smoothstep(.05,1).oneMinus()
 const aperture=mouth.mul(effort.mul(.006).add(.009)).add(.0018)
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
 const side=positionLocal.z.mul(900).clamp(-1,1)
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
function lightField(p,s){
 const u=p.x.sub(p.y.oneMinus().mul(.43)).add(p.z.mul(.29))
 const bands=sin(u.mul(2.55).add(s.mul(.28)).add(sin(u.mul(1.43).sub(s.mul(.45)))).add(sin(p.z.mul(.46)).mul(.5)))
 const detail=sin(u.mul(9.6).add(p.z.mul(.23)).add(s.mul(.56)))
 return pow(bands.mul(.5).add(.5),3).mul(detail.mul(.28).add(.72))
}
function seaLight(rgb,membrane=false){
 const p=positionWorld,s=clock.mul(.78),n=normalWorld
 const light=vec3(-.39,.91,-.11)
 const height=p.y.smoothstep(-4.6,4.7)
 const direct=membrane?uniform(.33):mix(n.dot(light).mul(.76).add(.24).max(0),uv().y.smoothstep(.44,.92),.31)
 const sky=membrane?uniform(.52):mix(n.y.mul(.5).add(.5),uv().y,.34)
 const beam=lightField(p,s)
 const q=p.x.add(p.y.mul(.43)).mul(5.6)
 const z=p.z.mul(6.1).add(p.y.mul(.54))
 const pattern=sin(q.add(s).add(cos(z.mul(.72).sub(s)))).add(cos(z.add(s.mul(.6)).add(sin(q.mul(.74)))))
 const ripples=pow(abs(pattern).mul(.5),6)
 const ambient=vec3(.30,.47,.61).add(vec3(.28,.26,.25).mul(sky))
 const incoming=direct.mul(beam.mul(.56).add(.79).add(ripples.mul(.53))).mul(height.mul(.44).add(.79))
 const lightColor=ambient.add(vec3(.88,1,1.05).mul(incoming))
 const glint=membrane?vec3(0):vec3(.55,.93,1).mul(pow(n.dot(cameraPosition.sub(p).normalize().add(light).normalize()).max(0),24)).mul(.092)
 const distance=positionView.length()
 const attenuation=vec3(distance.mul(-.043).exp(),distance.mul(-.011).exp(),1)
 const mist=distance.smoothstep(.6,19).mul(.62).add(.018)
 const lit=rgb.mul(lightColor).mul(attenuation).add(glint)
 return mix(lit,vec3(.002,.128,.32),mist)
}

function addFish(model,id,x,y,size,dir,depth){
 const phase=rnd()*6.28,speed=id===9?.044:id===8?.055:.028+rnd()*.026,m=new T.MeshBasicNodeMaterial(),u=uv().x
 const turn=uniform(0),effort=uniform(.5),cadence=uniform(phase),stroke=uniform(phase*2)
 const w=attribute('weightsFin','vec3'),upper=w.x,lower=w.y,tail=w.z
 const v=uv().y
 const beat=cadence
 const wave=bodyWave(u,beat)
 const pelvic=lower.mul(u.smoothstep(.39,.53).oneMinus())
 const anal=lower.sub(pelvic)
 const ripple=sin(beat.mul(1.37).sub(u.mul(15)).add(v.mul(2.4)))
 const dorsalFlex=ripple.mul(.013).add(turn.mul(.016)).mul(upper)
 const analFlex=cos(beat.mul(1.2).sub(u.mul(14))).mul(anal).mul(.014)
 const pelvicFlex=sin(stroke.sub(v.mul(5))).mul(pelvic).mul(.022)
 const caudalFlex=cos(beat.sub(u.mul(7.4)).add(v.sub(.5).abs().mul(1.5))).mul(.044).mul(tail)
 const lift=sin(stroke.mul(.51).sub(u.mul(7))).mul(.013).mul(upper.sub(lower))
 const fold=cos(beat.mul(2).sub(u.mul(6))).mul(tail).mul(.062).mul(positionLocal.y)
 const tuck=stroke.sin().mul(pelvic).mul(.014).add(ripple.mul(upper.add(anal)).mul(.006))
 const face=faceRig(id,model.ratio,phase,effort,turn)
 m.positionNode=positionLocal.add(face.delta).add(vec3(tuck,lift.add(fold),wave.add(dorsalFlex).add(analFlex).add(pelvicFlex).add(caudalFlex)))
 let col=texture(model.tex),glint=sin(u.mul(15).add(clock.mul(1.45)).add(uv().y.mul(6))).mul(.06).add(.98)
 // Continue the saddle marking beneath the independent clownfish fin.
 if(id===0){
 const row=v.oneMinus()
 const patch=vec3(u.sub(.439).div(.092),row.sub(.62).div(.184),0).length().smoothstep(.84,1.09).oneMinus()
 const line=u.sub(abs(row.sub(.592)).pow(2).mul(.91)).sub(.446)
 const band=mix(vec3(.012,.005,.009),vec3(.64,.698,.79),line.smoothstep(.006,.013))
 const orange=mix(vec3(.27,.034,.003),vec3(.84,.105,.002),v.smoothstep(.21,.61)).mul(sin(u.mul(97).add(v.mul(28))).mul(.025).add(1))
 const saddle=mix(orange,band,line.smoothstep(-.01,-.004))
 col=mix(col.rgb,saddle,patch)
 }
 m.colorNode=seaLight(face.finish(col.rgb.mul(glint)))
 const mesh=new T.Mesh(model.geo,m);scene.add(mesh)
 pairedFins(mesh,model,id,stroke,beat,turn,effort)
 fish.push({mesh,id,x,y,size,dir,depth,phase,speed,stroke,turn,effort,cadence})
}
function populate(atlas){
 const models=names.map((_,i)=>specimen(atlas,i))
 const layout=[
 [.32,.65,.148,1,6],[.7,.43,.198,-1,6.8],[.43,.32,.13,1,7],[.81,.63,.113,-1,8],
 [.18,.43,.16,1,7.4],[.96,.32,.086,-1,10],[.53,.57,.099,-1,9],[.57,.23,.11,-1,8],
 [.35,.47,.069,1,10],[.55,.387,.047,1,12],[.58,.79,.094,-1,8],[.215,.7,.072,1,8],
 [.086,.56,.097,1,10],[.74,.72,.089,-1,8],[.455,.735,.073,1,9],[.67,.85,.068,-1,10],
 [.862,.24,.112,-1,9],[.077,.29,.086,1,10],[.46,.194,.076,1,11],[.65,.62,.074,1,8],
 [.25,.55,.055,1,11],[.865,.49,.073,-1,10],[.297,.24,.064,1,11],[.926,.68,.088,-1,9]]
 layout.push([.15,.6,.105,1,9],[.36,.59,.083,1,8],[.69,.44,.079,-1,10],[.41,.29,.122,1,10],[.82,.57,.105,-1,8],[.18,.71,.116,1,9],[.57,.3,.13,-1,9],[.69,.6,.131,-1,9])
 layout[0]=[.265,.637,.136,1,6.6]
 layout[1]=[.735,.446,.171,-1,7.5]
 layout[2]=[.38,.29,.116,1,8]
 layout[9]=[.45,.44,.049,1,11.8]
 layout[24]=[.75,.715,.116,-1,8.4]
 layout[7]=[.85,.23,.106,-1,10.4]
 layout[12]=[.105,.4,.109,1,9.8]
 layout[10]=[.49,.775,.094,-1,8.2]
 layout.forEach((v,i)=>addFish(models[i],i,...v))
 for(let [x,y,z] of [[.38,.49,12.5],[.406,.42,11.5],[.438,.516,11],[.49,.465,12.9],[.53,.39,11.7]])addFish(models[9],9,x,y,.034+rnd()*.012,1,z)
 for(let i=0;i<4;i++)addFish(models[8],8,.218+i*.048,.36+.072*Math.sin(i*2),.051+rnd()*.01,1,9+rnd()*1.6)
}
function around(){
 let n=0
 for(const f of fish){
 if([0,1,2,7,9,10,12,24].includes(f.id))continue
 f.sector=(f.id===8?1:1+n++%3)*Math.PI/2
 }
}
function surface(pos,colors,indices,data){
 const g=new T.BufferGeometry()
 for(const [name,arr] of Object.entries({position:pos,tint:colors,flow:data}))g.setAttribute(name,new T.Float32BufferAttribute(arr,3))
 g.setIndex(indices);g.computeVertexNormals()
 const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
 const o=new T.Mesh(g,m);o.frustumCulled=false;scene.add(o)
 return m
}
function plankton(){
 let pos=[],colors=[],idx=[],data=[]
 for(let i=0;i<2800;i++){
 const x=rnd()*28-14,y=rnd()*13-6,z=rnd()*28-14
 const radius=.005+.024*Math.pow(rnd(),4),phase=rnd()*6.28,flake=phase>5.5
 const c=new T.Color(flake?0xd7b984:0xc3f4fa).multiplyScalar(.4+.6*rnd())
 const angle=rnd()*6.28
 for(let a of [angle,angle+1.57]){
 const b=pos.length/3
 for(let j=0;j<6;j++){
 const w=j?Math.cos(j*1.257)*radius:0,h=j?Math.sin(j*1.257)*radius*(flake?2:1):0
 pos.push(x+Math.cos(a)*w,y+h,z+Math.sin(a)*w)
 colors.push(c.r,c.g,c.b);data.push(phase,j?0:1,y)
 if(j)idx.push(b,b+j,b+j%5+1)
 }
 }}
 const m=surface(pos,colors,idx,data),f=attribute('flow','vec3'),p=positionLocal
 const v=clock.mul(.49).add(f.x),wave=sin(v.add(p.y.mul(.74)))
 m.positionNode=p.add(vec3(wave.mul(.51).add(sin(v.mul(.55)).mul(.42)),f.z.add(7).add(clock.mul(f.x.mul(.004).add(.016).sub(f.x.smoothstep(5.49,5.5).mul(.096))).add(1300)).mod(13).sub(7).sub(f.z).add(sin(v).mul(.17)),cos(v.mul(.81)).mul(.44)))
 m.colorNode=attribute('tint','vec3').mul(sin(v.mul(3)).mul(.31).add(.86))
 const distance=positionView.length()
 m.opacityNode=f.y.mul(.68).mul(distance.smoothstep(.32,1.8)).mul(distance.smoothstep(6,16).oneMinus())
 m.transparent=true;m.depthWrite=false
}
const gardens=[[-4.35,-3.04,-7.4,1],[4.5,-3.4,-8.6,1.14],[8.5,-3.7,1.5,1.35],[-7.6,-3.55,3,1.22],[1,-3.65,9,1.35],[.7,-4.35,-11.4,.95]]
function benthos(){
 const pos=[],cols=[],idx=[],data=[],tau=2*Math.PI
 const rockMat=new T.MeshBasicNodeMaterial()
 const p=positionLocal
 const mottled=sin(p.x.mul(34).add(sin(p.z.mul(21)))).mul(cos(p.y.mul(41))).mul(.15).add(.74)
 rockMat.colorNode=attribute('tint','vec3').mul(mottled).mul(normalView.y.mul(.46).add(.81))
 function rock(x,y,z,w,h){
 const g=new T.IcosahedronGeometry(1,6),v=g.attributes.position,c=[]
 for(let i=0;i<v.count;i++){
 let a=v.getX(i),b=v.getY(i),d=v.getZ(i)
 const n=Math.sin(6*a+3*d)*Math.cos(5*b-2*d)+.45*Math.sin(18*d+10*b)*Math.cos(10*a)
 const k=1+n*.106
 v.setXYZ(i,a*k,b*k,d*k)
 const shade=new T.Color(0x193b43).lerp(new T.Color(0x926177),Math.max(0,.5*n+.21)).lerp(new T.Color(0x72a489),Math.max(0,b*.7+n*.24))
 c.push(shade.r,shade.g,shade.b)
 }
 g.setAttribute('tint',new T.Float32BufferAttribute(c,3));g.computeVertexNormals()
 const mesh=new T.Mesh(g,rockMat);mesh.position.set(x,y,z);mesh.scale.set(w,h,w*.82);scene.add(mesh)
 }
 function strand(x,y,z,a,h,r,spread,leaf,root,tip){
 const b=pos.length/3,steps=leaf?18:15,sides=leaf?7:8,phase=rnd()*tau,twist=rnd()*2.6-1.3
 const dx=Math.cos(a),dz=Math.sin(a),light=.68+rnd()*.44
 for(let j=0;j<=steps;j++){
 const u=leaf?j/steps:j<=12?j*.075:[.95,.985,1][j-13],bend=spread*Math.pow(u,1.45)+Math.sin(phase+u*7.5)*h*(leaf?.105:.127)*u
 const cx=x+dx*bend,cy=y+h*u,cz=z+dz*bend
 const rad=leaf?r*(.065+Math.pow(Math.sin(u*Math.PI),.64))*(1+.12*Math.sin(u*21)):r*(1-.47*u+.52*Math.exp(-((u-.94)**2)/.006))*(j>=13?[1,.78,.025][j-13]:1)
 const color=root.clone().lerp(tip,leaf?u:Math.pow(u,2.25)).multiplyScalar(light*(.36+.74*u))
 const angle=a+u*twist
 for(let k=0;k<sides;k++){
 const v=leaf?k/(sides-1)*2-1:k*tau/sides
 const lateral=leaf?v:Math.sin(v),out=leaf?.24*v*v+.11*Math.sin(20*u+phase)*v:Math.cos(v)
 pos.push(cx+rad*(Math.cos(angle)*out-Math.sin(angle)*lateral),cy,cz+rad*(Math.sin(angle)*out+Math.cos(angle)*lateral))
 let stripe=leaf&&k===3?1.56:1
 cols.push(color.r*stripe,color.g*stripe,color.b*stripe);data.push(u*u*h,phase,leaf?u:-u)
 if(j<steps&&(!leaf||k<sides-1)){
 let q=b+j*sides+k,l=b+j*sides+(k+1)%sides
 idx.push(q,l,q+sides,l,l+sides,q+sides)
 }
 }}
 }
 for(const [i,[x,y,z,s]] of gardens.entries()){
 const depth=(6.98+y)/2
 rock(x,y-depth,z,1.32*s,depth)
 for(let j=0;j<8;j++){
 let a=j*2.4
 rock(x+Math.cos(a)*.91*s,y-depth-.13,z+Math.sin(a)*.7*s,.73*s,depth*(.65+rnd()*.42))
 }
 for(let j=0;j<8;j++){
 const angle=j*2.4,rx=x+s*Math.cos(angle)*1.02,rz=z+s*Math.sin(angle)*.88
 rock(rx+.1,y-depth-.38,rz+.1,.48*s,depth-.11)
 const height=s*(.83+rnd()*1.66)*(Math.sin(angle)>.3?.54:1)
 for(let k=0;k<15;k++){
 const a=rnd()*tau
 strand(rx+rnd()*.24,y-1.02,rz+rnd()*.19,a,height*(.62+rnd()*.64),s*(.03+rnd()*.062),s*(.12+rnd()*.8),true,new T.Color(0x074543),new T.Color([0x9dbf52,0x48b791,0x8ec574,0xc4bd5a][k%4]))
 }
 }
 for(let j=0;j<2;j++){
 const center=x+(j?.51:-.17)*s,cz=z+(j?.51:.14)*s,size=s*(j?.57:1)
 const palette=[[0xa13254,0xffc5a7],[0x287878,0xcaf8a0],[0x713581,0xffa6e8]][(i+j)%3]
 rock(center,y-.26,cz,.63*size,.34)
 for(let k=0;k<136;k++){
 const a=k*2.39996,r=Math.sqrt((k+.4)/136)
 strand(center+Math.cos(a)*r*.46*size,y-.14-r*r*.08,cz+Math.sin(a)*r*.46*size,a,size*(.55+.36*rnd()-.24*r*r),size*(.022+rnd()*.023),size*r*(.19+.21*rnd()),false,new T.Color(palette[0]),new T.Color(palette[1]))
 }
 }
 }
 const m=surface(pos,cols,idx,data),f=attribute('flow','vec3')
 const wave=clock.mul(1.35).add(p.x.mul(.98)).add(p.z.mul(.63)).sub(f.z.mul(1.46))
 const drift=sin(wave).mul(.14).add(sin(wave.mul(1.75).add(f.y)).mul(.052)).add(.08)
 m.positionNode=p.add(vec3(drift,sin(wave.mul(2)).mul(.017),cos(wave.mul(.8).add(f.y.mul(.27))).mul(.094)).mul(f.x))
 const light=normalView.z.abs().mul(.5).add(normalView.y.mul(.31)).add(.5)
 const highlight=pow(normalView.y.mul(.54).add(normalView.z.abs().mul(.83)).max(0),24).mul(.34)
 const streak=sin(p.x.mul(165).add(p.z.mul(100)).add(f.z.mul(8))).mul(.052).add(.975)
 const caustic=lightField(positionWorld,clock.mul(.78)).mul(.29).add(.89).mul(sin(p.x.mul(8).add(p.z.mul(3)).add(clock).add(sin(p.y.mul(6)))).mul(.12).add(1))
 m.colorNode=mix(attribute('tint','vec3').mul(light).mul(caustic).mul(streak).add(vec3(.73,.91,1).mul(highlight).mul(f.z.abs())),vec3(.005,.14,.25),positionView.length().smoothstep(3,20).mul(.65))
}
const shoals=new Map()
function routes(){
 for(const [i,f] of fish.entries()){
 const school=f.id===9||f.id===8
 const start=new V((f.x-.5)*f.depth*1.65/focal,(.5-f.y)*f.depth/focal,-f.depth)
 f.mesh.scale.setScalar(f.size*f.depth*1.61/focal)
 f.forward=new V();f.offset=new V();f.push=new V();f.pose=new T.Quaternion()
 if(school&&shoals.has(f.id)){
 const lead=shoals.get(f.id)
 f.route=lead.route;f.offset.copy(start).applyAxisAngle(up,f.sector||0).sub(lead.route.spline.points[0]).multiplyScalar(.96)
 continue
 }
 if(school)shoals.set(f.id,f)
 let dir=f.dir,sector=f.sector||0
 const point=(x,y,z)=>new V(x*dir,y,z)
 const side=start.x*dir,low=-1.75+rnd()*1.15,high=.8+rnd()*1.65
 const bend=4.3+rnd()*3.25,reach=5.5+rnd()*3.1
 const knots=[start,point(Math.min(8,side+2.8+rnd()*2),start.y*.78+rnd()-.5,start.z+1.1+rnd()*1.7),
 point(bend,low,-2+rnd()*3),point(2+rnd()*3,high*.5,reach),
 point(-3-rnd()*4,high,reach-.9),point(-bend,low*.55,-1),
 point(1.5+rnd()*2,high*.6,-5-rnd()),point(4.5+rnd()*1.25,low,2.8+rnd()*1.5),
 point(-3-rnd()*3,high*.45,5.1),point(Math.max(-8,side-3.8),start.y*.8,start.z+1.4)]
 if([4,15,18,27,31].includes(i)){
 const a=Math.PI*(.5+Math.floor(rnd()*2))+.52*(rnd()-.5)
 for(let k=0;k<knots.length;k++){
 const angle=a+k*.62832
 knots[k].set(6.6*Math.sin(angle),1.65*Math.cos(angle*3+f.phase),-7.15+3.25*Math.cos(angle*2+Math.PI+f.phase*.28))
 }
 sector=0
 }
 for(let p of knots)p.applyAxisAngle(up,sector)
 const spline=new T.CatmullRomCurve3(knots,true)
 spline.arcLengthDivisions=560
 f.route={spline,len:spline.getLength(),velocity:(school?.47:.53+rnd()*.25+f.size*1.2)*(f.id===19?.78:1),shift:f.phase,start:sector&&!school?rnd()*5:0}
 }
}
function swim(dt){
 for(let f of fish){
 const {route:r,mesh,phase}=f
 const {spline,len,velocity,shift}=r
 let travel=r.start+velocity*(t+.25*(Math.sin(shift+t*.72)-Math.sin(shift))+.05*(Math.sin(t*1.8+shift)-Math.sin(shift)))
 const at=s=>spline.getPointAt(((travel+s)%len+len)%len/len)
 let p=at(0),ahead=at(.49),behind=at(-.49)
 const direction=ahead.clone().sub(behind).normalize()
 const bend=behind.sub(p).cross(ahead.sub(p)).y
 p.add(f.offset)
 p.y+=.068*Math.sin(phase+t*1.41)
 p.x+=.108*Math.sin(t*1.15+phase)
 p.z+=.14*Math.cos(t*1.23+phase)
 f.base=p
 f.forward.copy(direction)
 f.bank=clamp(bend*1.9,-.24,.24)
 const drive=.5+.31*Math.cos(shift+t*.72)+.16*Math.cos(t*1.8+shift)
 const steering=f.bank/.24
 const response=1-Math.exp(-dt*6)
 f.turn.value+=(steering-f.turn.value)*response
 f.effort.value+=(.22+Math.abs(steering)*.44+(1-drive)*.36-f.effort.value)*response
 const flutter=[0,11,13,19,24,28].includes(f.id)?1.19:1
 const pace=(3.3+f.speed*52+(.15-f.size)*14)
 f.cadence.value+=dt*.73*pace*(.63+.56*drive+.19*Math.abs(steering))
 f.stroke.value+=dt*.73*pace*flutter*(1.25+.35*f.effort.value+.12*Math.sin(t*1.4+phase))
 f.force=new V()
 }
 // Separate neighbors before posing the bodies. Keep the shoals loose.
 for(let i=0;i<fish.length;i++){
 let a=fish[i]
 for(let j=0;j<i;j++){
 const b=fish[j],gap=.36*(a.mesh.scale.x+b.mesh.scale.x)
 if(a.base.distanceToSquared(b.base)>gap*gap)continue
 let away=a.base.clone().sub(b.base)
 away.setLength((gap-away.length())*.54)
 a.force.add(away);b.force.sub(away)
 }}
 for(let f of fish){
 let {mesh,forward:d,phase}=f
 f.push.lerp(f.force,1-Math.exp(-dt*5))
 mesh.position.copy(f.base).add(f.push)
 const heading=Math.atan2(d.z,-d.x),rise=-Math.asin(clamp(d.y,-.64,.64))
 f.pose.setFromEuler(new T.Euler(f.bank+.042*Math.sin(phase+3*t),heading,rise,'YZX'))
 mesh.quaternion.slerp(f.pose,f.posed?1-Math.exp(-dt*8):1);f.posed=true
 }
}
let chaseAngle=0,orbit=0,lift=.14,dolly=1,catchup=0
function follow(dt){
 const {mesh,forward:d}=selected
 const heading=Math.atan2(-d.x,-d.z)
 const wanted=heading+selected.flank*(1.01+.25*Math.sin(t*.46+selected.phase))
 const delta=Math.atan2(Math.sin(wanted-chaseAngle),Math.cos(wanted-chaseAngle))
 chaseAngle+=clamp(delta*(1-Math.exp(-dt*3.1)),-.95*dt,.95*dt)
 const angle=chaseAngle+orbit
 let dist=clamp(mesh.scale.x*focal/Math.min(.39*camera.aspect,.72),1.85,5.5)*dolly
 const offset=new V(Math.sin(angle)*Math.cos(lift),Math.sin(lift),Math.cos(angle)*Math.cos(lift))
 target.copy(mesh.position).addScaledVector(offset,dist)
 target.y=clamp(target.y,-3.65,5)
 for(const [x,y,z,s] of gardens){const distance=Math.hypot(x-target.x,z-target.z);if(distance<2.6*s)target.y=Math.max(target.y,y+2.35*s-distance*.68)}
 target.x=clamp(target.x,-12.6,12.6);target.z=clamp(target.z,-13.55,12.6)
 catchup+=dt
 camera.position.lerp(target,1-Math.exp(-dt*(catchup<.5?5:10)))
 const look=mesh.position.clone().addScaledVector(d,.1*mesh.scale.x)
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(camera.position,look,up))
 camera.quaternion.slerp(q,1-Math.exp(-dt*14))
}
// Resolve the water column in linear light. All distances are in tank units.
function waterPass(){
 const buffer=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)})
 const post=new T.MeshBasicNodeMaterial({depthTest:false,depthWrite:false})
 const quad=new T.QuadMesh(post)
 const dims=uniform(new T.Vector2()),origin=uniform(new V()),direction=uniform(new T.Matrix3())
 const coord=uv(),plane=coord.sub(.5).mul(vec2(dims.x.div(dims.y),-1)).div(focal)
 const sight=direction.mul(vec3(plane,-1))
 const depth=texture(buffer.depthTexture,coord).x
 const range=depth.mul(.1-90).add(90).reciprocal().mul(9).mul(sight.length()).min(34)
 const haze=range.smoothstep(3.5,22)
 const s=clock.mul(.78)
 const q=plane.mul(32)
 const wave=sin(q.x.mul(.83).add(q.y).add(s)).add(cos(q.y.mul(2.4).sub(q.x.mul(.46)).sub(s.mul(1.3))))
 const displacement=vec2(wave,sin(q.x.add(wave).add(s)).mul(.72)).mul(haze.mul(.00145).add(.000085))
 const center=coord.add(displacement.mul(vec2(dims.y.div(dims.x),1)))
 const radius=range.smoothstep(5.5,18).mul(2.2).add(.1).mul(dims.y.div(850)).div(dims)
 const color=texture(buffer.texture,center).rgb
 let soft=color.mul(.2)
 for(let j=0;j<8;j++){
 const a=j*Math.PI*.25,dist=j%2?.69:1.21
 soft=soft.add(texture(buffer.texture,center.add(radius.mul(vec2(Math.cos(a)*dist,Math.sin(a)*dist)))).rgb.mul(.1))
 }
 const base=mix(soft,vec3(.003,.125,.239),haze.mul(.21))
 // Sample sunlit streaks through the water, terminating at the first visible surface.
 const ray=sight.normalize(),span=range.min(24)
 let shafts=vec3(0)
 for(let j=0;j<8;j++){
 const p=origin.add(ray.mul(span.mul((j+.5)/8)))
 const light=lightField(p,s)
 const top=p.y.add(5).smoothstep(0,10)
 shafts=shafts.add(vec3(.42,.9,1).mul(light).mul(top))
 }
 post.colorNode=base.add(shafts.mul(span.mul(.00094))).add(vec3(.003,.012,.018).mul(haze))
 return ()=>{
 const out=renderer.getRenderTarget()
 const size=out?dims.value.set(out.width,out.height):renderer.getDrawingBufferSize(dims.value)
 if(buffer.width!==size.x||buffer.height!==size.y)buffer.setSize(size.x,size.y)
 renderer.setRenderTarget(buffer);renderer.render(scene,camera)
 origin.value.copy(camera.position);direction.value.setFromMatrix4(camera.matrixWorld)
 renderer.setRenderTarget(out);quad.render(renderer)
 }
}
let drawWater

function render(now){
 const dt=last?clamp((now-last)*.001,0,.22):0;last=now
 if(!paused)t+=dt*.73
 clock.value=t
 swim(paused?0:dt)
 move(dt)
 for(const f of fish){
 const {mesh}=f
 mesh.visible=f===selected||mesh.position.distanceTo(camera.position)>mesh.scale.x*.52
 if(selected&&f!==selected&&mesh.visible){
 const line=new T.Line3(camera.position,selected.mesh.position)
 const closest=line.closestPointToPoint(mesh.position,true,new V())
 if(closest.distanceTo(mesh.position)<mesh.scale.x*.32&&closest.distanceTo(selected.mesh.position)>.1)mesh.visible=false
 }
 }
 drawWater()
}
let last=0
function track(f){
 if(f){
 const view=camera.position.clone().sub(f.mesh.position)
 const heading=Math.atan2(-f.forward.x,-f.forward.z)
 chaseAngle=Math.atan2(view.x,view.z)
 f.flank=Math.sin(chaseAngle-heading)<0?-1:1
 orbit=0;lift=.14;dolly=1;catchup=0
 }
 selected=f;panel.hidden=true;focus.style.display=f?'flex':'none';tip.hidden=true
 if(f)focus.innerHTML=names[f.id]+icon('close')
 wheel=0
}
$('#book').onclick=()=>{panel.hidden=false;tip.hidden=true}
$('#close').onclick=()=>panel.hidden=true
focus.onclick=()=>track(null);$('#home').onclick=reset
$('#play').onclick=()=>{paused=!paused;let b=$('#play');b.innerHTML=icon(paused?'resume':'play');b.title=paused?'再生':'一時停止';b.setAttribute('aria-label',b.title)}
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
let audio,gain,audible=false
$('#sound').onclick=()=>{
 if(!audio){
 audio=new AudioContext();gain=audio.createGain();gain.gain.value=0;gain.connect(audio.destination)
 let buf=audio.createBuffer(1,audio.sampleRate*9,audio.sampleRate),samples=buf.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 let noise=audio.createBufferSource(),filter=audio.createBiquadFilter();filter.frequency.value=340;noise.buffer=buf;noise.loop=true;noise.connect(filter).connect(gain);noise.start()
 setInterval(()=>{
 if(!audible)return
 let o=audio.createOscillator(),v=audio.createGain(),s=audio.currentTime
 o.frequency.value=350+Math.random()*740;o.frequency.exponentialRampToValueAtTime(o.frequency.value*1.45,s+.11)
 v.gain.value=.018;v.gain.exponentialRampToValueAtTime(.0001,s+.16);o.connect(v).connect(gain);o.start();o.stop(s+.18)
 },570)
 }
 audible=!audible;audio.resume();gain.gain.setTargetAtTime(audible?.36:0,audio.currentTime,.12);$('#sound').innerHTML=icon(audible?'on':'sound')
}
const ray=new T.Raycaster()
function hit(e){
 ray.setFromCamera(new T.Vector2(e.clientX/W*2-1,1-e.clientY/H*2),camera)
 for(let h of ray.intersectObjects(fish.filter(f=>f.mesh.visible).map(f=>f.mesh))){
 let {x,y}=h.uv
 if(x>.065&&x<.94&&y>.13&&y<.87)return fish.find(f=>f.mesh===h.object)
 }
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
 eye.y+=y*speed;eye.clamp(new V(-9,-3.1,-10),new V(9,4,10))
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
const pad=$('#pad'),controls=$('#controls')
controls.onclick=()=>{pad.hidden=!pad.hidden;controls.setAttribute('aria-expanded',String(!pad.hidden))}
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
 yaw=drag.yaw-dx*2.7/H;pitch=clamp(drag.pitch-dy*2.2/H,-1.25,1.25)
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
async function start(){
 let atlas,water;[atlas,water,extra]=await Promise.all(['IMGf','IMGr','IMGe'].map(async src=>{let i=new Image();i.src=src;await i.decode();return i}))
 const indirect=location.search==='?buffer';renderer=new T.WebGPURenderer({canvas:indirect?document.createElement('canvas'):canvas,antialias:false,forceWebGL:location.search==='?gl'})
 await renderer.init();renderer.onDeviceLost=info=>{console.warn(info);if(renderer.backend.isWebGPUBackend)location.replace(indirect?"?gl":"?buffer")};console.log(renderer.backend.constructor.name,renderer.backend.isWebGPUBackend)
 drawWater=waterPass();resize();window.onresize=resize;reef(water);populate(atlas);around();routes();plankton();benthos();if(indirect&&renderer.backend.isWebGPUBackend){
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
 }catch(e){console.warn(e);location.replace('?gl')}
 }
 requestAnimationFrame(frame)
 }else{render(0);msg.hidden=true;renderer.setAnimationLoop(render)}
}
start().catch(e=>{console.error(e.stack);msg.textContent='描画を開始できません。ブラウザのハードウェア アクセラレーションをご確認ください。'})
