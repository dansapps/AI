// Fish and tackle. Every number comes from data/fishing.json; this file only gives them the shape the game uses.
// tier is the rarity, bait the lure group it prefers and rod the lightest rod that can hold it. Lengths are typical adult cm, not limits.
const species=FISHING.species.map((s,id)=>({...s,id,type:s.shape}));
// Legendary covers every giant. Ids 54 to 59 are the six named legends, one to a region, with their own conditions and fights.
const rarities=['Common','Uncommon','Rare','Legendary','Mythical','Storm class','World class'],MYTH=72,JAEGER=73,ANGLER=74,named=def=>def.id>53&&def.id<60;
const {rods,reels,lines,lures}=FISHING,gear={rod:rods,reel:reels,line:lines,lure:lures};
const holds=(def,rod=game.rod)=>rods[rod].rank>=rods[def.rod].rank,rodName=i=>rods[i].name.replace(' • ',' ');
const weigh=kg=>(kg<100?kg.toFixed(2):kg<1000?kg.toFixed(1):round(kg).toLocaleString('en-US'))+' kg',measure=cm=>cm<1000?cm+' cm':(cm/100).toFixed(1)+' m';
const upgrades=[['Engine tune',510,'18% more top speed'],['Prop & rudder',330,'More grip and faster steering'],['Wide-beam sonar',480,'Doubles scan radius'],['Underwater LEDs',280,'Lights beneath the stern']];
function recommendation(){return region===1?2:region>=4?(free()||game.owned.lure.includes(3)?3:1):region===2?0:1}
// How the whole outfit measures up against the biggest creatures.
// Tackle beyond the Titan class helps against the two there are, but does not make them easy: it is meant for whatever comes after them.
function strength(){const s=1.1*Math.cbrt(rods[game.rod].rank*reels[game.reel].max_drag*lines[game.line].breaking_strength);return s>2.9?2.9+.4*(s-2.9):s}
// Some tackle is only sold to those who have landed so many Mythical fish.
const locked=(cat,i)=>!free()&&!game.owned[cat]?.includes(i)&&(gear[cat]?.[i]?.needs||0)>game.mythCaught;
// Shape of each family: height, where it is deepest, and thickness, as shares of its length.
const profiles={
 bass:[.277,.29,.12],pan:[.405,.295,.115],trout:[.22,.21,.102],salmon:[.242,.26,.111],pike:[.169,.359,.081],cat:[.238,.232,.146],gar:[.157,.422,.083],carp:[.318,.26,.153],sturgeon:[.174,.32,.099],tuna:[.316,.19,.136],dorado:[.25,.12,.102],shark:[.216,.264,.138],bill:[.202,.251,.109],sail:[.202,.245,.109],abyss:[.21,.28,.133],oar:[.06,.25,.03],mola:[.5,.3,.16],myth:[.078,.28,.06],squid:[.09,.3,.055],angler:[.3,.3,.22],whale:[.18,.36,.12]
};
const weightOf=(def,cm)=>max(.05,(cm/100)**3*profiles[def.type][0]*profiles[def.type][2]*465);
