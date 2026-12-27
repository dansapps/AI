// EventBus.js
// @version 0.12.0
// The only way systems talk to each other. A system announces what happened and
// never needs to know who is listening, so any system can be swapped or removed.
//
// Every event is listed here. Sending or listening for a name that is not on
// the list throws, so a typo shows up at once instead of failing silently.

export const EVENTS = Object.freeze({
  // Game
  'game:state': '{ state: "menu" | "playing" | "paused" }',
  'input:action': '{ action } a key that acts once was pressed: crouch, panel...',
  'input:released': '{} the mouse was let go, for example with Esc',
  'settings:changed': '{ mouseSpeed, headBob, volume, brightness } each 0 to 2, 1 is normal',
  // The story
  'story:begin': '{ chapter: "evening" | "night" } the player wants to start a part of the story from the beginning',
  'story:chapter': '{ chapter: "evening" | "night" | "caught" | "escape", fresh } a part of the story has begun; fresh: as a new game, not after a capture',
  'story:escaped': '{} the player got away; the ending is over and the picture is black',
  'story:think': '{ name, after, again, now } something crosses the player\'s mind, a line from thoughts.json, so many seconds from now; each only once, unless again is true; now: at once, and everything else is forgotten',
  'story:thought': '{ name, text, seconds } that thought is heard now',
  'story:objective': '{ text } what the player has to do now, or an empty text',
  'story:caption': '{ who, text, seconds } somebody speaks to the player',
  'story:time': '{ night, hours } the light runs from 0, sunset, to 1, the dead of night; hours is what the clock says, 0 to 24',
  'clock:tick': '{ position } the clock on the mantelpiece, once a second',
  // World
  'world:ready': '{ terrain, colliders, spawn, cabin, places, doors, hidingSpots, props, hearth, yard, logBox, gate, truck, nightRoad, signs } the ground and obstacles, the cabin (see the end of Cabin.js), the places (see places.js), all doors, places to hide, small things, where wood is split, kept and burnt, the way out, and where the signs stand',
  'noise:made': '{ position, noise, source } something loud that is not a step or a breath; noise is how far it carries, in metres',
  'fire:changed': '{ burning } the fire in the hearth was lit, fed, or has gone out',
  'fire:fed': '{ position, logs, burning } a log was laid on the fire; logs is how many lie there now',
  'fire:match': '{ position, way: "strike" | "out" | "catch" } a match was struck, went out, or set the wood alight',
  'fire:heat': '{ heat, burning, position } every frame: from 0, cold, over embers to 1',
  'lamps:power': '{ level } how well the cabin lamps burn: 1 normal, 0 out; every lamp multiplies its light by it',
  // The forest by itself (src/events)
  'forest:wind': '{ strength, gust } every frame: how hard it blows, about 0 to 1.5; gust is its length in seconds on the frame one starts, else 0',
  'forest:hush': '{ amount } how silent wind and insects have fallen: 0 normal, 1 nothing makes a sound',
  'forest:noise': '{ sound, position } something far off made a noise by itself; it is not the player and not the mimic',
  'forest:shifted': '{ position, from, closer } a tree stands somewhere else than when the player last looked',
  'forest:tricks': '{ allowed } the story turns the tricks off, for example during the evening, and on again',
  'forest:trick': '{ name } a trick begins',
  // Firewood
  'axe:taken': '{ taken, position } the axe left the chopping block or went back in',
  'axe:raised': '{ position } it goes up',
  'axe:swung': '{ position } it comes down',
  'axe:hit': '{ position, split, noise } it came down; split says whether the wood gave way',
  'wood:set': '{ position } a round was put on the block',
  'wood:landed': '{ id, position } half of a round came to rest on the ground',
  'wood:taken': '{ position, carried } a log was picked up',
  'wood:stacked': '{ position, stacked, carried } a log went into the box by the hearth; stacked is how many it holds',
  'wood:carried': '{ carried } how many logs the player has in their arm',
  'couch:used': '{ way: "lie" | "up" } the player lay down on the couch or got up',
  // The truck and the way out
  'truck:window': '{ position, whole } the driver\'s window breaks, or is whole again',
  'truck:hood': '{ way: "lift" | "drop", position }',
  'truck:work': '{ kind: "truckBattery" | "fuelCan", going, amount, position } the player started or stopped fitting the battery or pouring; amount runs from 0 to 1',
  'truck:fitted': '{ kind, position } the battery is in, or the can is empty',
  'truck:door': '{ way: "open" | "shut", position }',
  'truck:key': '{ way: "click" | "crank" | "stop" | "die" | "catch" | "stall", position } what turning the key does; stall is the running engine dying',
  'truck:started': '{} the engine runs and nothing stops the truck: the escape begins',
  'truck:engine': '{ running, revs, gas, speed, position } every frame of the escape; revs run from 0, idling, to 1',
  'truck:radio': '{ line } the radio in the dash plays this recording; null cuts it off',
  'truck:hit': '{ position } something very heavy struck the truck',
  'gate:unlocked': '{ position }',
  'gate:moved': '{ open, speed, position } every frame while it swings; open runs from 0 to 1, speed in degrees a second',
  'gate:opened': '{ position } it stands wide open',
  // Doors
  'door:started': '{ id, opening, manner: "ease" | "throw" | "shove", open, position } a door began to move; shove is somebody walking into it',
  'door:moved': '{ id, open, speed, manner, position } every frame while a door moves; open runs from 0, shut, to 1',
  'door:stopped': '{ id, open, reason: "let go" | "open" | "shut" | "blocked", manner, force, position } force runs from 0 to 1',
  'door:creaked': '{ id, manner, speed, position, noise } the hinge complained',
  // Using things
  'use:offer': '{ thing } something the player can use from now on; Interactor.js says what a thing is',
  'use:withdraw': '{ id } it can no longer be used',
  'use:focus': '{ name, use: { tap, hold }, undo: { tap, hold }, plain } what is in reach and what each key would do to it, or { name: null }',
  'use:say': '{ text } a few words for the player, such as why something does not open',
  'hands:busy': '{ busy } both hands are needed for something else, such as the axe',
  'use:done': '{ id, name, key: "use" | "undo", way: "tap" | "hold" } the player used something',
  'item:taken': '{ kind, position } the player picked something up',
  'inventory:changed': '{ items } how many of each kind the player carries now',
  'inventory:shown': '{ shown, items } the player looks at what they carry',
  'item:used': '{ kind } one of this kind is no longer carried',
  'pocket:searched': '{ id, found, position }',
  'drawer:locked': '{ id, position } somebody pulled at a locked drawer',
  'drawer:unlocked': '{ id, position }',
  'drawer:started': '{ id, opening, position }',
  'drawer:moved': '{ id, open, position } open runs from 0 to 1',
  'note:opened': '{ id, paper } the player holds a note, or the map, up to read it',
  'note:closed': '{ id }',
  'hiding:moved': '{ id, kind, way: "in" | "out" | "shut", position } the sound of getting into a hiding spot or out of it',
  // Player
  'player:moved': '{ position, eye, yaw, pitch, velocity, speed, gait, stance, surface, indoors, brush, noise, stamina, effort, exhausted, stride, chest } every frame',
  'player:footstep': '{ position, foot, gait, surface, brush, twig, strength, noise } a foot landed; noise is how far it carries, in metres',
  'player:stance': '{ stance: "stand" | "crouch" }',
  'player:shelter': '{ amount } how shut in the player is: 0 outdoors, 1 in the cabin with the door shut, less with it open',
  'player:guide': '{ path: [{ x, y, z, yaw, pitch, roll, seconds }], stay: { yaw, pitch } | null, stance } moves the body for the player; see #follow in PlayerController.js',
  'player:carry': '{ x, y, z, yaw, pitch, roll } the seat the player was guided to moves, and they with it; angles in radians',
  'player:arrived': '{} the end of a guided move',
  'player:jolt': '{ pitch, roll } the view is knocked by this many degrees and swings back',
  'player:wish': '{} the player tries to walk while staying at the end of one',
  'player:hidden': '{ hidden, spot } the player crept into a hiding spot or came out; spot is { id, kind, position, front: { x, z } }',
  'player:breath': '{ part: "in" | "out", effort, seconds, position, noise } a breath in or out started; noise is how far it carries, in metres',
  'player:exhausted': '{ exhausted } true when the last strength is gone, false once some is back',
  // The mimic
  'mimic:wake': '{ boldness, goal, position, line } from now on it is out there; boldness runs from 0, wary, to 3, hunting openly; optional: goal, what the player looks for, and position, where it begins, both { x, z }, and line, what it calls first',
  'mimic:boldness': '{ boldness, goal } it dares more, for example after an item was found',
  'mimic:sleep': '{} it is gone, and forgets everything',
  'mimic:caught': '{ position, seconds, window, spot } it has the player; the grab takes this long; window is the middle of the one it reached in through, spot the hiding place it found them in, or null',
  // Flashlight
  'flashlight:switched': '{ on, reason: "switch" | "empty" | "died" }',
  'flashlight:swap': '{ seconds } new batteries are going in; no light until then',
  'flashlight:lend': '{ lamp: { position, direction, level, shape } | null } its light belongs to another lamp until null; level runs from 0 to 1, shape is like "beam" in flashlight.json, with a map',
  'flashlight:beam': '{ on, brightness, battery, position, direction, halfAngle, reach, color } every frame, for whatever can see it',
  // Screen
  'screen:effect': '{ source, vignette, blur, drain, sway, lids, black } strengths 0 to 1, one entry per source; lids are the eyelids, 1 shut; black hides everything',
  // The mimic at work
  'mimic:moved': '{ active, position, yaw, speed, stride, form: "hiker" | "true", unfold, state, act, lookAt, hand, window, speaking, strain, melt, still, watched, sees, distance } every frame while awake; melt: how far he has come apart, 0 to 1; still: he only moves while nobody looks; unfold runs from 0, the hiker, to 1, the true form; hand is where his hand goes, window the middle of the one it is at, or null; strain runs to 1, when it can no longer pass for a person',
  'mimic:state': '{ state, from } dormant, patrol, investigate, lure, stalk, visit, talk, hunt, search or catch',
  'mimic:form': '{ form, seconds } it starts to unfold or to fold back',
  'mimic:scream': '{ position } the monster screams, before it charges',
  'mimic:chirp': '{ position, near } the monster clicks and drums in its throat, like a woodpecker',
  'mimic:revealed': '{ position } he turns into the monster, for good',
  'mimic:footstep': '{ position, form, foot, strength, surface }',
  'mimic:call': '{ line, position, strength, pitch } say a line from voices.json or talk.json; strength: 1 is a full shout, and above that it carries further; pitch: below 1 deeper and slower; line null cuts it off',
  'mimic:spoke': '{ line, position, seconds, noise } a line started to play',
  'world:changed': '{ x, z, radius } something solid moved here for good',
  // A talk with the mimic (src/ai/states/Talk.js, talk.json)
  'talk:started': '{ kind } he speaks to the player: story, small, reveal, door or truck',
  'talk:said': '{ by: "mimic" | "player", line, who, name, text, seconds, beats, pitch } a line begins; who is whose voice it is, name what the player takes them for, beats when each word comes, in seconds',
  'talk:gesture': '{ act: "talk" | "wave" | "tilt" | "point" | "offer" | "knock", position } he does something with his body',
  'talk:offered': '{ answers } what the player can say now, up to four texts, or none any more',
  'talk:answered': '{ index } the player said the first (0) or a later one of them',
  'talk:ended': '{ thought } it is over; thought is what the player makes of it, a name from thoughts.json, or null',
  // Tension
  'tension:level': '{ level } 0 calm to 1 terrified, every frame',
  'tension:beat': '{ level, strength } the heart beat once',
});

export class EventBus {
  #listeners = new Map();

  #check(type) {
    if (!(type in EVENTS)) throw new Error(`Unknown event "${type}". Add it to EVENTS in EventBus.js.`);
  }

  // Returns a function that stops listening.
  on(type, listener) {
    this.#check(type);
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set());
    this.#listeners.get(type).add(listener);
    return () => this.#listeners.get(type)?.delete(listener);
  }

  // Is anyone listening? Lets a trick skip its turn when it would change nothing.
  heard(type) {
    this.#check(type);
    return (this.#listeners.get(type)?.size ?? 0) > 0;
  }

  emit(type, detail = {}) {
    this.#check(type);
    const set = this.#listeners.get(type);
    if (set) for (const listener of [...set]) listener(detail);
  }
}
