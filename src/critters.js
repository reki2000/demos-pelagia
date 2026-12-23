// Animals that are not fish, built from tubes and rounded bodies in code.
// Every vertex carries its own swing: direction and reach (axis), the matching
// pull toward its root so that limbs keep their length, and timing (wave).
import * as T from 'three/webgpu'
import {positionWorld,positionGeometry,normalGeometry,cameraPosition,attribute,vec2,vec3,float,sin,mix,abs,pow,uniform,varying} from 'three/tsl'
import {Q} from './quality.js'
import {clock,noise,submerge,sunlight,shadowScene,shadowMaterial,sunDir} from './water.js'
const V=T.Vector3,TAU=Math.PI*2,{sin:S,cos:C,sqrt,abs:A,max,min,exp,PI}=Math
const rgb=h=>{const c=new T.Color(h);return [c.r,c.g,c.b]}
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*min(1,max(0,t)))
let seed=99
const rnd=()=>((seed=seed*16807%2147483647)/2147483647),span=(a,b)=>a+(b-a)*rnd()
const fine=Q.hero>100?1:.7,many=n=>max(3,Math.round(n*fine))
const REST={axis:[0,0,0],wave:[0,0,0]}
// Swing about a root point. speed follows the clock, gait follows the steps.
const swing=(root,axis,gain,{speed=1,gait=0,lag=0,phase=0,power=1.5}={})=>(p,u)=>{
 const l=p.map((v,i)=>v-root[i]),d=Math.hypot(...l)||1e-4,k=gain*Math.pow(d,power)
 return {axis:axis.map(v=>v*k),pull:l.map(v=>v/d*k*k/(2*d)),wave:[phase-u*lag,speed,gait]}
}
class Shape{
 constructor(){this.pos=[];this.tint=[];this.axis=[];this.pull=[];this.wave=[];this.idx=[]}
 vertex(p,color,move=REST){this.pos.push(...p);this.tint.push(...color);this.axis.push(...move.axis);this.pull.push(...(move.pull||[0,0,0]));this.wave.push(...move.wave);return this.pos.length/3-1}
 grid(nu,nv,at,wrapV=false){
 const b=this.pos.length/3,w=wrapV?nv:nv+1
 for(let i=0;i<=nu;i++)for(let j=0;j<w;j++)this.vertex(...at(i/nu,j/nv))
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const p=b+i*w+j,q=b+i*w+(j+1)%w;this.idx.push(p,p+w,q,q,p+w,q+w)}
 }
 // points: [x,y,z,radius,flatness]. The path is smoothed; both ends close.
 tube(points,color,{rings=max(3,points.length*2),sides=6,move,shape,up=[0,1,0]}={}){
 const curve=new T.CatmullRomCurve3(points.map(p=>new V(p[0],p[1],p[2])),false,'centripetal'),n=points.length-1
 const at=u=>{const k=min(n-1e-6,u*n),i=k|0,f=k-i,a=points[i],b=points[i+1];return [a[3]+(b[3]-a[3])*f,(a[4]??1)+((b[4]??1)-(a[4]??1))*f]}
 const tangent=new V(),side=new V(),over=new V(),c=new V(),lift=new V(...up)
 this.grid(rings+2,sides,(q,v)=>{
 const k=Math.round(q*(rings+2)),u=min(1,max(0,(k-1)/rings)),end=k===0||k===rings+2
 curve.getPoint(u,c);curve.getTangent(u,tangent)
 side.crossVectors(tangent,lift);if(side.lengthSq()<1e-3)side.set(0,0,1);side.normalize();over.crossVectors(side,tangent)
 let [r,flat]=at(u);if(shape)r*=shape(u,v);if(end)r=1e-5
 const s=S(v*TAU)*r,o=C(v*TAU)*r*flat,p=[c.x+side.x*s+over.x*o,c.y+side.y*s+over.y*o,c.z+side.z*s+over.z*o]
 return [p,typeof color==='function'?color(u,v,p):color,move?.(p,u)]
 },true)
 }
 blob([x,y,z],[rx,ry,rz],color,{rows=8,cols=12,warp,move}={}){
 rows=many(rows);cols=many(cols)
 this.grid(rows,cols,(u,v)=>{
 const a=u*PI,b=v*TAU,d=[-C(a),S(a)*C(b),S(a)*S(b)],k=warp?warp(d):1,p=[x+d[0]*rx*k,y+d[1]*ry*k,z+d[2]*rz*k]
 return [p,typeof color==='function'?color(d,p):color,move?.(p,0)]
 },true)
 }
 eye(p,r,white=null){if(white)this.blob(p,[r,r,r],white,{rows:5,cols:7});this.blob([p[0]-r*.25,p[1]+r*.1,p[2]+Math.sign(p[2])*r*.35],[r*.72,r*.72,r*.72],[.004,.005,.008],{rows:5,cols:7})}
 build(){
 const g=new T.BufferGeometry()
 for(const [k,v] of [['position',this.pos],['tint',this.tint],['axis',this.axis],['pull',this.pull],['wave',this.wave]])g.setAttribute(k,new T.Float32BufferAttribute(v,3))
 g.setIndex(this.idx);g.computeVertexNormals();g.computeBoundingBox()
 return g
 }
}
const both=f=>{f(1);f(-1)}
const ink=[.006,.007,.01]
// ---------------------------------------------------------------- the animals
function seahorse(s){
 const skin=rgb(0xd9a441),dark=rgb(0x8a5a1c),pale=rgb(0xf3d996)
 const ring=(u,v)=>1+.1*pow2(S(u*PI*24))+.07*A(C(v*TAU*2))
 s.tube([[-.035,.35,0,.045],[-.02,.29,0,.047],[-.055,.2,0,.066],[-.065,.09,0,.078],[-.035,-.02,0,.062],[.015,-.11,0,.036],[.04,-.2,0,.027],[.03,-.29,0,.022],[-.02,-.355,0,.018],[-.085,-.35,0,.015],[-.105,-.295,0,.012],[-.07,-.262,0,.009],[-.042,-.29,0,.006]],
 (u,v,p)=>blend(blend(skin,dark,pow2(S(u*PI*24))*.55+.25*(C(v*TAU)<-.3)),pale,u<.4&&p[0]<-.09?.7:0),{rings:many(74),sides:many(9),shape:ring,up:[1,0,0],move:swing([.01,-.1,0],[0,0,1],.25,{speed:1.1})})
 s.blob([-.05,.4,0],[.066,.05,.036],d=>blend(skin,dark,d[1]>.55?.5:0),{warp:d=>1+.12*max(0,d[1])})
 s.tube([[-.09,.393,0,.022],[-.15,.372,0,.0145],[-.205,.352,0,.0145],[-.226,.345,0,.02],[-.232,.343,0,.012]],u=>blend(skin,dark,A(S(u*16))*.35),{rings:9,sides:7})
 for(let i=0;i<5;i++)s.tube([[-.03+.012*C(i*1.26),.435,.012*S(i*1.26),.009],[-.022+.034*C(i*1.26),.482,.026*S(i*1.26),.002]],dark,{sides:4,rings:2})
 both(k=>{s.eye([-.072,.41,k*.031],.0135,pale)
 s.grid(4,5,(u,v)=>[[-.012+u*.035,.33+v*.045-.012,k*(.034+u*.018)],blend(pale,skin,v),{axis:[0,0,k*.014*u],wave:[v*3,15,0]}])})
 for(let i=0;i<13;i++){const y=.27-i*.031,x=.018+(i>8?(i-8)*.009:-.012*S(i/8*PI)*-1);s.tube([[x-.02,y,0,.011],[x+.022,y+.008,0,.001]],dark,{sides:4,rings:2})}
 // The dorsal fin does all the work: a fast ripple running down it.
 s.grid(9,3,(u,v)=>{const y=.07-u*.12;return [[.015+v*(.085*S(.35+u*2.5))+.006,y+v*.012,0],blend(skin,pale,v),{axis:[0,0,.02*v],wave:[-u*7,17,0]}]})
}
const pow2=x=>x*x
function star(s,{arms=5,reach=.5,thick=.075,tip=.03,core=.1,color,spot,tone=0,curl=.05,flat=.75,knobs}){
 for(let i=0;i<arms;i++){
 const a=i/arms*TAU+span(-.08,.08),L=reach*span(.88,1.06),bend=span(-curl,curl)*2,pts=[]
 for(let k=0;k<=6;k++){const u=k/6,r=u*L,w=a+bend*u*u*2;pts.push([C(w)*r,thick*flat*(.85-.45*u),S(w)*r,thick+(tip-thick)*Math.pow(u,.8),flat])}
 s.tube(pts,(u,v,p)=>{const h=pow2(S(p[0]*71+a)*S(p[2]*67));return blend(color,spot,h*tone+(p[1]<.012?.6:0))},{rings:many(16),sides:many(9),move:(p,u)=>({axis:[0,.018*pow2(max(0,u-.55))*4,0],wave:[i*1.7,.5,0]})})
 if(knobs)for(let k=0;k<3;k++){const u=.24+k*.24,r=u*L,w=a+bend*u*u*2,t=(thick+(tip-thick)*Math.pow(u,.8));s.tube([[C(w)*r,thick*flat*(.85-.45*u)+t*flat*.7,S(w)*r,.026*(1-k*.2)],[C(w)*r,thick*flat*(.85-.45*u)+t*flat+.045*(1-k*.25),S(w)*r,.004]],knobs,{sides:6,rings:3})}
 }
 s.blob([0,thick*flat*.85,0],[core,thick*flat*.95,core],(d,p)=>blend(color,spot,pow2(S(p[0]*71)*S(p[2]*67))*tone))
}
function brittle(s){
 const a=rgb(0x5d2f3a),b=rgb(0xd8b48a)
 for(let i=0;i<5;i++){
 const w=i/5*TAU,pts=[],f=span(0,6)
 for(let k=0;k<=9;k++){const u=k/9,r=.05+u*.52,q=w+.34*S(u*6+f)*u;pts.push([C(q)*r,.022+.012*S(u*5),S(q)*r,.021*(1-u*.82)])}
 s.tube(pts,u=>S(u*70)>.1?a:b,{rings:many(44),sides:5,move:(p,u)=>({axis:[-S(w)*.05*u*u,.01*u,C(w)*.05*u*u],wave:[i*2-u*5,.9,0]})})
 for(let k=2;k<26;k++){const u=k/27,j=min(8,u*9|0),t=u*9-j,P=[0,1,2].map(n=>pts[j][n]+(pts[j+1][n]-pts[j][n])*t);both(m=>s.tube([[P[0],P[1],P[2],.004],[P[0]-S(w)*m*.034*(1-u*.6),P[1]+.004,P[2]+C(w)*m*.034*(1-u*.6),.001]],b,{sides:3,rings:1,move:()=>({axis:[-S(w)*.05*u*u,.01*u,C(w)*.05*u*u],wave:[i*2-u*5,.9,0]})}))}
 }
 s.blob([0,.028,0],[.075,.028,.075],d=>blend(a,b,S(Math.atan2(d[2],d[1]||1e-3)*5)>.4?.8:.1))
}
function urchin(s,{n,length,radius,body,spine,tip,dots}){
 s.blob([0,radius*.82,0],[radius,radius*.82,radius],(d,p)=>{const a=Math.atan2(d[2],d[0]);return dots&&A(S(a*2.5))<.14&&d[1]>.1?dots:body},{rows:12,cols:20})
 for(let i=0;i<n;i++){
 const y=1-(i+.5)/n*1.55,r=sqrt(max(0,1-y*y)),a=i*2.39996,d=[C(a)*r,y,S(a)*r],L=length*span(.72,1.1),o=[d[0]*radius*.95,radius*.82+d[1]*radius*.78,d[2]*radius*.95]
 const e=d.map((v,k)=>o[k]+v*L);e[1]=max(.01,e[1]);const across=[-d[2],.2,d[0]]
 s.tube([[...o,length*.013+.003],[...e,.0012]],u=>blend(spine,tip,u),{sides:3,rings:2,move:swing(o,across,.16,{speed:1.1+rnd()*.8,phase:rnd()*6,power:1})})
 }
}
// Shared body plan of shrimps, lobster and mantis shrimp.
function crustacean(s,o){
 const {body,legs,claw,feelers,fan,eye=.02,stalk=.03}=o
 s.tube(body.path,body.color,{rings:many(body.rings||40),sides:many(12),shape:body.shape})
 const [hx,hy]=o.head
 both(k=>{
 s.tube([[hx+.02,hy,k*.015,eye*.5],[hx-stalk*.5,hy+stalk*.6,k*(.02+stalk),eye*.5]],legs.color,{sides:5,rings:2});s.eye([hx-stalk*.5,hy+stalk*.6,k*(.02+stalk)],eye,o.iris)
 for(let i=0;i<legs.n;i++){
 const x=legs.from+(legs.to-legs.from)*i/max(1,legs.n-1),y=legs.y,out=legs.out*(1-.1*i),lean=(i-(legs.n-1)/2)*legs.spread,root=[x,y,k*legs.root]
 const beat=i*PI*.62+(k>0?PI:0),mv=(p,u)=>({axis:[.055*u*legs.stride,.02*max(0,1-A(u-.6)*2),0],wave:[beat,0,1]})
 s.tube([[...root,legs.r],[x+lean*.5,y+legs.knee,k*(legs.root+out*.55),legs.r*.8],[x+lean*.9,y*.35+legs.knee*.3,k*(legs.root+out*.86),legs.r*.55],[x+lean,.004,k*(legs.root+out),legs.r*.2]],u=>legs.band&&S(u*22)>.2?legs.band:legs.color,{sides:5,rings:8,move:mv})
 }
 for(const [i,f] of feelers.entries()){
 const root=[hx,hy+.01,k*.018],mid=[hx+f.to[0]*.45,hy+f.to[1]*(f.arch??.8),k*f.to[2]*.4],end=[hx+f.to[0],hy+f.to[1],k*f.to[2]]
 s.tube([[...root,f.r],[...mid,f.r*.7],[...end,f.r*.2]],f.band?u=>S(u*60)>0?f.color:f.band:f.color,{sides:4,rings:many(f.band?30:12),move:swing(root,[.25,1,.6*k],f.sway??.22,{speed:1.3+i*.37,phase:i*2+k,lag:1.6,power:1.4})})
 }
 if(claw){
 const pts=claw.path.map(([x,y,z,r])=>[x,y,z*k,r]),e=pts.at(-1),h=claw.hand,mv=swing(pts[0].slice(0,3),[0,1,.3],claw.sway??.12,{speed:.8,phase:k,power:1.3})
 s.tube(pts,claw.arm,{sides:6,rings:9,move:mv})
 s.tube([[e[0]+.01,e[1],e[2],e[3]*.8],[e[0]-h*.35,e[1],e[2],h*claw.fat,1],[e[0]-h*.7,e[1]+.006,e[2]+k*h*.05,h*claw.fat*.62],[e[0]-h*1.25,e[1]+.004,e[2]-k*h*.02,h*.03]],claw.color,{sides:7,rings:10,move:mv})
 s.tube([[e[0]-h*.45,e[1]-h*.06,e[2]-k*h*.1,h*claw.fat*.5],[e[0]-h*.85,e[1]-h*.1,e[2]-k*h*.17,h*claw.fat*.36],[e[0]-h*1.2,e[1]-h*.02,e[2]-k*h*.07,h*.025]],claw.color,{sides:5,rings:5,move:mv})
 }})
 if(fan)for(let i=-2;i<=2;i++){const [x,y]=fan.at,a=i*.42;s.tube([[x,y,i*.008,.012,.4],[x+C(a)*fan.l*.55,y-.01,S(a)*fan.l*.6,fan.l*.2,.12],[x+C(a)*fan.l,y-.02,S(a)*fan.l*1.05,fan.l*.12,.1]],u=>u>.75?fan.edge:fan.color,{sides:6,rings:6})}
}
const bands=(list,k=1)=>u=>{const n=list.length,x=min(n-1,u*k*n%n|0);return list[x]}
const shrimpPath=[[-.2,.17,0,.012],[-.13,.165,0,.034],[-.02,.165,0,.052],[.08,.18,0,.05],[.17,.185,0,.043],[.25,.15,0,.034],[.3,.09,0,.024],[.33,.06,0,.014]]
function bandedShrimp(s){
 const red=rgb(0xc3201c),white=rgb(0xf6efe6),hand=u=>S(u*13)>-.1?red:white
 crustacean(s,{head:[-.17,.185],iris:null,eye:.013,stalk:.02,body:{path:shrimpPath,color:bands([white,red,white,red,white,red,white]),shape:(u)=>1+.05*S(u*60)},
 legs:{n:4,from:-.1,to:.06,y:.13,root:.03,out:.24,knee:.09,spread:.09,r:.007,color:white,band:null,stride:1},
 claw:{path:[[-.12,.14,.03,.012],[-.16,.2,.14,.011],[-.3,.17,.2,.014]],arm:hand,color:hand,hand:.16,fat:.13},
 feelers:[{to:[-.42,.3,.24],r:.0032,color:white,sway:.3},{to:[-.2,.42,.42],r:.0032,color:white,sway:.3},{to:[.22,.4,.5],r:.0032,color:white,sway:.3}],fan:{at:[.32,.055],l:.09,color:red,edge:white}})
}
function cleanerShrimp(s){
 const red=rgb(0xc01e16),white=rgb(0xfbf6ec),gold=rgb(0xe9a24e)
 crustacean(s,{head:[-.17,.185],iris:null,eye:.013,stalk:.02,body:{path:shrimpPath,color:(u,v)=>{const top=C(v*TAU);return A(S(v*PI))<.13||A(1-A(S(v*PI)))<-1?white:top>.15?red:top>-.35?gold:white},shape:u=>1+.05*S(u*60)},
 legs:{n:5,from:-.11,to:.08,y:.13,root:.03,out:.21,knee:.07,spread:.075,r:.006,color:gold,stride:1},
 feelers:[{to:[-.5,.2,.2],r:.0035,color:white,sway:.32},{to:[-.34,.4,.36],r:.0035,color:white,sway:.32},{to:[-.1,.3,.6],r:.0035,color:white,sway:.32}],fan:{at:[.32,.055],l:.1,color:red,edge:white}})
}
function mantis(s){
 const green=rgb(0x2f8a4e),blue=rgb(0x1f6fc4),red=rgb(0xd8391e),olive=rgb(0x6f8a2a),orange=rgb(0xf0802a)
 crustacean(s,{head:[-.36,.15],iris:rgb(0x9fc6e8),eye:.024,stalk:.04,body:{rings:64,path:[[-.38,.12,0,.02],[-.31,.12,0,.05],[-.2,.12,0,.057,.85],[-.06,.115,0,.052,.8],[.1,.11,0,.066,.72],[.26,.1,0,.07,.66],[.38,.085,0,.066,.55],[.45,.07,0,.04,.4]],
 color:(u,v)=>{const seg=S(u*PI*26);return blend(blend(u<.3?olive:green,seg>.86?red:green,.9*(seg>.86)),blue,C(v*TAU)<-.1?.8:0)},shape:u=>1+(u>.3?.06*A(S(u*PI*13)):0)},
 legs:{n:4,from:-.1,to:.1,y:.09,root:.04,out:.13,knee:.03,spread:.06,r:.01,color:red,stride:.8},
 claw:{path:[[-.29,.1,.04,.018],[-.2,.055,.085,.024],[-.33,.06,.085,.02]],arm:olive,color:red,hand:.1,fat:.24,sway:.05},
 feelers:[{to:[-.24,.12,.12],r:.006,color:red,band:orange},{to:[-.2,.02,.2],r:.006,color:red,band:orange}],fan:{at:[.44,.065],l:.14,color:blue,edge:red}})
 both(k=>{s.tube([[-.35,.12,k*.04,.012,.3],[-.41,.115,k*.09,.036,.18],[-.47,.11,k*.13,.012,.2]],u=>u>.7?red:orange,{sides:7,rings:7});for(let i=0;i<5;i++)s.tube([[.12+i*.06,.075,k*.05,.02,.4],[.14+i*.06,.02,k*.06,.012,.3]],orange,{sides:5,rings:3,move:(p,u)=>({axis:[.025*u,0,0],wave:[-i*.9,2.6,0]})})})
}
function lobster(s){
 const teal=rgb(0x2c6f6a),dark=rgb(0x14302f),cream=rgb(0xe8d9a6),rose=rgb(0xc46a72)
 crustacean(s,{head:[-.27,.17],iris:null,eye:.017,stalk:.022,body:{rings:58,path:[[-.3,.13,0,.03],[-.24,.13,0,.06],[-.13,.13,0,.082],[.0,.13,0,.078],[.06,.125,0,.066,.9],[.2,.115,0,.058,.85],[.33,.09,0,.046,.75],[.4,.065,0,.03,.6]],
 color:(u,v)=>{const h=pow2(S(u*43)*S(v*TAU*4));return u>.55?(S(u*PI*28)>.55?cream:blend(teal,dark,h)):blend(blend(teal,dark,h),rose,C(v*TAU)<-.45?.7:0)},shape:(u,v)=>1+(u<.52?.07*pow2(S(u*70)*S(v*TAU*5)):.05*A(S(u*PI*14)))},
 legs:{n:5,from:-.17,to:.02,y:.1,root:.055,out:.26,knee:.09,spread:.1,r:.012,color:dark,band:cream,stride:1},
 feelers:[{to:[-.36,.5,.34],r:.0125,color:cream,band:dark,sway:.2,arch:.6},{to:[-.2,.14,.07],r:.004,color:cream},{to:[-.16,.2,.03],r:.004,color:cream}],fan:{at:[.39,.06],l:.16,color:teal,edge:rose}})
 both(k=>{for(let i=0;i<3;i++)s.tube([[-.25+i*.05,.19,k*.035,.012],[-.3+i*.05,.235,k*.05,.002]],cream,{sides:4,rings:2})})
}
function crab(s){
 const shell=rgb(0xc9836a),spot=rgb(0x7a1410),pale=rgb(0xf0d9c0),marks=[[-.05,0],[.02,.13],[.02,-.13],[-.09,.1],[-.09,-.1],[.1,.05],[.1,-.05]]
 s.blob([0,.17,0],[.19,.095,.25],(d,p)=>d[1]<-.25?pale:marks.some(([x,z])=>Math.hypot(p[0]-x,p[2]-z)<.034)?spot:blend(shell,pale,max(0,-d[0]-.6)),{rows:22,cols:30,warp:d=>1-.12*max(0,d[0])+.03*S(d[2]*9)})
 both(k=>{
 s.tube([[-.165,.2,k*.05,.011],[-.185,.245,k*.06,.01]],shell,{sides:5,rings:2});s.eye([-.187,.25,k*.061],.017)
 for(let i=0;i<4;i++){const x=-.07+i*.065,l=(i-1.2)*.1,root=[x,.15,k*.19],b=i*PI*.5+(k>0?PI:0)
 s.tube([[...root,.03],[x+l*.6,.25,k*.36,.026],[x+l,.13,k*.46,.018],[x+l*1.2,.005,k*.5,.004]],u=>u>.8?spot:blend(shell,pale,.3*S(u*12)),{sides:6,rings:10,up:[1,0,0],move:(p,u)=>({axis:[0,.045*u*(1-u*.4),k*.06*u],wave:[b,0,1]})})}
 const mv=swing([-.13,.15,k*.15],[0,1,0],.22,{speed:.7,phase:k,power:1})
 s.tube([[-.12,.15,k*.16,.035],[-.2,.17,k*.26,.036],[-.27,.14,k*.22,.034]],shell,{sides:7,rings:6,move:mv})
 s.blob([-.315,.135,k*.165],[.05,.052,.075],shell,{move:mv});s.tube([[-.33,.15,k*.12,.026],[-.36,.15,k*.07,.02],[-.355,.145,k*.03,.004]],u=>u>.55?ink:shell,{sides:6,rings:5,move:mv});s.tube([[-.32,.115,k*.12,.02],[-.34,.11,k*.07,.015],[-.345,.13,k*.035,.004]],u=>u>.55?ink:shell,{sides:6,rings:5,move:mv})})
}
function hermit(s){
 const shell=rgb(0xd7b98c),stripe=rgb(0x8c5a38),red=rgb(0xc7391e),blue=rgb(0x3b6fb0),pts=[]
 for(let i=0;i<=30;i++){const u=i/30,a=u*TAU*3.1-.6,r=.2*Math.pow(1-u,1.25);pts.push([.02+u*.36+C(a)*r*.25,.2+C(a)*r*.62+u*.1,S(a)*r*.62,.165*Math.pow(1-u,1.1)+.006])}
 s.tube(pts,(u,v)=>S(v*TAU*3+u*9)>.35?stripe:shell,{rings:many(66),sides:many(12),shape:(u,v)=>1+.05*S(v*TAU*3)})
 s.tube([[-.02,.15,0,.07],[-.12,.14,0,.055],[-.17,.15,0,.03]],red,{sides:8,rings:6})
 both(k=>{
 s.tube([[-.15,.17,k*.02,.01],[-.22,.25,k*.035,.008]],red,{sides:5,rings:3});s.eye([-.222,.256,k*.036],.014)
 s.tube([[-.16,.16,k*.015,.005],[-.3,.3,k*.12,.004],[-.42,.27,k*.2,.001]],red,{sides:4,rings:8,move:swing([-.16,.16,0],[0,1,k*.5],.4,{speed:2,phase:k})})
 for(let i=0;i<2;i++){const x=-.08-i*.04;s.tube([[x,.12,k*.04,.024],[x-.06-i*.05,.17,k*.15,.021],[x-.1-i*.08,.07,k*.2,.015],[x-.13-i*.1,.004,k*.2,.004]],u=>S(u*11)>.3?blue:red,{sides:6,rings:9,move:(p,u)=>({axis:[.06*u,.02*u,0],wave:[i*PI*.8+(k>0?PI:0),0,1]})})}
 const big=k>0?1.25:.9;s.tube([[-.13,.11,k*.04,.03],[-.2,.1,k*.09,.03*big],[-.27,.075,k*.07,.045*big],[-.35,.06,k*.05,.012]],u=>u>.8?rgb(0xf3e6d2):red,{sides:7,rings:9,move:swing([-.13,.11,0],[0,1,0],.3,{speed:.8,phase:k})})})
}
function clam(s){
 const shell=rgb(0xcfc4a4),old=rgb(0x7d7a5c),lip=(x)=>.055*C(x*PI*4.5),edge=x=>sqrt(max(0,1-x*x))
 both(k=>s.grid(many(34),many(12),(u,t)=>{const x=u*2-1,h=.06+.94*edge(x);const y=t*.36*(.35+.65*h),z=k*(S(t*PI*.62)*.17*h+(t*lip(x)*.5)+.012);return [[x*.5*(.62+.38*S(min(1,t*1.4)*PI/2)),y,z],blend(old,shell,A(S(t*19+x*x*5))*.7+.3*C(x*PI*4.5))]}))
 const colours=[rgb(0x0c5fc4),rgb(0x14b8b0),rgb(0x3a2a86),rgb(0x061a36)]
 s.grid(many(48),many(14),(u,q)=>{
 const x=u*2-1,w=q*2-1,h=.06+.94*edge(x),side=Math.sign(w)||1,wide=S(PI*.62)*.17*h+.05*h,wavy=lip(x)*.55*A(w)
 const y=.36*(.35+.65*h)+.012-.075*(1-w*w)*h-.05*max(0,A(w)-.82)*4,z=side*(A(w)*wide*1.12+wavy)
 const f=S(x*41+C(w*9)*2)*S(w*23+S(x*17)*2),slit=A(w)<.09&&A(x)<.72
 return [[x*.5,y,z],slit?colours[3]:blend(blend(colours[0],colours[1],f*.9+.3),colours[2],A(w)<.4?.55-A(w):0),{axis:[0,.012*h,side*.012*A(w)],wave:[x*5,.8,0]}]
 })
}
function cucumber(s){
 const dark=rgb(0x2a2320),warm=rgb(0x7c4a35)
 s.tube([[-.46,.07,0,.045],[-.38,.08,0,.078],[-.15,.085,.02,.09],[.12,.085,-.02,.092],[.36,.08,0,.074],[.46,.065,0,.03]],(u,v)=>blend(dark,warm,pow2(S(u*61)*S(v*TAU*4))+(C(v*TAU)<-.5?.6:0)),{rings:many(60),sides:many(18),shape:(u,v)=>1+.09*pow2(S(u*61)*S(v*TAU*4)),move:(p,u)=>({axis:[.012,.008,0],wave:[-u*9,1,0]})})
 for(let i=0;i<14;i++){const a=i/14*TAU;s.tube([[-.45,.06+.02*C(a),.02*S(a),.007],[-.5,.05+.045*C(a),.055*S(a),.006],[-.53,max(.012,.03+.06*C(a)),.08*S(a),.012],[-.535,max(.01,.025+.06*C(a)),.09*S(a),.002]],warm,{sides:5,rings:6,move:swing([-.45,.06,0],[1,.5,0],.9,{speed:1.6,phase:i*1.9,power:1.2})})}
}
function nudibranch(s){
 const blue=rgb(0x1646c8),gold=rgb(0xffc21a),orange=rgb(0xff5a14),black=rgb(0x070b22)
 s.tube([[-.46,.05,0,.03,.6],[-.36,.09,0,.095,.75],[-.1,.12,0,.12,.85],[.16,.115,0,.11,.85],[.36,.07,0,.07,.7],[.5,.025,0,.012,.6]],(u,v,p)=>{const w=C(v*TAU);return w>.985||A(w-.02)<.1?gold:S(u*24+(p[2]>0?0:2))*S(v*TAU*3)>.62?black:blue},{rings:many(64),sides:many(44),move:(p,u)=>({axis:[0,.012,.012],wave:[-u*8,1.2,0]})})
 both(k=>s.tube([[-.33,.14,k*.045,.014],[-.36,.23,k*.06,.021],[-.37,.32,k*.065,.005]],orange,{sides:7,rings:12,shape:u=>1+.25*S(u*50),move:swing([-.33,.14,0],[.4,0,1],.5,{speed:1.2,phase:k})}))
 for(let i=0;i<9;i++){const a=i/9*TAU;s.tube([[.2,.19,0,.011],[.2+C(a)*.06,.27,S(a)*.06,.018,.5],[.2+C(a)*.12,.33,S(a)*.12,.003]],u=>u>.6?orange:blend(orange,gold,.3),{sides:5,rings:7,move:swing([.2,.19,0],[C(a),.3,S(a)],.8,{speed:1.5,phase:i})})}
}
function octopus(s){
 const brown=rgb(0x9b5a3c),pale=rgb(0xd9b48e),dark=rgb(0x4c241a),mottle=(p,k=0)=>blend(blend(brown,dark,pow2(S(p[0]*37+p[2]*19)*S(p[2]*41-p[1]*23))),pale,k)
 s.blob([.17,.24,0],[.21,.135,.13],(d,p)=>mottle(p,d[1]<-.4?.7:0),{rows:20,cols:22,warp:d=>1+.05*S(d[0]*7+d[2]*9)*S(d[1]*8),move:p=>({axis:[.01,(p[1]-.15)*.07,p[2]*.09],wave:[0,1.5,0]})})
 s.blob([-.02,.17,0],[.11,.1,.095],(d,p)=>mottle(p),{rows:12,cols:14})
 both(k=>{s.blob([-.045,.25,k*.055],[.042,.04,.034],(d,p)=>mottle(p,.25));s.eye([-.055,.258,k*.074],.021,rgb(0xe0b04a))})
 for(let i=0;i<8;i++){
 const a=PI+(i-3.5)*.72,f=span(0,6),L=span(.5,.68),pts=[]
 for(let k=0;k<=9;k++){const u=k/9,q=a+.55*S(u*4.2+f)*u,r=.05+L*u*(1-.12*u);pts.push([C(q)*r-.02,.1*pow2(1-u)+.022+.02*S(u*7+f)*u*(1-u)*4,S(q)*r,.046*Math.pow(1-u,.85)+.0035])}
 s.tube(pts,(u,v,p)=>C(v*TAU)<-.35?pale:mottle(p,.12),{rings:many(30),sides:many(8),move:(p,u)=>({axis:[-S(a)*.07*u*u,.05*u*(1-u*.5),C(a)*.07*u*u],wave:[i*1.9-u*5,.75,1]})})
 }
}
function squid(s){
 const clear=rgb(0xd9c3b4),spot=rgb(0x7b3a34),fleck=(u,v)=>blend(clear,spot,(C(v*TAU)>-.2?.75:.15)*pow2(S(u*57)*S(v*TAU*5+u*20)))
 s.tube([[-.1,0,0,.08],[-.06,0,0,.1],[.1,0,0,.105],[.28,0,0,.08],[.42,0,0,.036],[.48,0,0,.006]],fleck,{rings:many(34),sides:many(14)})
 both(k=>s.grid(many(22),5,(u,v)=>{const e=S(PI*Math.pow(u,.8));return [[-.06+u*.52,.01,k*((.1-.06*u)*(1-.6*pow2(u))+v*.13*e)],blend(clear,spot,.18*(1-v)),{axis:[0,.05*v*e,0],wave:[u*8,0,1]}]}))
 s.blob([-.16,-.005,0],[.075,.055,.062],(d,p)=>blend(clear,spot,.4*pow2(S(p[0]*90)*S(p[2]*80))))
 both(k=>s.eye([-.165,0,k*.058],.025,rgb(0xcfe0d2)))
 for(let i=0;i<10;i++){const a=i/10*TAU,L=i%5===2?.38:.22,o=[-.21,C(a)*.022,S(a)*.03];s.tube([[...o,.014],[-.21-L*.5,C(a)*.034-.008,S(a)*.045,.0105],[-.21-L*.92,C(a)*.02-.025,S(a)*.03,L>.3?.013:.006],[-.21-L,C(a)*.018-.03,S(a)*.028,.002]],u=>fleck(u,0),{sides:5,rings:9,move:swing(o,[0,C(a),S(a)],.35,{speed:1.4,phase:i,lag:1.5})})}
}
function jelly(s){
 const milk=rgb(0xcfe6f2),rim=rgb(0xf2f8ff),pink=rgb(0xe7a6cf),beat=(r,h)=>({axis:[0,0,0],r,h})
 const pulse=(p,g)=>{const r=Math.hypot(p[0],p[2])||1e-4;return {axis:[p[0]/r*g*.075,-g*.045,p[2]/r*g*.075],wave:[-g*.9,0,1]}}
 for(const [k,y] of [[1,0],[.93,-.035]])s.grid(many(12),many(40),(u,v)=>{const a=u*PI*.53,b=v*TAU,r=S(a)*.5*k*(1+.018*C(b*8)*u*u),p=[C(b)*r,C(a)*.27+y+.0,S(b)*r];return [p,blend(milk,rim,pow2(u)*u+.25*(A(S(b*8))<.12)*u),pulse(p,u*u)]},true)
 // Four horseshoe-shaped gonads make the clover on top.
 for(let i=0;i<4;i++){const a=i/4*TAU+.4,pts=[];for(let k=0;k<=8;k++){const q=(k/8-.5)*4.4,c=[C(a)*.15,S(a)*.15];pts.push([c[0]+C(a+q)*.075,.175,c[1]+S(a+q)*.075,.015])}s.tube(pts,pink,{rings:many(18),sides:6})
 s.grid(12,3,(u,v)=>{const r=.05+u*.12,y=.1-u*.5;return [[C(a+.785)*r+S(u*17+v)*.02+(v-.5)*.09*S(a),y,S(a+.785)*r+C(u*15)*.02-(v-.5)*.09*C(a)],blend(milk,pink,.25),{axis:[.09*u*u,0,.09*u*u],wave:[-u*3+i,.8,0]}]})}
 const n=many(64);for(let i=0;i<n;i++){const a=i/n*TAU,L=span(.1,.24),x=C(a)*.485,z=S(a)*.485,m=pulse([x,0,z],1);s.tube([[x,-.03,z,.0032],[x*.97,-.03-L*.5,z*.97,.0024],[x*.92,-.03-L,z*.92,.001]],rim,{sides:3,rings:3,move:(p,u)=>({axis:m.axis.map((v,k)=>k===1?v:v*(1-u*.4)),wave:[-.9-u*1.3,0,1]})})}
}
function turtle(s){
 const olive=rgb(0x5c5a2e),amber=rgb(0xb98a3e),seam=rgb(0x2a2614),cream=rgb(0xe9dcb0),skin=rgb(0x3e4030)
 // Scutes: the nearest of these centres owns a point; borders are the seams.
 const plates=[];for(let i=0;i<5;i++)plates.push([-.26+i*.135,0]);for(let i=0;i<4;i++)both(k=>plates.push([-.2+i*.14,k*.17]));for(let i=0;i<22;i++){const a=i/22*TAU;plates.push([C(a)*.43,S(a)*.335])}
 s.blob([.02,.02,0],[.42,.125,.325],(d,p)=>{
 if(d[1]<-.12)return blend(cream,amber,.15+.15*S(p[0]*30))
 const q=plates.map(([x,z])=>Math.hypot(p[0]-.02-x,p[2]-z)).sort((a,b)=>a-b),e=q[1]-q[0],ray=A(S(Math.atan2(p[2]*7,p[0]*7)*9+q[0]*60))
 return e<.014?seam:blend(olive,amber,.25+.5*ray*min(1,q[0]*12))
 },{rows:44,cols:56,warp:d=>(d[1]<0?.8:1)*(1-.1*max(0,d[0])*A(d[2]))})
 const scale=(u,v,p)=>{const h=S(p[0]*78)*S(p[2]*78);return h<-.12||A(h)<.1?cream:skin}
 s.tube([[-.33,.0,0,.08],[-.43,.015,0,.066],[-.49,.025,0,.066],[-.55,.018,0,.06,.95],[-.6,.0,0,.034],[-.615,-.008,0,.01]],(u,v,p)=>C(v*TAU)<-.35?cream:scale(u,v,p),{rings:many(26),sides:many(16)})
 both(k=>{s.eye([-.545,.035,k*.047],.016)
 const root=[-.22,-.02,k*.2],flap=(p,u)=>{const m=swing(root,[.14,1,0],.95,{gait:1,power:1.12,lag:.9})(p,u);return m}
 s.tube([[-.2,-.01,k*.2,.055,.6],[-.27,-.015,k*.35,.075,.28],[-.2,-.02,k*.52,.07,.18],[-.08,-.025,k*.66,.045,.15],[.0,-.03,k*.73,.012,.15]],scale,{rings:many(26),sides:many(12),move:flap})
 s.tube([[.3,-.02,k*.15,.045,.5],[.4,-.03,k*.21,.06,.22],[.5,-.035,k*.25,.045,.16],[.55,-.035,k*.26,.01,.2]],scale,{rings:12,sides:9,move:swing([.3,-.02,k*.15],[0,1,0],.45,{gait:1,phase:1.8,power:1})})})
 s.tube([[.4,-.01,0,.03],[.49,-.02,0,.004]],skin,{sides:6,rings:3})
}
function crinoid(s){
 const a=rgb(0xe7b21c),b=rgb(0x1c1712),n=many(26)
 for(let i=0;i<n;i++){
 const w=i/n*TAU,up=span(.35,1),L=span(.4,.54),pts=[]
 for(let k=0;k<=6;k++){const u=k/6;pts.push([C(w)*(.03+L*S(u*1.7)*.72*(1.15-up*.35)),.06+L*up*u-.05*S(u*PI)+(u>.8?-(u-.8)*.12:0),S(w)*(.03+L*S(u*1.7)*.72*(1.15-up*.35)),.0095*(1-u*.7)])}
 const mv=swing([0,.05,0],[C(w)*.6-S(w)*.5,.25,S(w)*.6+C(w)*.5],.34,{speed:.95,phase:w*.7,lag:1.4,power:1.6})
 s.tube(pts,b,{sides:4,rings:9,move:mv})
 const c=new T.CatmullRomCurve3(pts.map(p=>new V(p[0],p[1],p[2]))),P=new V(),D=new V()
 for(let k=1;k<18;k++){const u=k/18;c.getPoint(u,P);c.getTangent(u,D);both(m=>{const l=.055*S(PI*min(1,u*.8+.18)),q=[P.x-S(w)*m*l+D.x*l*.55,P.y+D.y*l*.55,P.z+C(w)*m*l+D.z*l*.55],o=[P.x,P.y,P.z],j=s.vertex([P.x-D.x*.008,P.y-D.y*.008,P.z-D.z*.008],b,mv(o,u)),h=s.vertex([P.x+D.x*.008,P.y+D.y*.008,P.z+D.z*.008],b,mv(o,u)),e=s.vertex(q,a,mv(q,u));s.idx.push(j,h,e)})}
 }
 s.blob([0,.05,0],[.04,.03,.04],b)
}
function plume(s){
 const a=[1,1,1],b=[.45,.45,.45]
 both(k=>{s.tube([[0,0,k*.05,.03],[0,.25,k*.2,.022],[0,.95,k*.24,.006]],b,{sides:5,rings:5})
 const n=many(74);for(let i=0;i<n;i++){const u=i/n,w=u*TAU*4.6*k,r=.34*Math.pow(1-u,.8)+.03,y=.24+u*.72,o=[C(w)*.02,y,k*.22+S(w)*.02],e=[C(w)*r,y+.05,k*.22+S(w)*r],w2=w+.42*k,x=[C(w2)*r*.96,y+.055,k*.22+S(w2)*r*.96],mv=p=>({axis:[.02*p[1],0,.02*p[1]],wave:[u*3,1.2,0]})
 const p=s.vertex(o,b,mv(o)),q=s.vertex(e,a,mv(e)),t=s.vertex(x,a,mv(x));s.idx.push(p,q,t)}})
}
function eel(s){
 const white=rgb(0xf2ead8),black=rgb(0x15120f),pts=[]
 const mv=(p,u)=>{const h=max(0,p[1])/.9;return {axis:[.04*h*h,0,.13*h*h],pull:[0,.01*h*h*h,0],wave:[-h*2.4,1.1,0]}}
 for(let k=0;k<=9;k++){const u=k/9;pts.push([-.12*pow2(max(0,u-.55)/.45)-.03*S(u*6),-.25+1.14*u-.06*pow2(max(0,u-.75)/.25),.02*S(u*7),.026])}
 pts.push([-.19,.835,.012,.027],[-.235,.825,.012,.017],[-.25,.822,.012,.004])
 s.tube(pts,(u,v,p)=>{if(Math.hypot(p[1]-.53,p[0]+.03)<.045&&A(p[2])>.012||Math.hypot(p[1]-.72,p[0]+.06)<.042&&A(p[2])>.008)return black;return pow2(S(p[1]*92)*S(v*TAU*3+p[1]*30))>.55?black:white},{rings:many(76),sides:many(12),up:[1,0,0],move:mv})
 both(k=>{s.blob([-.205,.848,.012+k*.02],[.0115,.0115,.008],ink,{rows:5,cols:7,move:p=>mv(p,1)})})
}
const spine=0x120f18
// builder, gloss, noise strength, view for the guide picture [yaw,pitch]
const plans=[
 [seahorse,.25,.3,[-.35,.08]],[s=>star(s,{color:rgb(0x2a5fd0),spot:rgb(0x6fa0f0),tone:.35,thick:.066,tip:.045,core:.08}),.15,.3,[0,1.05]],
 [s=>star(s,{reach:.47,thick:.135,tip:.03,core:.15,curl:.02,color:rgb(0xe3b98a),spot:rgb(0xc2744a),tone:.6,knobs:rgb(0x2a150f)}),.12,.35,[0,.9]],
 [brittle,.1,.3,[0,1.1]],
 [s=>urchin(s,{n:many(210),length:.44,radius:.115,body:rgb(0x0d0b14),spine:rgb(spine),tip:rgb(0x3a3148),dots:rgb(0x3f7bff)}),.35,.1,[0,.35]],
 [s=>urchin(s,{n:many(330),length:.1,radius:.36,body:rgb(0x4a2a3a),spine:rgb(0xf0e6d8),tip:rgb(0xffffff),dots:rgb(0xd98a4a)}),.15,.2,[0,.5]],
 [bandedShrimp,.35,.12,[-.45,.3]],[cleanerShrimp,.35,.12,[-.45,.3]],[mantis,.5,.2,[-.5,.45]],[lobster,.35,.25,[-.5,.5]],[crab,.4,.2,[-.35,.6]],[hermit,.25,.25,[-.5,.3]],
 [clam,.2,.25,[-.5,.75]],[cucumber,.12,.35,[-.4,.5]],[nudibranch,.4,.08,[-.5,.6]],[octopus,.25,.35,[-.9,.5]],[squid,.45,.12,[-.4,.35]],[jelly,.2,0,[0,.3]],[turtle,.18,.2,[-1.0,.65]],
 [crinoid,.05,.15,[0,.35]],[plume,.05,.1,[-1.57,.25]],[eel,.25,.08,[-.3,.05]]]
const worms=[0xff5a3c,0xffc531,0x3c7dff,0xf7f3ea,0xd14bd6,0xff8a1f].map(rgb)
// A small picture for the field guide, drawn with a painter's algorithm so that
// it needs neither the renderer nor a round trip through the GPU.
function portrait(g,[yaw,pitch],tint=[1,1,1]){
 const c=document.createElement('canvas'),w=c.width=300,h=c.height=170,x=c.getContext('2d'),p=g.attributes.position.array,t=g.attributes.tint.array,ix=g.index.array
 const n=p.length/3,q=new Float32Array(p.length),cy=C(yaw),sy=S(yaw),cp=C(pitch),sp=S(pitch);let lo=[1e9,1e9],hi=[-1e9,-1e9]
 for(let i=0;i<n;i++){const X=p[i*3]*cy+p[i*3+2]*sy,Z=-p[i*3]*sy+p[i*3+2]*cy,Y=p[i*3+1];q.set([X,Y*cp-Z*sp,Y*sp+Z*cp],i*3);for(const k of [0,1]){lo[k]=min(lo[k],q[i*3+k]);hi[k]=max(hi[k],q[i*3+k])}}
 const k=min((w-14)/(hi[0]-lo[0]),(h-14)/(hi[1]-lo[1])),ox=w/2-(lo[0]+hi[0])/2*k,oy=h/2+(lo[1]+hi[1])/2*k,faces=[]
 for(let i=0;i<ix.length;i+=3)faces.push([q[ix[i]*3+2]+q[ix[i+1]*3+2]+q[ix[i+2]*3+2],i])
 faces.sort((a,b)=>a[0]-b[0]);x.lineWidth=.7
 const gamma=v=>255*Math.pow(min(1,max(0,v)),1/2.2)|0
 for(const [,i] of faces){
 const [a,b,d]=[ix[i]*3,ix[i+1]*3,ix[i+2]*3],ux=q[b]-q[a],uy=q[b+1]-q[a+1],uz=q[b+2]-q[a+2],vx=q[d]-q[a],vy=q[d+1]-q[a+1],vz=q[d+2]-q[a+2]
 let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1,s=nz<0?-1:1,light=.45+.75*max(0,s*(nx*-.35+ny*.7+nz*.62)/l)
 x.fillStyle=x.strokeStyle=`rgb(${[0,1,2].map(m=>gamma((t[a+m]+t[b+m]+t[d+m])/3*tint[m]*light)).join()})`
 x.beginPath();x.moveTo(ox+q[a]*k,oy-q[a+1]*k);x.lineTo(ox+q[b]*k,oy-q[b+1]*k);x.lineTo(ox+q[d]*k,oy-q[d+1]*k);x.closePath();x.fill();x.stroke()
 }
 return c.toDataURL()
}
const STRIDE=16,at=k=>attribute(k,'vec4')
const turned=(q,v)=>v.add(q.xyz.cross(q.xyz.cross(v).add(v.mul(q.w))).mul(2))
export class Critter{
 constructor(scene,kind,list){
 const [make,shine,rough,view]=plans[kind],shape=new Shape();seed=99+kind*7919;make(shape)
 const geo=shape.build(),box=geo.boundingBox
 this.kind=kind;this.fish=list;this.half=box.getSize(new V()).multiplyScalar(.5);this.centre=box.getCenter(new V());this.reach=this.half.length()+this.centre.length()
 this.thumb=portrait(geo,view,kind===20?worms[0]:kind===4?[5,4.6,5]:undefined);this.triangles=geo.index.count/3
 this.array=new Float32Array(max(1,list.length)*STRIDE);this.buffer=new T.InstancedInterleavedBuffer(this.array,STRIDE);this.buffer.setUsage(T.DynamicDrawUsage)
 const g=new T.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k])
 ;['iPos','iQuat','iLife','iTint'].forEach((k,i)=>g.setAttribute(k,new T.InterleavedBufferAttribute(this.buffer,4,i*4)));g.instanceCount=0;this.geo=g
 const iPos=at('iPos'),q=at('iQuat'),life=at('iLife'),hue=at('iTint'),wave=attribute('wave','vec3'),axis=attribute('axis','vec3'),pull=attribute('pull','vec3')
 // Steps die away at rest; what follows the clock never stops.
 const beat=sin(clock.mul(wave.y).add(life.y.mul(wave.z)).add(wave.x).add(life.x)).mul(mix(float(1),life.z,wave.z.min(1)))
 const position=turned(q,positionGeometry.add(axis.mul(beat)).sub(pull.mul(beat).mul(beat)).mul(iPos.w)).add(iPos.xyz)
 const glass=kind===17,m=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:glass,depthWrite:!glass});m.positionNode=position
 const raw=varying(turned(q,normalGeometry)).normalize(),view2=cameraPosition.sub(positionWorld).normalize(),facing=raw.dot(view2)
 const n=raw.mul(facing.sign()),sun=vec3(...sunDir.toArray()),pg=varying(positionGeometry)
 const grain=noise(vec2(pg.x.add(pg.y.mul(.6)),pg.z.add(pg.y.mul(.8))).mul(uniform(1.9))).b.sub(.5).mul(2*rough).add(1)
 const base=attribute('tint','vec3').mul(hue.xyz).mul(grain).mul(life.w)
 const lit=base.mul(sunlight(positionWorld,n,{taps:min(2,Q.taps),bias:.12})).add(vec3(.6,.86,.95).mul(pow(n.dot(view2.add(sun).normalize()).max(0),40).mul(shine)))
 // Thin tissue lets light through, most at a grazing angle.
 const edge=pow(abs(facing).oneMinus(),2)
 m.colorNode=submerge(glass?lit.mul(.75).add(vec3(.25,.42,.5).mul(edge)):lit.add(base.mul(edge).mul(.18)))
 if(glass)m.opacityNode=edge.mul(.5).add(.17).add(base.x.sub(base.y).max(0).mul(1.5)).min(.85)
 const add=(m,to,order)=>{const o=new T.Mesh(g,m);o.frustumCulled=false;o.renderOrder=order;to.add(o);return o}
 this.body=add(m,scene,glass?1:-19.5);this.shadow=glass?null:add(shadowMaterial(position),shadowScene,0)
 }
 fill(list,camera,planes,hidden){
 let n=0;const a=this.array
 for(const f of list){
 f.range=f.p.distanceTo(camera.position)
 if(f.size/f.range<.012||hidden(f)||planes.some(k=>k.distanceToPoint(f.p)<-f.size*this.reach-.8))continue
 const o=n++*STRIDE,q=f.q,c=this.kind===20?worms[f.hue*6|0]:null
 a[o]=f.p.x;a[o+1]=f.p.y;a[o+2]=f.p.z;a[o+3]=f.size*(this.kind===20?1-.88*f.hide:1)
 a[o+4]=q.x;a[o+5]=q.y;a[o+6]=q.z;a[o+7]=q.w
 // Swimmers and walkers keep their stroke in f.gait, so no extra phase there.
 a[o+8]=f.kind==='walk'||f.kind==='side'?0:f.phase;a[o+9]=f.gait;a[o+10]=f.go;a[o+11]=f.tone
 a[o+12]=c?c[0]:1+(f.hue-.5)*.16;a[o+13]=c?c[1]:1;a[o+14]=c?c[2]:1-(f.hue-.5)*.16;a[o+15]=0
 }
 this.geo.instanceCount=n;this.body.visible=n>0;if(this.shadow)this.shadow.visible=n>0
 if(n)this.buffer.needsUpdate=true
 }
}
