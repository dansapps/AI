// How the engines are played. 12i-works.js makes three loops for each, taken at a slow, a middling and a fast speed. Here they are blended and played a little faster or slower,
// as the revs go up and down.
const engineOf=['four',null,'six','four','eight','six','plane','volt','diesel','ship'];
const motorKits={},motorHalf={};let motorRun=null;
// The loops of one engine, running silently until they are wanted. Two engines are the same one twice, not quite in step.
function mountMotor(kit,twin){
 const bus=audio.createGain(),lp=audio.createBiquadFilter(),pan=audio.createStereoPanner(),src=[];bus.gain.value=0;lp.type='lowpass';lp.frequency.value=900;bus.connect(lp).connect(pan).connect(mixer.engine);
 for(const side of twin?[-1,1]:[0]){let to=bus;if(side){to=audio.createStereoPanner();to.pan.value=side*.35;to.connect(bus)}for(const l of kit.layers){const s=audio.createBufferSource(),g=audio.createGain();s.buffer=l.b;s.loop=true;g.gain.value=0;s.connect(g).connect(to);s.start(0,Math.random()*l.b.duration);src.push({s,g:g.gain,l,off:1+side*.011})}}
 return {bus,gain:bus.gain,lp:lp.frequency,pan:pan.pan,src,kit}
}
function dropMotor(m){const t=audio.currentTime;m.gain.setTargetAtTime(0,t,.12);setTimeout(()=>{for(const q of m.src)q.s.stop();m.bus.disconnect()},900)}
// True once the prepared engine has taken over from the plain hum.
function mixMotor(dt,set,distB){
 const b=boat,kind=engineOf[b.id],near=kind&&!b.trolling?kind:null;
 if(kind)askCrew(kind,{want:'engine',kind});
 const kit=motorKits[near];if(motorRun&&(motorRun.kit!==kit||motorRun.boat!==b.id)){dropMotor(motorRun);motorRun=null}if(!kit)return false;motorRun??=Object.assign(mountMotor(kit,b.id===5),{boat:b.id});
 const m=motorRun,S=kit.S,first=kit.layers[0].rpm,rpm=max(first*.72,(b.rpm-780)*S.scale*1+first),on=b.motor&&b.rpm>120?min(1,(b.rpm-120)/500):b.rpm>300?.4:0,load=min(1,abs(b.throttle)),k=clamp((b.rpm-780)/5300,0,1),wob=1+.004*sin(now*7.1)+.003*sin(now*2.3)+(k<.05?.012*sin(now*4.7)*sin(now*1.9):0);
 for(const q of m.src){
  // Each loop is strongest near its own speed.
  const L=kit.layers,i=L.indexOf(q.l),x=Math.log2(rpm/q.l.rpm),lo=i?Math.log2(q.l.rpm/L[i-1].rpm):9,hi=i<L.length-1?Math.log2(L[i+1].rpm/q.l.rpm):9,w=x<0?i?max(0,1+x/lo):1:i<L.length-1?max(0,1-x/hi):1;
  set(q.g,sqrt(w)*q.l.level*(m.src.length>L.length?.72:1),.05);set(q.s.playbackRate,clamp(rpm/q.l.rpm,.45,2.1)*q.off*wob,.05)
 }
 const quiet=kind==='volt'?.3:kind==='ship'||kind==='diesel'?1.05:1,far=1/(1+distB/7);
 set(m.gain,on*quiet*(.26+.05*k+.06*load)*far*(sheltered()&&player.state==='foot'?.4:1),.09);set(m.lp,(520+900*k+2600*load*(.35+.65*k)+500*load)*(kind==='volt'?2.4:1)*(.35+.65*far),.12);set(m.pan,sin(angle(player.pos,b.pos)-look)*min(.6,distB*.06),.1);
 return true
}
