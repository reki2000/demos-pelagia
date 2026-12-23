// Green sea turtle, Chelonia mydas. Shell: a heart-shaped carapace with five
// vertebral and four pairs of costal scutes, a nuchal and a ring of marginals;
// four pairs of inframarginals below. Head: one pair of prefrontal scales, four
// scales behind each eye. One claw on every flipper.
// The skin is painted once into a texture; [u,v] below are parts of its panels.
const {sin:S,cos:C,abs:A,max,min,hypot,sqrt,PI,pow}=Math,TAU=PI*2,SIZE=1024
const step=(x,a,b)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t
const blend=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]
const line=(p,x)=>{let i=0;while(i<p.length-2&&x>p[i+1][0])i++;const t=min(1,max(0,(x-p[i][0])/(p[i+1][0]-p[i][0])));return p[i].map((v,k)=>k?lerp(v,p[i+1][k],t*t*(3-2*t)):x)}
const hash=(x,y)=>{const h=S(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h)}
// Smooth noise reads its random numbers from a table; hashing each is slow.
const table=new Float32Array(65536);for(let i=0;i<65536;i++)table[i]=hash(i&255,i>>8)
const cellNoise=(i,j)=>table[(j&255)<<8|i&255]
function noise(x,y){const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return lerp(lerp(cellNoise(i,j),cellNoise(i+1,j),u),lerp(cellNoise(i,j+1),cellNoise(i+1,j+1),u),v)}
const cloud=(x,y)=>noise(x,y)*.55+noise(x*2.1+7,y*2.1)*.3+noise(x*4.3,y*4.3+3)*.15
// Panels of the texture: x, y, width, height in pixels.
const panels={shell:[0,0,1024,512],head:[0,512,512,512],flipper:[512,512,512,256],belly:[512,768,512,128],under:[512,896,512,128]}
// Half-width of the carapace from front (0) to back (1): broad shoulders, then
// a taper to a blunt point.
const LENGTH=.84,FRONT=-.4
const halfWidth=t=>.335*(t<.4?pow(S(min(1,(t+.012)/.412)*PI/2),.62):pow(C(min(1,(t-.4)/.606)*PI/2),.66)*(1-.06*S((t-.4)/.6*PI)))
const RIM=1200,rim=[];for(let i=0;i<=RIM;i++){const a=(1-C(i/RIM*PI))/2;rim.push([a*LENGTH,halfWidth(a)])}
let trail=0;const along=rim.map((p,i)=>i?trail+=hypot(p[0]-rim[i-1][0],p[1]-rim[i-1][1]):0)
// Distance to the rim and position along it, on a lattice over half the shell:
// looking up a million pixels one by one would hold up the page for seconds.
const NU=256,NR=64,lattice=new Float32Array((NU+1)*(NR+1)*2)
for(let i=0;i<=NU;i++)for(let j=0;j<=NR;j++){
 const x=i/NU*LENGTH,z=j/NR*halfWidth(i/NU);let d=9,near=0
 for(let k=0;k<=RIM;k++){const a=x-rim[k][0],b=z-rim[k][1],q=a*a+b*b;if(q<d){d=q;near=k}}
 lattice[(i*(NR+1)+j)*2]=sqrt(d);lattice[(i*(NR+1)+j)*2+1]=along[near]/trail
}
function toRim(u,r,m){
 const x=min(NU-1e-3,max(0,u*NU)),y=min(NR-1e-3,max(0,r*NR)),i=x|0,j=y|0,a=x-i,b=y-j,k=(i*(NR+1)+j)*2+m,l=k+(NR+1)*2
 return (lattice[k]*(1-b)+lattice[k+2]*b)*(1-a)+(lattice[l]*(1-b)+lattice[l+2]*b)*a
}
const seams=[.055,.205,.395,.585,.765,.915],apex=[.13,.3,.49,.675,.845]
const gamma=Uint8Array.from({length:4096},(_,i)=>Math.round(255*pow(i/4095,1/2.2)))
// Every pixel first learns which plate it is on, then how far it is from a seam.
function plates([X,Y,W,H],id,paint,data){
 const n=W*H,own=new Int16Array(n),far=new Float32Array(n)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)own[y*W+x]=id((x+.5)/W,(y+.5)/H)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=y*W+x;far[k]=x+1<W&&own[k+1]!==own[k]||y+1<H&&own[k+W]!==own[k]||x&&own[k-1]!==own[k]||y&&own[k-W]!==own[k]?.5:99}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=y*W+x;if(x)far[k]=min(far[k],far[k-1]+1);if(y){far[k]=min(far[k],far[k-W]+1);if(x)far[k]=min(far[k],far[k-W-1]+1.41);if(x+1<W)far[k]=min(far[k],far[k-W+1]+1.41)}}
 for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){const k=y*W+x;if(x+1<W)far[k]=min(far[k],far[k+1]+1);if(y+1<H){far[k]=min(far[k],far[k+W]+1);if(x)far[k]=min(far[k],far[k+W-1]+1.41);if(x+1<W)far[k]=min(far[k],far[k+W+1]+1.41)}}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const k=y*W+x,c=paint((x+.5)/W,(y+.5)/H,own[k],far[k]),o=((Y+y)*SIZE+X+x)*4
 for(let m=0;m<3;m++)data[o+m]=gamma[min(1,max(0,c[m]))*4095|0]
 data[o+3]=255
 }
}
const cell=(seeds,sx=1,sy=1)=>(u,v)=>{let best=99,n=0;for(let i=0;i<seeds.length;i++){const p=seeds[i],a=(u-p[0])*sx,b=(v-p[1])*sy,d=(a*a+b*b)/(p[2]*p[2]);if(d<best){best=d;n=i}}return n}
export function paintTurtle(rgb){
 const data=new Uint8Array(SIZE*SIZE*4),brown=rgb(0x4a3a1d),olive=rgb(0x4f5128),amber=rgb(0xb5843c),gold=rgb(0xd9b468),dark=rgb(0x1f1a10),cream=rgb(0xe8d9ac),scale=rgb(0x3b3524),umber=rgb(0x5b4a2b)
 // Carapace: u from front to back, v from the left edge over to the right.
 const middle={},shell=(u,v)=>{
 const r=A(v-.5)*2,w=widthAt(u),x=u*LENGTH,z=r*w,side=v<.5?0:1
 const d=toRim(u,r,0),s=toRim(u,r,1)
 if(d<.05*(1-.25*S(u*PI))){if(s<.045)return 0;return 1+side*20+min(11,(s-.045)/.955*12|0)}
 let i=0;while(i<4&&u>seams[i+1])i++
 // Vertebrals are hexagons: narrow where they meet, wide in their middle.
 const a=seams[i],m=apex[i],b=seams[i+1],edge=lerp(.055,.115,u<m?step(u,a,m)*.35+.65*min(1,max(0,(u-a)/(m-a))):1-min(1,max(0,(u-m)/(b-m))))*(1.08-.35*u)
 if(z<edge)return 50+i
 let j=0;while(j<3&&u>apex[j+1]+(z-.1)*.16)j++
 return 60+j+side*10
 }
 const [,,W,H]=panels.shell,ids=new Map(),wide=Float32Array.from({length:W},(_,x)=>halfWidth((x+.5)/W)),widthAt=u=>wide[min(W-1,u*W|0)]
 for(let y=0;y<H;y+=4)for(let x=0;x<W;x+=4){const u=x/W,v=y/H,k=shell(u,v),m=ids.get(k)||[0,0,0];m[0]+=u*LENGTH;m[1]+=(v-.5)*2*widthAt(u);m[2]++;ids.set(k,m)}
 for(const [k,m] of ids)middle[k]=[m[0]/m[2]+(k>=50?.035:0),m[1]/m[2]*(k>=60?.86:1)]
 plates(panels.shell,shell,(u,v,k,d)=>{
 const x=u*LENGTH,z=(v-.5)*2*widthAt(u),c=middle[k]||[x,z],a=Math.atan2(z-c[1],x-c[0]),l=hypot(x-c[0],z-c[1]),rimmed=k<50
 // Streaks fan out from the oldest part of each scute, broken by mottling.
 const patch0=cloud(x*24+k*3,z*24),ray=noise(a*(rimmed?3.4:7.5)+k*9,l*13+k)*.5+noise(a*17+k*5,l*30)*.3+patch0*.2,patch=cloud(x*15+k,z*15)
 let q=blend(brown,olive,step(cloud(x*7,z*7+5),.3,.7))
 q=blend(q,amber,step(ray,.42,.7)*(.3+.5*step(l,.012,.07)));q=blend(q,gold,step(ray,.6,.8)*.4*step(patch,.35,.7))
 q=blend(q,dark,step(patch,.58,.78)*.62)
 const ring=S(d*.55+patch*3)*.5+.5;q=q.map(w=>w*(.93+.1*ring*step(d,4,12)))
 q=blend(cream,q,step(d,1.6,rimmed?6:4.5)*.45+.55);return blend(dark,q,step(d,.7,2.6))
 },data)
 // Head: u from the neck to the beak, v from the crown (0) down to the throat.
 const seeds=[[.43,.0,1.9],[.6,.0,1.35],[.72,.0,.9],[.83,.115,1.25],[.55,.2,1.1],[.67,.19,.95],[.42,.24,1.1],[.5,.4,.95],[.55,.5,.95],[.52,.3,.9],[.6,.565,.95],[.93,.0,.8]]
 for(let i=0;i<7;i++)for(let j=0;j<3;j++)seeds.push([.36+j*.055+hash(i,j)*.02,.42+i*.05+hash(j,i)*.02,.6])
 for(let i=0;i<8;i++)for(let j=0;j<15;j++)seeds.push([i*.045+hash(i,j)*.02,j/14+(i%2)*.035,.45])
 plates(panels.head,cell(seeds,1,.62),(u,v,k,d)=>{
 const tone=hash(k,3),spot=cloud(u*22,v*16),neck=1-step(u,.28,.4)
 let q=blend(blend(scale,umber,tone*.7),brown,step(spot,.5,.8)*.5)
 q=blend(q,amber,step(spot,.62,.8)*.35*(1-neck))
 q=blend(blend(cream,amber,.25),q,step(d,.8,neck?3:5.5))
 q=blend(q,cream,step(v,.6,.76)*(1-.25*neck))
 const beak=step(u,.8,.88)*step(v,.18,.34);q=blend(q,blend(amber,umber,.45+.3*spot),beak*(1-step(v,.62,.8)*.6))
 // The line of the mouth curves down below the eye.
 const lip=.52+.1*step(1-u,.02,.24),m=A(v-lip);if(u>.76)q=blend(q,dark,(1-step(m,.006,.016))*step(u,.76,.8))
 const nose=hypot((u-.965)*1.3,(v-.24)*.8);return blend(dark,q,step(nose,.012,.02))
 },data)
 // Flippers: u from shoulder to tip, v from the leading to the trailing edge.
 const pads=[];for(let i=0;i<15;i++){const u=(i+.5)/15;pads.push([u,.07,1.15]);for(let j=0;j<5;j++)pads.push([u+(j%2)*.033+hash(i,j)*.014,.26+j*.165+hash(j,i)*.03,.95-.05*j+.35*step(u,.55,.9)])}
 const pad=cell(pads,1.6,1)
 plates(panels.flipper,pad,(u,v,k,d)=>{
 const spot=cloud(u*18,v*9);let q=blend(blend(scale,umber,hash(k,8)*.75),brown,step(spot,.5,.8)*.5)
 q=blend(blend(cream,amber,.3),q,step(d,.6,4.2));return blend(q,cream,step(v,.93,1)*.35)
 },data)
 plates(panels.under,pad,(u,v,k,d)=>{
 const blot=step(cloud(u*6+4,v*4),.4,.62)*step(u,.3,.75);let q=blend(cream,umber,blot*.75);return blend(q.map(w=>w*.8),q,step(d,.4,2))
 },data)
 // Plastron: six pairs of plates and the row of inframarginals beside them.
 const joints=[.13,.3,.46,.63,.8]
 plates(panels.belly,(u,v)=>{const z=(v-.5)*2,r=A(z),s=z<0?0:50;if(r>.7&&u>.2&&u<.82)return s+20+min(3,(u-.2)/.155|0);let i=0;while(i<5&&u>joints[i]-r*r*.05)i++;return s+i},(u,v,k,d)=>{
 const q=blend(cream,gold,.2+.35*cloud(u*8,v*5));return blend(q.map(w=>w*.62),q,step(d,.5,2.5))
 },data)
 return data
}
export function turtle(s,rgb){
 const data=s.map=paintTurtle(rgb),ink=[.005,.005,.007]
 // Colour for the guide picture, texture position for the renderer.
 const skin=(name,u,v)=>{
 const [X,Y,W,H]=panels[name],x=X+2+(W-4)*min(1,max(0,u)),y=Y+2+(H-4)*min(1,max(0,v)),o=((y|0)*SIZE+(x|0))*4,c=[0,1,2].map(m=>pow(data[o+m]/255,2.2))
 c.uv=[x/SIZE,y/SIZE];return c
 }
 const both=f=>{f(1);f(-1)},n=x=>max(4,Math.round(x*s.fine))
 // Shell. The dome is highest over the shoulders; the edge flares out slightly.
 const rise=t=>.135*pow(S(min(1,max(0,t*.93+.05))*PI),.7)*(1.12-.35*t)
 const top=(t,r)=>{const m=A(r);return .005+rise(t)*(1-pow(m,2.5))+.012*pow(m,8)*S(t*PI)+.006*(1-m)*S(t*PI)*(1-step(m,0,.1))}
 const spread=q=>S(q*PI/2),plan=t=>(1-C(t*PI))/2
 const saw=t=>t>.62?.0055*(A((t*17)%1-.5)*2-.5)*step(t,.62,.75):0
 s.grid(n(54),n(44),(a,b)=>{const t=plan(a),r=spread(b*2-1),w=halfWidth(t)+saw(t);return [[FRONT+t*LENGTH,top(t,r),r*w],skin('shell',t,(r+1)/2)]})
 s.grid(n(30),n(22),(a,b)=>{
 const t=plan(a),r=spread(b*2-1),m=A(r),w=halfWidth(t)+saw(t),deep=.1*pow(S(PI*min(1,max(0,t*.9+.06))),.55)
 return [[FRONT+t*LENGTH,.017*S(t*PI)+.005-deep*(1-pow(m,3.2))-.0,r*w],skin('belly',t,(r+1)/2)]
 })
 // Neck and head in one skin: x, height, half-height, half-width.
 const form=[[-.27,-.02,.07,.12],[-.36,-.012,.066,.098],[-.42,.0,.056,.07],[-.465,.012,.06,.064],[-.505,.02,.068,.071],[-.545,.021,.068,.068],[-.585,.012,.058,.054],[-.615,.0,.043,.038],[-.634,-.008,.028,.023],[-.643,-.013,.001,.001]]
 const nod=p=>({axis:[0,.02*max(0,-p[0]-.3)*4,.02*max(0,-p[0]-.3)*4],wave:[0,.6,0]})
 s.grid(n(44),n(32),(a,b)=>{
 const x=lerp(-.27,-.643,1-pow(1-a,1.35));let i=0;while(i<form.length-2&&x<form[i+1][0])i++
 const p=form[i],q=form[i+1],f=(x-p[0])/(q[0]-p[0]),g=k=>{const o=form[max(0,i-1)],e=form[min(form.length-1,i+2)],f2=f*f,f3=f2*f;return i===form.length-2?p[k]+(q[k]-p[k])*(k===1?f:1-sqrt(max(0,1-f*f))):.5*(2*p[k]+(q[k]-o[k])*f+(2*o[k]-5*p[k]+4*q[k]-e[k])*f2+(3*p[k]-o[k]-3*q[k]+e[k])*f3)}
 const w=b*TAU,c=C(w),z=S(w),h=g(2),wide=g(3),u=(-x-.3)/.343,v=b<.5?b*2:2-b*2
 // Flat crown, full cheeks, a narrower jaw.
 const brow=1+.09*step(u,.66,.74)*(1-step(u,.84,.92))*step(z*z,.45,.8)*(c>0?1:.3),y=c>0?pow(c,.86):-pow(-c,.9),at=[x,g(1)+y*h,z*wide*brow*(c<0?1-.16*c*c:1)]
 return [at,skin('head',u,v),nod(at)]
 },true)
 both(k=>{
 const e=[-.572,.032,k*.0545],m=nod(e)
 // Heavy lids around a large dark eye.
 s.blob(e,[.0215,.0165,.012],rgb(0x2d2719),{rows:9,cols:14,move:()=>m});s.blob([e[0]-.001,e[1],e[2]+k*.0045],[.0155,.0115,.0105],ink,{rows:9,cols:12,move:()=>m})
 // Flippers: a curved midline [x,z], half chord, thickness.
 const paddle=(mid,rows,cols,sweep,claw)=>{
 const at=u=>{const f=u*(mid.length-1),i=min(mid.length-2,f|0),t=f-i,p=mid[i],q=mid[i+1],o=mid[max(0,i-1)],e=mid[min(mid.length-1,i+2)];return p.map((_,m)=>.5*(2*p[m]+(q[m]-o[m])*t+(2*o[m]-5*p[m]+4*q[m]-e[m])*t*t+(3*p[m]-o[m]-3*q[m]+e[m])*t*t*t))}
 const spot=(a,b,sign)=>{
 const u=1-pow(1-a,1.25),p=at(u),q=at(min(1,u+.01)),r=at(max(0,u-.01)),dx=q[0]-r[0],dz=q[1]-r[1],l=hypot(dx,dz)||1,c=-C(b*PI),half=max(.0005,p[2])
 // Rounded and thick in front, thin behind, like a wing.
 const fat=max(.0012,p[3])*pow(max(0,1-c*c),.5)*(1.18-.5*(c+1)/2)
 return [[p[0]+dz/l*half*c*1,p[4]+sign*fat,k*(p[1]-dx/l*half*c)],u,(c+1)/2]
 }
 for(const [sign,name] of [[1,'flipper'],[-1,'under']])s.grid(n(rows),n(cols),(a,b)=>{const [p,u,v]=spot(a,b,sign);return [p,skin(name,u,v),sweep(p,u)]})
 const [o]=spot(claw[0],0,1),[o2]=spot(claw[0]+.02,0,1);s.tube([[o[0]+.006,o[1],o[2],.007],[o[0]-.006,o[1],o[2]+k*.006,.004],[o2[0]-.014,o[1],o2[2]+k*.012,.001]],rgb(0x2a2418),{sides:5,rings:3,move:sweep})
 }
 paddle([[-.2,.13,.075,.04,-.03],[-.27,.24,.07,.034,-.03],[-.325,.35,.066,.025,-.03],[-.318,.46,.07,.018,-.03],[-.262,.57,.063,.013,-.031],[-.18,.67,.048,.009,-.033],[-.09,.745,.03,.006,-.035],[-.02,.785,.001,.002,-.036]],38,12,s.swing([-.21,-.03,k*.17],[.14,1,0],.95,{gait:1,power:1.12,lag:.9}),[.4])
 paddle([[.26,.09,.05,.03,-.035],[.33,.155,.052,.022,-.037],[.4,.205,.064,.013,-.04],[.47,.24,.066,.008,-.042],[.53,.262,.046,.005,-.043],[.563,.272,.001,.002,-.043]],20,10,s.swing([.28,-.03,k*.12],[0,1,0],.4,{gait:1,phase:1.8,power:1}),[.5])
 })
 s.tube([[.36,-.02,0,.03],[.43,-.022,0,.017],[.475,-.028,0,.003]],rgb(0x5b4a2b),{sides:8,rings:5})
}
