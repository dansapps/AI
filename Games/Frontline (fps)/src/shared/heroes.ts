import type { Ability, Hero, Weapon, Role } from './types';
const a=(id:string,name:string,description:string,cooldown=0):Ability=>({id,name,description,cooldown});
const none=a('none','—','No secondary fire.');
const w=(name:string,type:Weapon['type'],damage:number,rate:number,ammo:number,range:number,extra:Partial<Weapon>={}):Weapon=>({name,type,damage,rate,ammo,range,reload:1.5,headshot:type==='hitscan'?2:1,...extra});
const hero=(id:string,name:string,role:Role,color:string,health:number,weapon:Weapon,kit:[Ability,Ability,Ability,Ability],extra:Partial<Hero>={}):Hero=>({
  id,name,role,color,health,weapon,armor:0,shields:0,speed:5.5,radius:.45,height:1.9,ultCost:1800,
  alt:kit[0],shift:kit[1],e:kit[2],ultimate:kit[3],title:'',description:'',passive:'',icon:id,...extra,
});
export const HERO_LIST:Hero[]=[
  hero('bulwark','BULWARK','tank','#8099b5',500,w('Rocket hammer','melee',75,.85,-1,5),[
    a('barrier','Barrier field','Hold to project a 1,600 HP shield. Lower it to recharge.'),
    a('charge','Charge','Rocket forward and pin the first enemy you collide with.',10),
    a('firestrike','Fire strike','Launch a piercing wave of fire for 100 damage.',6),
    a('shatter','Seismic slam','Knock down enemies in a wide cone in front of you.'),
  ],{armor:200,radius:.65,height:2.4,title:'THE FRONT LINE',description:'Lead the advance behind a towering shield. Close the gap and break their formation.',passive:'Steadfast: reduced knockback.',ultCost:1600}),
  hero('volt','VOLT','tank','#bdb6ed',500,w('Tesla arc','beam',8,.133,100,8,{headshot:1}),[
    none,a('leap','Jump pack','Leap into the fight. Landing deals damage around you.',6),
    a('dome','Barrier dome','Deploy a 700 HP spherical shield for 9 seconds.',13),
    a('rage','Primal surge','Gain 500 health, faster leaps, and powerful knockback strikes.'),
  ],{armor:100,radius:.65,height:2.3,title:'CONTROL THE HIGH GROUND',description:'Dive into the backline with an electric weapon and a protective dome.',ultCost:2000}),
  hero('grav','GRAV','tank','#ef89bb',400,w('Particle beam','beam',10,.1,100,15,{headshot:1}),[
    a('particle','Particle bomb','Launch an explosive energy grenade.',.8),
    a('bubble','Personal barrier','Absorb up to 200 damage for 2 seconds. Damage fuels your weapon.',10),
    a('allybubble','Projected barrier','Shield the ally under your crosshair and gain weapon energy.',8),
    a('gravity','Gravity well','Launch a gravity sphere that pulls enemies together for 4 seconds.'),
  ],{shields:200,title:'TURN PRESSURE INTO POWER',description:'Protect your allies with energy barriers. Convert incoming damage into devastating firepower.',ultCost:2100}),
  hero('goliath','GOLIATH','tank','#d3ac6b',600,w('Scrap cannon','hitscan',6,.85,5,23,{pellets:20,spread:.13}),[
    a('scrap','Scrap burst','Fire a cluster of scrap that explodes at medium range.',.85),
    a('hook','Chain hook','Hook an enemy and pull them into close range.',8),
    a('breather','Second wind','Restore 300 health over 2 seconds with 50% damage reduction.',8),
    a('wholehog','Scrap storm','Unleash a continuous barrage of knockback pellets.'),
  ],{radius:.65,height:2.2,title:'REEL THEM IN',description:'Pick an enemy out of the crowd. Pull them close, and let your scrap cannon do the rest.',ultCost:2100}),
  hero('byte','BYTE','tank','#f08bb5',550,w('Fusion cannons','hitscan',1.8,.143,-1,15,{pellets:10,spread:.11}),[
    a('matrix','Defense matrix','Hold to destroy enemy projectiles in front of you. Drains a 2-second energy meter.'),
    a('boosters','Boosters','Fly in the direction you are aiming. Colliding with enemies knocks them back.',5),
    a('missiles','Micro missiles','Launch a volley of 18 explosive rockets.',8),
    a('selfdestruct','Self-destruct','Eject and overload your mech. It explodes after 3 seconds. As the pilot, Call Mech instead.'),
  ],{armor:350,radius:.75,height:2.4,title:'GAME ON',description:'A former pro gamer in a nimble mech. Eat projectiles, dive the backline, and eject when the mech falls.',passive:'Eject: when your mech is destroyed you keep fighting as the pilot and can call a new mech.',ultCost:1530}),
  hero('bytepilot','BYTE','tank','#f08bb5',150,w('Light gun','projectile',14,.143,20,40,{speed:50,reload:1.5}),[
    none,none,none,
    a('callmech','Call mech','Summon a new mech. It lands with a 250-damage impact.'),
  ],{speed:5.5,radius:.4,height:1.6,hidden:true,base:'byte',title:'OUT OF THE MECH',description:'Survive until your mech is ready again.',ultCost:500}),
  hero('sentinel','SENTINEL','tank','#9cc79a',400,w('Fusion driver','projectile',11,.083,150,60,{speed:90,reload:2.75,spread:.012}),[
    a('halt','Halt!','Launch a graviton charge. Press again to implode it and pull enemies together.',8),
    a('fortify','Fortify','Take 50% less damage and become immune to crowd control for 4 seconds.',10),
    a('protect','Protective barrier','Throw a 600 HP barrier projector that deploys where it lands.',10),
    a('supercharger','Supercharger','Deploy a device that increases nearby allies’ damage by 50%.'),
  ],{armor:200,radius:.75,height:2.3,speed:5.2,title:'GUARDIAN ONLINE',description:'An anchor tank. Deploy barriers, fortify against stuns, and power up your team.',ultCost:2100}),
  hero('eclipse','ECLIPSE','tank','#8fa6c9',400,w('Hyperspheres','projectile',55,.75,-1,30,{speed:28,splash:2.5}),[
    a('expbarrier','Experimental barrier','Send a floating 700 HP barrier forward. Press again to stop it; reload recalls it.'),
    a('grasp','Kinetic grasp','Absorb projectiles in front of you and convert them into shields.',12),
    a('accretion','Accretion','Hurl a mass of debris that knocks down the enemy it strikes.',10),
    a('flux','Gravitic flux','Lift enemies in an area off the ground, then slam them down.'),
  ],{armor:100,radius:.65,height:2.3,title:'GRAVITY OBEYS',description:'Bend gravity to control space. Float a barrier forward and catch incoming fire.',passive:'Hyperspheres bounce once and detonate in pairs.',ultCost:2160}),
  hero('gyro','GYRO','tank','#d9a25b',600,w('Quad cannons','hitscan',5.5,.04,80,25,{spread:.025,reload:2}),[
    a('claw','Grappling claw','In ball form, hold to swing around a surface. Ram enemies at full speed.',5),
    a('roll','Roll','Transform into a fast-rolling ball. Press again to return to mech form.'),
    a('adaptive','Adaptive shield','Gain temporary shields for each nearby enemy.',15),
    a('minefield','Minefield','Scatter a field of proximity mines.'),
  ],{armor:100,radius:.75,height:2,title:'ROLL OUT',description:'A mech-piloting engineer. Roll in, scatter the enemy backline, and roll out again.',passive:'Piledriver: crouch in the air to slam the ground and launch nearby enemies.',ultCost:1850}),
  hero('ranger','RANGER','damage','#e67761',200,w('Pulse rifle','hitscan',19,.11,30,65,{spread:.006}),[
    a('helix','Helix rockets','Launch an explosive rocket for up to 120 damage.',6),
    a('sprint','Sprint','Hold Shift to sprint. Firing ends sprint.'),
    a('station','Biotic field','Deploy a field that heals nearby allies for 40 HP per second.',15),
    a('visor','Tactical visor','Automatically acquire visible enemies in front of you for 6 seconds.'),
  ],{title:'EVERY SHOT COUNTS',description:'A versatile frontline rifleman. Sprint into position, sustain your team, and keep the pressure on.',ultCost:2100}),
  hero('blink','BLINK','damage','#efb347',150,w('Twin pulse pistols','hitscan',6,.075,40,25,{pellets:2,spread:.035,reload:1}),[
    a('blink','Blink','Dash in your movement direction. Shares 3 charges with Shift.'),
    a('blink','Blink','Dash in your movement direction. A charge returns every 3 seconds.'),
    a('recall','Recall','Rewind your position and health to 3 seconds ago.',12),
    a('pulsebomb','Pulse charge','Throw a short-fuse explosive that sticks to enemies.'),
  ],{speed:6,height:1.7,title:'ALWAYS ONE STEP AHEAD',description:'Slip behind the enemy, empty your pistols, and rewind out of danger.',ultCost:1250}),
  hero('wraith','WRAITH','damage','#a88cca',250,w('Hellfire shotguns','hitscan',6,.5,8,22,{pellets:20,spread:.14,reload:1.5}),[
    none,a('wraith','Spectral form','Become invulnerable and move faster for 3 seconds. Reload instantly.',8),
    a('teleport','Shadow step','Teleport up to 20 meters toward your crosshair.',10),
    a('blossom','Death spiral','Deal 170 damage per second to visible enemies around you for 3 seconds.'),
  ],{title:'CLOSE THE DISTANCE',description:'A relentless close-range hunter who heals from damage dealt.',passive:'Harvest: heal for 35% of damage dealt.',ultCost:1850}),
  hero('kestrel','KESTREL','damage','#58b8e4',200,w('Rocket launcher','projectile',120,.85,6,100,{speed:32,splash:3,reload:1.6}),[
    a('hover','Hover jets','Hold to hover while airborne. Fuel regenerates on the ground.'),
    a('jet','Jump jets','Launch high into the air.',10),
    a('concuss','Concussive blast','Launch a blast that pushes enemies away.',9),
    a('barrage','Rocket barrage','Launch a dense volley of explosive rockets for 3 seconds.'),
  ],{title:'OWN THE SKY',description:'Find a new angle above the fight. Rain rockets down on enemy cover.',ultCost:1850}),
  hero('ronin','RONIN','damage','#9fd67a',200,w('Shuriken','projectile',28,.65,30,70,{speed:55,pellets:3,spread:.018}),[
    a('fan','Shuriken fan','Throw three stars in a wide spread.',.65),
    a('dash','Swift strike','Slash forward through enemies. Eliminations reset the cooldown.',8),
    a('deflect','Deflect','Reflect projectiles and block shots from the front for 2 seconds.',8),
    a('blade','Dragon blade','Draw a 120-damage sword for 6 seconds. Dash resets.'),
  ],{speed:6,title:'STRIKE. VANISH. REPEAT.',description:'A mobile duelist who turns enemy fire against them.',passive:'Cyber agility: double jump and climb walls by holding jump.',ultCost:1900}),
  hero('vesper','VESPER','damage','#b291d7',175,w('Viper rifle','hitscan',13,.1,35,65,{spread:.025}),[
    a('scope','Scoped rifle','Hold to scope. Charge a shot up to 120 damage; headshots deal 2.5×.'),
    a('grapple','Grappling line','Pull yourself toward the surface under your crosshair.',12),
    a('venom','Venom mine','Place a proximity mine that poisons enemies.',15),
    a('recon','Infra sight','Reveal enemy positions to your whole team for 15 seconds.'),
  ],{title:'ONE SHOT. ONE OPENING.',description:'Control the sightlines with a charged sniper rifle and vertical mobility.',ultCost:1550}),
  hero('forge','FORGE','damage','#dc9a65',250,w('Rivet gun','projectile',70,.6,18,65,{speed:60}),[
    a('forgeblast','Rivet burst','Fire a spread of molten rivets.',.7),
    a('overload','Overload','Gain 100 temporary health, movement speed, and attack speed for 5 seconds.',12),
    a('turret','Build turret','Deploy an automated 250 HP turret. Replaces your previous turret.',10),
    a('molten','Molten core','Create pools of burning metal where you aim.'),
  ],{armor:50,height:1.55,title:'BUILT TO HOLD',description:'Secure a lane with your turret. Overload your armor when the fight gets close.',ultCost:1900}),
  hero('marshal','MARSHAL','damage','#c46e4b',200,w('Peacekeeper','hitscan',70,.5,6,50,{reload:1.5}),[
    a('fanhammer','Fan the hammer','Rapidly fire every remaining round.'),
    a('roll','Combat roll','Roll in your movement direction and reload instantly.',6),
    a('flashbang','Flashbang','Throw a device that stuns enemies at close range.',10),
    a('deadeye','Deadeye','Lock on to every enemy in view; fire to shoot them all.'),
  ],{title:'DRAW, PARTNER',description:'A precise gunslinger. Control duels at medium range and stun divers who get too close.',ultCost:1680}),
  hero('spur','SPUR','damage','#b8a0d6',200,w('Viper','hitscan',40,.25,12,60,{reload:2.2,spread:.025}),[
    a('ads','Aim down sights','Hold to aim. Aimed shots deal 75 damage and can headshot.'),
    a('coach','Coach gun','Blast enemies away and launch yourself backward.',10),
    a('dynamite','Dynamite','Throw dynamite that explodes and sets enemies on fire.',12),
    a('bob','Robot partner','Summon a heavy robot that charges, knocks enemies up, and opens fire.'),
  ],{title:'TAKE THE SHOT',description:'A ranged rifle duelist. Aim for big hits and burn enemies out of cover.',ultCost:2240}),
  hero('siege','SIEGE','damage','#86a37a',300,w('Configuration: recon','hitscan',20,.125,25,40,{spread:.02,reload:2}),[
    none,
    a('reconfigure','Reconfigure','Switch between mobile recon and stationary sentry configurations.',1),
    a('repair','Self-repair','Hold to repair yourself while energy remains.'),
    a('tankform','Configuration: tank','Transform into a mobile cannon for 8 seconds.'),
  ],{armor:100,radius:.6,height:2,title:'DIRECTIVE: DEFEND',description:'A war machine that trades mobility for overwhelming firepower in sentry form.',passive:'Ironclad: take 10% less damage in sentry configuration.',ultCost:2310}),
  hero('gauntlet','GAUNTLET','damage','#c9824f',250,w('Hand cannon','hitscan',6,.33,4,15,{pellets:11,spread:.09,reload:0}),[
    a('punch','Rocket punch','Hold to charge, then release to lunge and knock an enemy back. Wall impacts stun.',4),
    a('slam','Seismic slam','Leap forward and smash the ground, pulling enemies toward you.',6),
    a('uppercut','Rising uppercut','Launch yourself and enemies in front of you into the air.',6),
    a('meteor','Meteor strike','Leap into the sky and crash down on enemies below.'),
  ],{speed:5.5,height:2,radius:.55,title:'ONE PUNCH AHEAD',description:'A close-range brawler who chains punches, slams, and uppercuts into eliminations.',passive:'The best defense: ability damage grants temporary shields. Ammo regenerates without reloading.',ultCost:1680}),
  hero('mimic','MIMIC','damage','#a9d8e6',200,w('Tri-shot','projectile',17,.45,12,50,{speed:75,pellets:3,spread:.035,reload:1.5}),[
    a('sticky','Sticky bolts','Fire a volley of bolts that stick and detonate.',6),
    a('flight','Flight','Fly rapidly forward, then hover freely for a few seconds.',6),
    a('focus','Focusing beam','Channel a beam that deals quadruple damage to enemies below half health.',8),
    a('duplicate','Duplicate','Become a copy of the targeted enemy hero with rapidly charging ultimate.'),
  ],{title:'ADAPT AND EVOLVE',description:'An adaptive flier who finishes weakened targets and copies enemy heroes.',passive:'Glide: hold jump to fall slowly.',ultCost:1800}),
  hero('quiver','QUIVER','damage','#7bb0c9',200,w('Storm bow','projectile',125,.5,-1,120,{speed:110}),[
    none,
    a('sonic','Sonic arrow','Fire an arrow that reveals enemies near its impact for 6 seconds.',12),
    a('storm','Storm arrows','Your next five arrows fire instantly at reduced damage.',10),
    a('dragon','Dragonstrike','Summon a spirit dragon that travels through walls and devastates enemies.'),
  ],{title:'THE DRAGON AWAKENS',description:'A long-range archer. Charge arrows for heavy damage and climb to high ground.',passive:'Lunge: double jump in your movement direction. Wall climb by holding jump against a wall.',ultCost:1680}),
  hero('fuse','FUSE','damage','#e0b04d',200,w('Frag launcher','projectile',120,.65,5,40,{speed:24,splash:2,reload:1.5}),[
    a('detonate','Detonate mine','Detonate your concussion mine.'),
    a('mine','Concussion mine','Throw a mine that you detonate to launch enemies or yourself. Two charges.'),
    a('trap','Steel trap','Place a trap that immobilizes the first enemy to step on it.',10),
    a('tire','Rip-tire','Drive an explosive tire, then detonate it for massive damage.'),
  ],{title:'BLOW IT ALL UP',description:'An explosives maniac who floods chokepoints with bouncing grenades.',passive:'Total mayhem: drop live grenades when eliminated. Your explosions deal reduced self-damage.',ultCost:1925}),
  hero('rime','RIME','damage','#8cc7f2',250,w('Endothermic blaster','beam',2.75,.05,200,10,{headshot:1,reload:1.5}),[
    a('icicle','Icicle','Fire a sharp icicle projectile that can headshot.',.8),
    a('cryo','Cryo-freeze','Encase yourself in ice: invulnerable and healing for 4 seconds.',12),
    a('icewall','Ice wall','Raise a wall of ice pillars that blocks movement and attacks.',12),
    a('blizzard','Blizzard','Deploy a drone that slows and freezes enemies in a wide area.'),
  ],{title:'HOLD THE LINE',description:'A climatologist who freezes enemies in place and shapes the battlefield with ice.',ultCost:2100}),
  hero('glitch','GLITCH','damage','#9c7ae0',200,w('Machine pistol','hitscan',9,.05,60,25,{spread:.04,reload:1.4}),[
    a('hack','Hack','Hold on an enemy to block their abilities for 5 seconds.',8),
    a('stealth','Stealth','Become invisible and move faster. Attacking reveals you.',6),
    a('translocator','Translocator','Throw a beacon. Press again to teleport to it.',4),
    a('emp','EMP','Hack every enemy nearby, destroy barriers, and deal 40% of their current health.'),
  ],{title:'NO SYSTEM IS SAFE',description:'A stealth infiltrator who disables key enemies before the fight begins.',passive:'Opportunist: see enemies below half health through walls.',ultCost:1400}),
  hero('lattice','LATTICE','damage','#6ad3d8',200,w('Photon projector','beam',3,.05,100,12,{headshot:1,reload:1.8}),[
    a('photonorb','Charged orb','Hold to charge a slow energy orb, release to launch it.'),
    a('sentry','Sentry turret','Place a small turret that damages and slows enemies. Three charges.'),
    a('teleporter','Teleporter','Create a two-way teleporter to the point you aim at.',12),
    a('photon','Photon barrier','Raise a huge barrier wall across the battlefield.'),
  ],{shields:100,title:'ORDER FROM CHAOS',description:'An architect of hard light. Build turrets and teleporters, then burn through enemies with a growing beam.',passive:'Your beam grows stronger as it keeps dealing damage.',ultCost:1850}),
  hero('solace','SOLACE','support','#f2da92',200,w('Restoration staff','heal',0,.1,-1,15,{heal:5.5}),[
    a('boost','Damage boost','Hold to amplify an ally’s damage by 30%.'),
    a('guardian','Guardian flight','Fly rapidly toward the ally you are aiming at.',1.5),
    a('resurrect','Resurrect','Revive the fallen ally nearest your crosshair within 5 meters.',30),
    a('valkyrie','Valkyrie','Fly and chain your healing beam to nearby allies for 15 seconds.'),
  ],{title:'HEROES NEVER FALL ALONE',description:'Follow your team into the fight, keep them alive, and give them a second chance.',passive:'Regenerate after 1 second without damage. Hold jump to slow your fall. Press 2 for your blaster.',ultCost:1800}),
  hero('tempo','TEMPO','support','#9bdb60',200,w('Sonic amplifier','projectile',20,.16,20,45,{speed:45}),[
    a('boop','Soundwave','Push nearby enemies away with a burst of sound.',4),
    a('crossfade','Crossfade','Switch your 12-meter aura between healing and movement speed.'),
    a('amp','Amp it up','Increase your aura’s effectiveness for 3 seconds.',12),
    a('soundbarrier','Sound barrier','Give nearby allies 750 temporary health that decays over 6 seconds.'),
  ],{title:'SET THE PACE',description:'Keep the whole team moving with healing and speed auras.',passive:'Wall ride: hold jump near a wall. Healing aura restores 16 HP/s.',ultCost:2600}),
  hero('oracle','ORACLE','support','#a5c6e8',200,w('Biotic rifle','hitscan',70,.8,12,100,{heal:70,headshot:1,reload:1.5}),[
    a('scope','Scope','Hold for a magnified view of distant allies and enemies.'),
    a('sleep','Sleep dart','Put the first enemy hit to sleep for up to 5 seconds. Damage wakes them.',12),
    a('biotic','Biotic grenade','Heal allies and amplify their healing. Damage enemies and prevent their healing.',10),
    a('nano','Nano boost','Restore an ally’s health and grant 50% more damage and 50% reduction for 8 seconds.'),
  ],{title:'A BETTER POINT OF VIEW',description:'Heal from range. Deny enemy healing and turn one ally into the spearhead of your attack.',ultCost:2100}),
  hero('zenith','ZENITH','support','#d4b47b',200,w('Orb of destruction','projectile',48,.4,20,90,{speed:70}),[
    a('volley','Orb volley','Launch five orbs in a focused volley.',1.6),
    a('harmony','Harmony orb','Attach an orb that heals an ally for 30 HP per second.'),
    a('discord','Discord orb','Mark an enemy to increase damage they take by 25%.'),
    a('transcendence','Transcendence','Become invulnerable and heal nearby allies for 300 HP per second for 6 seconds.'),
  ],{shields:150,title:'BALANCE THROUGH ACTION',description:'Maintain harmony with your team. Expose an enemy’s weakness and focus the fight.',ultCost:2050}),
  hero('prism','PRISM','support','#c78adb',200,w('Biotic grasp','heal',0,.1,100,15,{heal:7}),[
    a('drain','Biotic drain','Drain an enemy for 50 damage per second, healing you and restoring energy.'),
    a('fade','Fade','Become invulnerable and move quickly for 0.8 seconds.',6),
    a('orb','Biotic orb','Launch a traveling healing orb. Hold secondary fire to launch a damage orb.',10),
    a('coalescence','Coalescence','Fire a beam that heals allies and damages enemies for 8 seconds.'),
  ],{title:'GIVE AND TAKE',description:'Balance healing energy with a draining beam. Fade away when the enemy closes in.',ultCost:2100}),
  hero('relay','RELAY','support','#7fc29b',200,w('Biotic launcher','hitscan',25,.58,45,50,{reload:1.5,pellets:3,spread:.012}),[
    a('healnade','Healing grenade','Launch a bouncing grenade that heals allies in an area.',.9),
    a('burst','Regenerative burst','Heal yourself and nearby allies over time.',15),
    a('immortal','Immortality field','Deploy a device that prevents allies from dying.',23),
    a('amplify','Amplification matrix','Create a matrix that doubles the damage and healing of your team’s shots passing through.'),
  ],{title:'PATCH THEM UP',description:'A combat medic who alternates between burst fire and grenade healing.',passive:'Exo boots: crouch, then jump to leap much higher.',ultCost:2210}),
  hero('aegis','AEGIS','support','#e58b6a',200,w('Rocket flail','melee',35,.6,-1,6),[
    a('shield','Barrier shield','Hold to raise a personal barrier. Fire while shielding to shield bash.'),
    a('whip','Whip shot','Lash out with your flail to knock an enemy back.',4),
    a('repair','Repair pack','Heal an ally and give them extra temporary health. Three charges.'),
    a('rally','Rally','Move faster and give nearby allies temporary armor.'),
  ],{armor:50,title:'SHIELD THE WEAK',description:'A close-quarters protector who heals allies by striking enemies.',passive:'Inspire: hitting enemies heals nearby allies over time.',ultCost:2080}),
  // Co-op attacker: a shambling scrap automaton that claws at defenders and detonates against the gate.
  hero('husk','HUSK','damage','#7f8a72',120,w('Claws','melee',20,.9,-1,4),[none,none,none,a('none','—','No ultimate.')],{speed:4.4,radius:.42,height:1.75,hidden:true,title:'RISEN SCRAP',description:'Reaches the gate and blows itself apart.',ultCost:1e9}),
];
export const HEROES=Object.fromEntries(HERO_LIST.map(h=>[h.id,h])) as Record<string,Hero>;
// Selectable heroes; alternate forms such as an ejected pilot are excluded.
export const ROSTER=HERO_LIST.filter(h=>!h.hidden);
// The roster hero an actor counts as while in an alternate form (an ejected pilot or a duplicate).
export const baseHeroId=(a:{heroId:string;baseHero?:string})=>a.baseHero??HEROES[a.heroId]?.base??a.heroId;
export const ROLE_LABELS:Record<Role,string>={tank:'TANK',damage:'DAMAGE',support:'SUPPORT'};
