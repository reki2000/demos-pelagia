// Music and underwater sound, all synthesised: there are no audio files.
// Works on any BaseAudioContext, so a whole mix can be rendered offline to test.
const hz=m=>440*2**((m-69)/12),span=(a,b)=>a+(b-a)*Math.random(),pick=a=>a[Math.random()*a.length|0]
// Slow chords in D: bass first, then the pad, then what the bells may play.
const chords=[
 [38,[57,61,64,66],[66,69,73,76,78,81]],[35,[54,57,62,64],[66,69,71,74,78]],
 [43,[59,62,66,69],[67,71,74,78,81]],[40,[55,59,62,66],[67,71,74,76,78]],
 [38,[57,62,64,69],[69,74,76,78,81]],[33,[55,59,62,64],[69,71,74,76,83]]]
const BAR=13
export class Sound{
 constructor(ctx){
 this.ctx=ctx;const t=ctx.currentTime
 const limit=ctx.createDynamicsCompressor();limit.threshold.value=-14;limit.ratio.value=5;limit.attack.value=.01;limit.release.value=.3
 this.master=this.gain(0,ctx.destination);
 const floor=ctx.createBiquadFilter();floor.type='highpass';floor.frequency.value=48;limit.connect(floor);floor.connect(this.master)
 this.music=this.gain(.8,limit);this.water=this.gain(.8,limit)
 // Everything in the sea is heard softly and from all around.
 const n=ctx.sampleRate*3.6|0,hall=ctx.createBuffer(2,n,ctx.sampleRate)
 for(let c=0;c<2;c++){const d=hall.getChannelData(c);let low=0;for(let i=0;i<n;i++){const u=i/n;low+=(Math.random()*2-1-low)*(.5-.42*u);d[i]=low*(1-u)**3.2}}
 const room=()=>{const c=ctx.createConvolver();c.buffer=hall;return c}
 this.hall=room();this.hall.connect(this.gain(.55,this.music));this.cave=room();this.cave.connect(this.gain(.5,this.water))
 this.pad=ctx.createBiquadFilter();this.pad.type='lowpass';this.pad.frequency.value=780;this.pad.Q.value=.4;this.pad.connect(this.music);this.pad.connect(this.gain(.5,this.hall))
 this.wobble(.043,260,this.pad.frequency)
 const echo=ctx.createDelay(2),back=this.gain(.42,echo),dull=ctx.createBiquadFilter();echo.delayTime.value=.81;dull.frequency.value=1700
 echo.connect(dull);dull.connect(back);dull.connect(this.hall);dull.connect(this.gain(.35,this.music));this.echo=echo
 // The sea itself: a deep rumble, a surge that comes and goes, and the rush
 // past the ears that follows the speed of the camera.
 const noise=ctx.createBuffer(2,ctx.sampleRate*7,ctx.sampleRate);for(let c=0;c<2;c++){const d=noise.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
 this.noise=noise
 const bed=(type,f,q,level,rate)=>{const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=this.gain(level,this.water);s.buffer=noise;s.loop=true;s.playbackRate.value=rate;b.type=type;b.frequency.value=f;b.Q.value=q;s.connect(b);b.connect(g);s.start(t,rate*2);return [b,g]}
 const [deep]=bed('bandpass',190,.5,.5,.6),[swell,swellGain]=bed('bandpass',380,.6,.15,.8)
 this.wobble(.07,45,deep.frequency);this.wobble(.095,.09,swellGain.gain);this.wobble(.061,110,swell.frequency)
 ;[this.rushTone,this.rush]=bed('bandpass',420,.7,0,1)
 ;[,this.lap]=bed('bandpass',1150,.5,0,1.1);this.wobble(.21,400,this.rushTone.frequency)
 this.bar=0;this.nextBar=t+.1;this.nextBell=t+5;this.nextBubble=t+1.5;this.nextSnap=t+.5;this.lastRush=0;this.notes=chords[0][2]
 }
 gain(v,to){const g=this.ctx.createGain();g.gain.value=v;g.connect(to);return g}
 wobble(rate,depth,param){const o=this.ctx.createOscillator();o.frequency.value=rate;o.connect(this.gain(depth,param));o.start()}
 pan(x,to){const p=this.ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,x));p.connect(to);return p}
 // Schedule everything that starts before the given time.
 fill(until){
 while(this.nextBar<until){this.chord(this.nextBar,chords[this.bar%chords.length]);this.bar++;this.nextBar+=BAR}
 while(this.nextBell<until){
 // Mostly single notes, now and then a short falling or rising figure.
 const t=this.nextBell,run=Math.random()<.3?3:1,i=Math.random()*this.notes.length|0,way=Math.random()<.5?1:-1
 for(let k=0;k<run;k++)this.bell(t+k*span(.4,.46),this.notes[(i+k*way+this.notes.length)%this.notes.length],1-k*.2)
 this.nextBell+=span(1.6,4.8)+run*.5
 }
 while(this.nextBubble<until){this.bubbles(this.nextBubble,Math.random()<.25?span(9,18)|0:span(2,6)|0,span(-.8,.8),span(.35,1));this.nextBubble+=span(2.5,8)}
 // A living reef crackles: snapping shrimp, near and far.
 while(this.nextSnap<until){this.snap(this.nextSnap);this.nextSnap+=Math.random()<.35?span(.03,.12):span(.15,.9)}
 }
 chord(t,[bass,pad,notes]){
 const {ctx}=this;this.notes=notes
 const voice=(m,type,level,detune,x)=>{
 const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=hz(m);o.detune.value=detune
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+4.5);g.gain.setValueAtTime(level,t+BAR-2);g.gain.linearRampToValueAtTime(0,t+BAR+4.5)
 o.connect(g);g.connect(this.pan(x,this.pad));o.start(t);o.stop(t+BAR+4.6)
 }
 voice(bass,'sine',.085,0,0);voice(bass+12,'triangle',.06,3,0)
 pad.forEach((m,i)=>{const x=(i/(pad.length-1)-.5)*1.2;voice(m,'triangle',.066,-6,x);voice(m,'sawtooth',.013,7,-x)})
 }
 bell(t,m,power){
 const {ctx}=this,out=this.pan(span(-.6,.6),this.music),level=.075*power*span(.6,1);out.connect(this.echo);out.connect(this.hall)
 for(const [ratio,amount,length] of [[1,1,3.4],[2.001,.28,1.7],[3.98,.09,.6]]){
 const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz(m)*ratio
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level*amount,t+.018);g.gain.exponentialRampToValueAtTime(1e-4,t+length);o.connect(g);g.connect(out);o.start(t);o.stop(t+length)
 }}
 // Each bubble rings at a pitch set by its size and rises as it shrinks away.
 bubbles(t,n,x=0,power=1){
 const {ctx}=this,out=this.pan(x,this.water);out.connect(this.cave)
 for(let i=0;i<n;i++){
 const o=ctx.createOscillator(),g=ctx.createGain(),f=span(320,1250),l=span(.045,.13)
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*span(1.25,1.9),t+l)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.1*power*span(.35,1)*(500/f)**.5,t+.006);g.gain.exponentialRampToValueAtTime(1e-4,t+l)
 o.connect(g);g.connect(out);o.start(t);o.stop(t+l+.01);t+=span(.03,.17)
 }}
 snap(t){
 const s=this.ctx.createBufferSource(),b=this.ctx.createBiquadFilter(),g=this.ctx.createGain(),near=Math.random()**3
 s.buffer=this.noise;b.type='bandpass';b.frequency.value=span(2300,5200);b.Q.value=1.6
 g.gain.setValueAtTime(.018+.09*near,t);g.gain.exponentialRampToValueAtTime(1e-4,t+.012+.012*near);s.connect(b);b.connect(g);const p=this.pan(span(-1,1),this.water);g.connect(p);p.connect(this.cave);s.start(t,span(0,6),.03)
 }
 // A tail stroke, or anything else that shoves water aside.
 whoosh(x,power,size=.5){
 const {ctx}=this,t=ctx.currentTime;if(t-this.lastRush<.09||power<.02)return
 this.lastRush=t
 const s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain(),l=.28+size*.35,f=560/(.6+size)
 s.buffer=this.noise;b.type='bandpass';b.Q.value=.9;b.frequency.setValueAtTime(f*.6,t);b.frequency.linearRampToValueAtTime(f*1.7,t+l*.25);b.frequency.exponentialRampToValueAtTime(f*.4,t+l)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(Math.min(.5,power*.5),t+.045);g.gain.exponentialRampToValueAtTime(1e-4,t+l)
 s.connect(b);b.connect(g);const p=this.pan(x,this.water);g.connect(p);p.connect(this.cave);s.start(t,span(0,5),l)
 }
 // pace: camera speed. height: closeness to the surface, 0 to 1.
 follow(pace,height){
 const t=this.ctx.currentTime,k=Math.min(1,pace/4)
 this.rush.gain.setTargetAtTime(k*.3,t,.25);this.rushTone.frequency.setTargetAtTime(300+k*520,t,.3);this.lap.gain.setTargetAtTime(.004+height*height*.07,t,.6)
 }
}
