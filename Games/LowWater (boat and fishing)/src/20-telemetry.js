// F4: what the fishing simulation is thinking, live. The same facts the headless runner prints.
let showTele=false,teleClock=0;
const spark=(list,top=1.2)=>list.map(v=>' ▁▂▃▄▅▆▇█'[clamp(round(v/top*8),0,8)]).join('');
function telemetry(dt){
 if(!showTele||(teleClock-=dt)>0)return;teleClock=.1;
 const A=angling,c=fishery,R=A.rig,k=A.sky,w=A.windNow(),f=c.target,n=(v,d=2)=>Number(v).toFixed(d),out=[];
 out.push(`<b>${c.state}</b>${c.stage?' / '+c.stage.beat:''}  ${n(c.since,1)} s      ${R.rod.name}, ${R.reel.name}, ${R.line.name}, ${R.lure.name}`);
 if(k)out.push(`light ${n(k.light)}  clarity ${n(k.clarity)}  wind ${n(hypot(w.x,w.z),1)} m/s  glass ${n(k.pressure,0)} hPa ${k.trend<0?'':'+'}${n(k.trend,1)}  boils ${A.water.boils.length}  gusts ${A.water.gusts.length}  next boil ${n(A.water.next_boil??0,0)} s`);
 if(A.inWater()||c.state==='bite_tease'){
  const s=structureAt(c.pos.x,c.pos.z),v=currentAt(c.pos.x,c.pos.z);
  out.push(`lure ${n(c.line_out,1)} m out  ${n(-c.pos.y,1)} m deep  ${n(c.lure_speed)} m/s  belly ${n(c.belly,1)} m  snag risk ${n(c.snag_risk)}  pressure ${n(A.pressure_penalty(c.pos))}  current ${n(hypot(v.x,v.z))} m/s`);
  out.push(`cadence <i>${c.cadence}</i>  ${Object.entries(c.cadence_weights).map(([a,b])=>a+' '+n(b)).join('  ')}   here: weed ${n(s.weed)} wood ${n(s.wood)} rock ${n(s.rock)} drop ${n(s.drop)}`)
 }
 for(const q of A.tele.scores)out.push(`<i>${q.name.padEnd(18)}</i>${q.state.padEnd(12)}${n(q.d,1).padStart(5)} m  interest ${n(q.interest)}  spook ${n(q.spook)}  attraction <b>${n(q.total)}</b> = notice ${n(q.notice)} lure ${n(q.lure)} cadence ${n(q.cadence)} speed ${n(q.speed)} water ${n(q.water)} cover ${n(q.cover)} memory ${n(q.memory)}`);
 if(c.bite)out.push(`bite ${c.bite.stage}  ${n(c.bite.t)} s  script ${c.bite.script.map(q=>q.stage+' '+n(q.time)).join(', ')}`);
 if(hooked()&&f){
  out.push(`${f.def.name}  ${n(f.kg,1)} kg  pulls ${n(c.pull,1)} kg  move <i>${c.move?.name||'-'}</i> ${c.move?n(c.move.t,1)+'/'+n(c.move.time,1):''}  hookset ${n(c.hookset_quality)}  round ${c.round+1}`);
  out.push(`load ${n(c.load,1)} of ${n(A.line_limit(),1)} kg  drag gives at ${n(A.drag_force(),1)} kg  payout ${n(c.drag_payout,1)} m/s  line ${n(c.line_out,1)} of ${R.reel.max_spool} m  wear ${n(c.line_wear)}`);
  out.push(`stamina ${n(c.fish_stamina)} ${c.gain<0?'':'+'}${n(c.gain*100,1)}%/s  break ${n(c.break_timer)}  slack ${n(c.slack_timer,1)}  buried ${n(c.buried)}  turning ${n(c.turning)}  throw ${n(c.throw_hook_chance)}`)
 }
 out.push(`tension <i>${spark(A.tele.tension.filter((_,i)=>i%4===3))}</i>`,'');
 for(const q of A.tele.log.filter(q=>q.kind!=='score').slice(-13))out.push(`${n(q.t,1).padStart(7)}  ${q.kind==='tension'||q.kind==='lost'||q.kind==='snag'?'<s>'+q.kind+'</s>':q.kind}`.padEnd(q.kind==='tension'||q.kind==='lost'||q.kind==='snag'?25:18)+esc(q.text));
 html('tele',out.join('\n'))
}
