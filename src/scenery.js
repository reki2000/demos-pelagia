import * as T from 'three/webgpu'
import {positionWorld,positionLocal,positionGeometry,positionView,normalWorld,normalView,cameraPosition,attribute,texture,uv,vec2,vec3,float,sin,cos,mix,abs,pow,uniform} from 'three/tsl'
import {Q} from './quality.js'
import {clock,noise,submerge,sunlight,surge,shadowScene,shadowMaterial,FLOOR,focal,sunDir} from './water.js'
import plan from './layers.json'
const S=1.07/focal,ASPECT=1.78,{width:PW,height:PH,pad:PAD}=plan
let seed=232
const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
export const gardens=[[-4.35,-3.04,-7.4,1],[4.5,-3.4,-8.6,1.14],[8.5,-3.7,1.5,1.35],[-7.6,-3.55,3,1.22],[1,-3.65,9,1.35],[.7,-4.35,-11.4,.95]]

export const sandHeight=(x,z)=>FLOOR+.17*Math.sin(x*.42+Math.sin(z*.23)*1.4)+.12*Math.sin(z*.61+x*.17)
// Distance from the origin at which a photo row touches level sand.
const footDepth=row=>Math.min(30,Math.max(12.6,-FLOOR/Math.max(.02,(row/PH-.5)*S)))
const footAt=px=>{
 const k=Math.min(plan.foot.length-1,Math.max(0,(px+PAD)/plan.footStep)),i=Math.floor(k),a=plan.foot[i],b=plan.foot[Math.min(i+1,plan.foot.length-1)]
 return a+(b-a)*(k-i)
}
// Lower envelope of those distances with a limited slope: a wall running
// straight away from the viewer would stretch its few photo columns to streaks.
const depths=plan.foot.map((row,i)=>footDepth(row<600?760:row))
for(const step of [1,-1])for(let i=step>0?1:depths.length-2;i>=0&&i<depths.length;i+=step)depths[i]=Math.min(depths[i],depths[i-step]+.035*plan.footStep)
const depthAt=px=>{
 const k=Math.min(depths.length-1.001,Math.max(0,(px+PAD)/plan.footStep)),i=Math.floor(k)
 return depths[i]+(depths[i+1]-depths[i])*(k-i)
}
// Open-water radius in a direction, so fish turn before they reach the reef.
export function openRadius(x,z){
 if(z>=0)return 12
 const px=(x/-z/S/ASPECT+.5)*PW
 if(px<-PAD||px>PW+PAD)return 12
 const row=footAt(px)
 return row<640?22:Math.max(11.5,footDepth(row)-1.2)
}

function sheet(img){
 const t=new T.Texture(img);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.needsUpdate=true
 return t
}
function place(px,py,d,out=[]){return out.push((px/PW-.5)*ASPECT*S*d,(.5-py/PH)*S*d,-d),out}
function layer(scene,{tex,rect,size,photo,depth,nx=16,ny=12,sway,haze=.42,order,yaw=0,flip=false,lift=0,scale=1,at,shadow=false,tint=1}){
 const g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position,t=g.attributes.uv
 const [l,top,w,h]=photo,[ax,ay,aw,ah]=rect
 for(let i=0;i<p.count;i++){
 const u=t.getX(i),v=1-t.getY(i)
 if(at)p.setXYZ(i,(u-.5)*w*scale,(1-v)*h*scale,0)
 else{const px=l+u*w,py=top+v*h,o=place(px,py,depth(px,py,u,v));p.setXYZ(i,o[0],o[1]+lift,o[2])}
 t.setXY(i,(ax+u*aw)/size[0],1-(ay+v*ah)/size[1])
 }
 if(!at)g.computeVertexNormals()
 const card=new T.PlaneGeometry(1,1,nx,ny).attributes.uv;g.setAttribute('card',card)
 const m=new T.MeshBasicNodeMaterial({transparent:true,side:T.DoubleSide,alphaTest:.06})
 const c=attribute('card','vec2'),phase=rnd()*6,span=(at?h*scale:h/PH*S*14)
 const flow=surge(positionWorld),up=c.y
 if(sway==='fan'){
 // One stiff stem: the whole sheet leans, then its rim follows a little late.
 const lag=sin(clock.mul(1.52).add(phase).sub(up.mul(1.3)).sub(abs(c.x.sub(.5)).mul(1.4)))
 m.positionNode=positionGeometry.add(vec3(flow.x.mul(.035).add(lag.mul(.03)),lag.mul(.006),flow.z.mul(.07).add(lag.mul(.07))).mul(up.mul(up)).mul(span))
 }else if(sway==='soft'){
 const lag=sin(clock.mul(1.3).add(phase).sub(up.mul(2)).add(c.x.mul(5)))
 m.positionNode=positionGeometry.add(vec3(flow.x.mul(.05).add(lag.mul(.035)),lag.mul(.02),lag.mul(.05)).mul(up).mul(span))
 }
 let st=uv()
 if(sway==='soft'){
 const a=clock.mul(1.15),n=noise(c.mul(vec2(.36,.15)).add(vec2(a.mul(.014),a.mul(.008)))).level(1)
 st=st.add(n.gb.sub(.5).mul(vec2(aw/size[0],ah/size[1])).mul(up.smoothstep(.12,.7)).mul(vec2(.085,.05)))
 }else if(sway==='polyp'){
 const a=clock.mul(2.1),q=c.mul(vec2(aw,ah)).mul(.21)
 st=st.add(vec2(sin(q.y.add(a).add(sin(q.x.mul(.7)))),cos(q.x.sub(a.mul(.83)))).mul(.55/size[0]).mul(up.smoothstep(.1,.6)))
 }
 const s=texture(tex,st),lit=sunlight(positionWorld,null,{taps:Math.min(Q.taps,3),bias:.7,glow:.75})
 m.colorNode=submerge(s.rgb.mul(mix(vec3(1),lit,.8)).mul(tint),haze)
 // A photo cannot be seen edge-on; fade it before it stretches into streaks.
 m.opacityNode=at?s.a:s.a.mul(abs(normalWorld.normalize().dot(cameraPosition.sub(positionWorld).normalize())).smoothstep(.03,.12))
 const o=new T.Mesh(g,m);o.renderOrder=order
 g.computeBoundingSphere();g.boundingSphere.radius*=1.15
 if(at){o.position.set(...at);o.rotation.y=yaw;if(flip)o.scale.x=-1}
 else{o.rotation.y=yaw;if(flip)o.scale.x=-1}
 scene.add(o)
 return o
}
export function reef(scene,body,cuts){
 const bt=sheet(body),ct=sheet(cuts),full=[PW+PAD*2,PH],size=[body.width,body.height]
 // Bright knobs stand forward and dark hollows sit back.
 const c=document.createElement('canvas');c.width=164;c.height=68
 const x=c.getContext('2d',{willReadFrequently:true});x.filter='blur(1px)';x.drawImage(body,0,0,164,68)
 const lum=x.getImageData(0,0,164,68).data
 const relief=(px,py)=>{const k=4*(Math.min(67,Math.max(0,py/PH*67|0))*164+Math.min(163,Math.max(0,(px+PAD)/full[0]*163|0)));return (lum[k]+lum[k+1]+lum[k+2])/765-.25}
 const stand=(px,py)=>{
 const row=footAt(px),d=depthAt(px)
 // Where the reef recedes steeply, relief would only smear the photo.
 return d+Math.max(0,row-py)/PH*8-relief(px,py)*1.5*Math.min(1,Math.max(.12,(22-d)/6))
 }
 const k=size[0]/full[0]
 const bulk=(from,to,more)=>layer(scene,{tex:bt,size,rect:[(from+PAD)*k,0,(to-from)*k,size[1]],photo:[from,0,to-from,PH],depth:stand,nx:Math.round((to-from)/11),ny:80,lift:-.12,...more})
 bulk(-PAD,860,{order:-8});bulk(980,PW+PAD,{order:-8})
 // Other sides of the lagoon: different stretches of reef, not four copies.
 bulk(980,PW+PAD,{order:-9,yaw:1.62,haze:.75,tint:.86});bulk(-PAD,860,{order:-9,yaw:-1.2,flip:true,haze:.8,tint:.82})
 const cell=name=>({tex:ct,size:plan.atlas,rect:plan.cells[name].atlas,photo:plan.cells[name].photo})
 const front=(name,base,off,sway,order)=>{
 // A card shares one depth, measured where it grows out of the reef.
 const [bx,by]=base,d=stand(bx,by)-off
 return layer(scene,{...cell(name),depth:()=>d,sway,order,lift:-.05})
 }
 layer(scene,{...cell('farL'),depth:()=>31,order:-14,haze:.8,lift:-.6,tint:.7});layer(scene,{...cell('farR'),depth:()=>34,order:-15,haze:.75,lift:-.6,tint:.7})
 front('branchL',[290,400],.35,'polyp',-6);front('stagL',[40,390],.9,'polyp',-5);front('fanL',[370,640],1.1,'fan',-5)
 front('anemone',[110,880],1.0,'soft',-4)
 front('tableA',[1400,690],.5,null,-7);front('tableB',[1290,720],.7,null,-6);front('tableC',[1420,770],1.0,null,-5)
 front('fanR',[1200,840],.9,'fan',-5);front('stagR',[1640,640],.7,'polyp',-5);front('purpleR',[1600,920],1.2,'polyp',-4)
 // Bommies that close the gaps between the big walls.
 const free=(name,at,scale,yaw,sway,order=-4)=>layer(scene,{...cell(name),at,scale,yaw,sway,order,haze:.7,flip:rnd()>.5,tint:.92})
 const spots=[[-11.6,6.5,1.5],[-8.5,11.6,1.2],[4.6,13.6,1.3],[11.2,9.2,1.6],[13.2,-1.2,1.3],[-13.4,-1.5,1.4]]
 const picks=[['fanL','stagR'],['purpleR','fanR'],['stagL','tableC'],['fanL','branchL'],['tableA','stagR'],['stagL','fanR']]
 spots.forEach(([a,b,s],i)=>{
 const yaw=Math.atan2(-a,-b),y=-4.35+.2*(i%3),dx=Math.cos(yaw),dz=-Math.sin(yaw)
 free(picks[i][0],[a-dx*.5,y-.35,b-dz*.5],.0082*s/1.2,yaw,picks[i][0].startsWith('fan')?'fan':'polyp',-6)
 free(picks[i][1],[a+dx*.9-a*.05,y-.55,b+dz*.9-b*.05],.0078*s/1.2,yaw+.2,picks[i][1].startsWith('fan')?'fan':picks[i][1].startsWith('table')?null:'polyp',-5)
 })
 layer(scene,{...cell('farR'),at:[4,FLOOR-.6,31],scale:.034,yaw:Math.PI,order:-15,haze:.8,tint:.7})
 return spots.map(([a,b,s])=>[a,-3.75,b,s])
}

export function sand(scene,rocks){
 const g=new T.PlaneGeometry(100,100,120,120);g.rotateX(-Math.PI/2)
 const p=g.attributes.position
 for(let i=0;i<p.count;i++)p.setY(i,sandHeight(p.getX(i),p.getZ(i)))
 g.computeVertexNormals()
 const m=new T.MeshBasicNodeMaterial(),w=positionWorld,q=w.xz
 const warp=noise(q.mul(.028)).level(1).gb.sub(.5)
 const line=q.x.mul(.55).add(q.y.mul(1.9)).add(warp.x.mul(15)).add(sin(q.x.mul(.9).add(warp.y.mul(8))).mul(.7)).mul(2.1)
 const near=positionView.length().smoothstep(5,24).oneMinus()
 const slope=cos(line).mul(.24).add(cos(line.mul(2.13).add(warp.y.mul(20))).mul(.09)).mul(near)
 const n=normalWorld.add(vec3(slope.mul(-.28),0,slope.mul(-.96))).normalize()
 // Two turned copies at unrelated scales hide the repeat of the noise tile.
 const turned=vec2(q.x.mul(.8).sub(q.y.mul(.6)),q.x.mul(.6).add(q.y.mul(.8)))
 const grit=noise(turned.mul(.293)).g.mul(.5).add(noise(q.mul(.107)).b.mul(.5))
 // Hollow light around everything that stands on the floor.
 let open=float(1)
 for(const [x,,z,s] of rocks)open=open.mul(q.sub(vec2(x,z)).length().smoothstep(.7*s,2.4*s).mul(.55).add(.45))
 const base=mix(vec3(.70,.67,.58),vec3(1.0,.97,.86),grit.smoothstep(.3,.72)).mul(sin(line).mul(.05).mul(near).add(.95))
 m.colorNode=submerge(base.mul(sunlight(w,n,{glow:2.1})).mul(open))
 const o=new T.Mesh(g,m);o.renderOrder=-19;o.frustumCulled=false;scene.add(o)
}

export function benthos(scene,extra){
 const pos=[],cols=[],idx=[],data=[],tau=2*Math.PI
 const stone={p:[],c:[],i:[]},unit=welded(new T.IcosahedronGeometry(1,Q.strands<.5?5:8)),blocks=[],tufts=[],taken=[],weeds=[]
 const dark=new T.Color(0x14282c),rust=new T.Color(0x8a5268),moss=new T.Color(0x6d9478),shade=new T.Color()
 function rock(x,y,z,w,h){
 const v=unit.attributes.position,b=stone.p.length/3,turn=rnd()*tau,ox=rnd()*9
 for(let i=0;i<v.count;i++){
 const a=v.getX(i),e=v.getY(i),d=v.getZ(i)
 const n=Math.sin(5*a+3*d+ox)*Math.cos(5*e-2*d+ox)+.5*Math.sin(12*d+9*e+ox)*Math.cos(10*a)+.28*Math.sin(27*a+19*e)*Math.cos(23*d-ox)
 const X0=a*w,Y0=e*h,Z0=d*w*.82
 const bump=Math.sin(3.1*X0+1.7*Y0+ox)*Math.cos(3.7*Z0-2.9*Y0+ox)*.5+Math.sin(7.3*X0-5.1*Z0)*Math.cos(6.7*Y0+ox)*.3+Math.sin(13*Y0+11*X0)*Math.cos(12*Z0)*.16
 const k=1+n*.05+bump*.17/Math.max(.6,w),X=X0*k,Z=Z0*k
 stone.p.push(x+X*Math.cos(turn)+Z*Math.sin(turn),y+e*k*h,z-X*Math.sin(turn)+Z*Math.cos(turn))
 // Hollows are shaded, and so is the foot of the rock.
 const cavity=T.MathUtils.clamp(.68+bump*.75,.2,1.2)*T.MathUtils.clamp((y+e*k*h-FLOOR)*.55+.35,.3,1)
 shade.copy(dark).lerp(rust,Math.max(0,.45*n+.24)).lerp(moss,Math.max(0,e*.65+n*.2)).multiplyScalar(cavity*1.5)
 stone.c.push(shade.r,shade.g,shade.b)
 }
 for(const i of unit.index.array)stone.i.push(b+i)
 }
 function strand(x,y,z,a,h,r,spread,leaf,root,tip){
 const b=pos.length/3,steps=leaf?18:15,sides=leaf?7:8,phase=rnd()*tau,twist=rnd()*2.6-1.3
 const dx=Math.cos(a),dz=Math.sin(a),light=.68+rnd()*.44
 for(let j=0;j<=steps;j++){
 const u=leaf?j/steps:j<=12?j*.075:[.95,.985,1][j-13],bend=spread*Math.pow(u,1.45)+Math.sin(phase+u*7.5)*h*(leaf?.105:.127)*u
 const cx=x+dx*bend,cy=y+h*u,cz=z+dz*bend
 const rad=leaf?r*(.065+Math.pow(Math.sin(u*Math.PI),.64))*(1+.12*Math.sin(u*21)):r*(1-.47*u+.52*Math.exp(-((u-.94)**2)/.006))*(j>=13?[1,.78,.025][j-13]:1)
 const color=root.clone().lerp(tip,leaf?u:Math.pow(u,2.25)).multiplyScalar(light*(.36+.74*u)),angle=a+u*twist
 for(let k=0;k<sides;k++){
 const v=leaf?k/(sides-1)*2-1:k*tau/sides,lateral=leaf?v:Math.sin(v),out=leaf?.24*v*v+.11*Math.sin(20*u+phase)*v:Math.cos(v)
 pos.push(cx+rad*(Math.cos(angle)*out-Math.sin(angle)*lateral),cy,cz+rad*(Math.sin(angle)*out+Math.cos(angle)*lateral))
 const stripe=leaf&&k===3?1.56:1
 cols.push(color.r*stripe,color.g*stripe,color.b*stripe);data.push(u*u*h,phase,leaf?u:-u)
 if(j<steps&&(!leaf||k<sides-1)){
 const q=b+j*sides+k,l=b+j*sides+(k+1)%sides
 idx.push(q,l,q+sides,l,l+sides,q+sides)
 }}}
 }
 const leaves=Math.round(15*Q.strands),arms=Math.round(136*(Q.strands*.5+.5)),thick=1+(1-Q.strands)*.35
 for(const [i,[x,y,z,s]] of gardens.entries()){
 const depth=(6.98+y)/2;blocks.push(stone.i.length);tufts.push(idx.length)
 rock(x,y-depth,z,1.32*s,depth)
 for(let j=0;j<8;j++){const a=j*2.4;rock(x+Math.cos(a)*.91*s,y-depth-.13,z+Math.sin(a)*.7*s,.73*s,depth*(.65+rnd()*.42))}
 for(let j=0;j<8;j++){
 const angle=j*2.4,rx=x+s*Math.cos(angle)*1.02,rz=z+s*Math.sin(angle)*.88
 rock(rx+.1,y-depth-.38,rz+.1,.48*s,depth-.11)
 taken.push([rx,rz,.3*s]);weeds.push([rx+Math.cos(angle)*.3*s,y-1.02,rz+Math.sin(angle)*.3*s])
 const height=s*(.6+rnd()*1.25)*(Math.sin(angle)>.3?.54:1)
 for(let k=0;k<leaves;k++)strand(rx+rnd()*.24,y-1.02,rz+rnd()*.19,rnd()*tau,height*(.62+rnd()*.64),s*(.024+rnd()*.045)*thick,s*(.12+rnd()*.8),true,new T.Color(0x06302c),new T.Color([0x7d9444,0x3b8e70,0x6f9a5c,0x9c9148][k%4]))
 }
 for(let j=0;j<2;j++){
 const center=x+(j?.51:-.17)*s,cz=z+(j?.51:.14)*s,size=s*(j?.57:1)
 const palette=[[0x8a3a4c,0xf2b79c],[0x2a6a68,0xb4dc92],[0x643a74,0xe49cd2]][(i+j)%3]
 rock(center,y-.26,cz,.63*size,.34);taken.push([center,cz,.62*size])
 for(let k=0;k<arms;k++){
 const a=k*2.39996,r=Math.sqrt((k+.4)/arms)
 strand(center+Math.cos(a)*r*.46*size,y-.14-r*r*.08,cz+Math.sin(a)*r*.46*size,a,size*(.55+.36*rnd()-.24*r*r),size*(.018+rnd()*.019)*thick,size*r*(.19+.21*rnd()),false,new T.Color(palette[0]),new T.Color(palette[1]))
 }}
 }
 for(const [x,y,z,s] of extra){
 const h=(y-FLOOR)/2+.35;blocks.push(stone.i.length)
 rock(x,FLOOR+h-.35,z,1.5*s,h);for(let j=0;j<5;j++)rock(x+Math.cos(j*1.9)*1.2*s,FLOOR+h*.4-.3,z+Math.sin(j*1.9)*1.1*s,.7*s,h*(.55+.4*rnd()))
 }
 const w=positionWorld
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(stone.p,3));rg.setAttribute('tint',new T.Float32BufferAttribute(stone.c,3))
 rg.setIndex(stone.i);rg.computeVertexNormals()
 // Project from three sides, so steep faces are not streaked.
 const rm=new T.MeshBasicNodeMaterial(),nw=normalWorld.normalize(),k=pow(abs(nw),3),share=k.div(k.x.add(k.y).add(k.z))
 const tri=f=>noise(w.zy.mul(f)).mul(share.x).add(noise(w.xz.mul(f)).mul(share.y)).add(noise(w.xy.mul(f)).mul(share.z))
 const wide=tri(.29),mid=tri(.83),close=tri(2.3),fine=close.b.mul(.65).add(mid.g.mul(.35))
 const rough=wide.g.mul(.55).add(mid.b.mul(.45)),bump=mid.gb.sub(.5).add(close.gb.sub(.5).mul(.7)).mul(1.2)
 const crust=mix(mix(attribute('tint','vec3'),vec3(.42,.36,.24),wide.b.smoothstep(.5,.72).mul(.5)).mul(rough.mul(1.1).add(.1)).mul(fine.mul(1.9).add(.25)),vec3(.40,.17,.26),mid.g.smoothstep(.6,.74).mul(fine))
 rm.colorNode=submerge(crust.mul(sunlight(w,nw.add(vec3(bump.x,bump.x.mul(bump.y),bump.y)).normalize())))
 // Nearest things first, sand and open water last: whatever is hidden behind
 // a rock then never runs its shader.
 const place=(whole,starts,m,to)=>{for(const part of whole.parts??=pieces(whole,starts)){const o=new T.Mesh(part,m);o.renderOrder=-20;to.add(o)}}
 place(rg,blocks,rm,scene)

 const g=new T.BufferGeometry()
 for(const [name,arr] of Object.entries({position:pos,tint:cols,flow:data}))g.setAttribute(name,new T.Float32BufferAttribute(arr,3))
 g.setIndex(idx);g.computeVertexNormals()
 const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide}),f=attribute('flow','vec3'),p=positionGeometry
 // Tips answer the surge later than the base does.
 const late=p.sub(vec3(abs(f.z).mul(4.2),0,abs(f.z).mul(1.5))),flow=surge(late)
 const quiver=sin(clock.mul(2.3).add(f.y).sub(f.z.mul(2.6)))
 m.positionNode=p.add(vec3(flow.x.mul(.135).add(quiver.mul(.036)),abs(flow.x).mul(-.032),flow.z.mul(.13).add(quiver.mul(.03))).mul(f.x))
 const n=normalWorld,view=cameraPosition.sub(w).normalize(),leaf=f.z.step(0).oneMinus()
 const through=pow(view.negate().dot(vec3(...sunDir.toArray())).max(0),3).mul(leaf).mul(.9)
 const face=n.mul(n.dot(view).sign())
 const root=abs(f.z).smoothstep(0,.6).mul(.62).add(.38)
 const streak=sin(p.x.mul(165).add(p.z.mul(100)).add(f.z.mul(8))).mul(.05).add(.97)
 const gloss=pow(face.dot(view.add(vec3(...sunDir.toArray())).normalize()).max(0),22).mul(.16)
 const tone=attribute('tint','vec3').mul(streak).mul(root)
 m.colorNode=submerge(tone.mul(sunlight(w,face,{taps:Math.min(3,Q.taps),bias:.22})).add(tone.mul(through)).add(vec3(.6,.85,.9).mul(gloss)))
 place(g,tufts,m,scene)
 // What a creature dropped at (x,z) would land on.
 const solid=rg.parts.map(p=>new T.Mesh(p,new T.MeshBasicMaterial())),down=new T.Raycaster(),from=new T.Vector3(),drop=new T.Vector3(0,-1,0)
 const perch=(x,z)=>{
 down.set(from.set(x,4,z),drop);const hit=down.intersectObjects(solid,false)[0],floor=sandHeight(x,z)
 return hit&&hit.point.y>floor?{y:hit.point.y,n:hit.face.normal.clone()}:{y:floor,n:new T.Vector3(0,1,0)}
 }
 if(Q.solidShadow){
 place(rg,blocks,shadowMaterial(),shadowScene);place(g,tufts,shadowMaterial(m.positionNode),shadowScene)
 }
 return {perch,taken,weeds}
}
// Share the corners of an unindexed solid, so each is computed once, not six times.
function welded(g){
 const p=g.attributes.position,seen=new Map(),pos=[],idx=[],out=new T.BufferGeometry()
 for(let i=0;i<p.count;i++){
 const c=[p.getX(i),p.getY(i),p.getZ(i)],k=c.map(v=>Math.round(v*1e4)).join()
 if(!seen.has(k)){seen.set(k,pos.length/3);pos.push(...c)}
 idx.push(seen.get(k))
 }
 out.setAttribute('position',new T.Float32BufferAttribute(pos,3));out.setIndex(idx)
 return out
}
// Split one big mesh by site. The parts share its vertex buffers, and those
// outside the view are skipped.
function pieces(whole,starts){
 const all=whole.index.array,p=whole.attributes.position,v=new T.Vector3()
 return starts.map((from,i)=>{
 const part=new T.BufferGeometry(),list=all.slice(from,starts[i+1]??all.length),box=new T.Box3()
 for(const k in whole.attributes)part.setAttribute(k,whole.attributes[k])
 part.setIndex(new T.BufferAttribute(list,1))
 for(const k of list)box.expandByPoint(v.fromBufferAttribute(p,k))
 part.boundingSphere=box.getBoundingSphere(new T.Sphere());part.boundingSphere.radius+=.5
 return part
 })
}
