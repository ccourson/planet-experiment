// Shared authoritative world. No DOM, Node.js or socket dependencies.
// Both the multiplayer server and the single-player worker use this module.
import { planets, reset, step, applyLook, setJetpack, unit, mul, add } from './simulation.js';
import {createObjects,objectAction,releaseHeld,stepObjects} from './objects.js';
export const TICK_RATE=30;
export const PHYSICS_RATE=120;
export const INPUT_KEYS=['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','KeyQ','KeyE'];
const allowed=new Set(INPUT_KEYS);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

function spawn(slot){
  const s={...reset(),heldObject:null,placementTurns:0,objectMessage:""};
  const angle=Math.PI/2+(slot-1)*2.399963;
  const r=4*Math.sqrt(slot);
  s.up=unit([r*Math.cos(angle),150,r*Math.sin(angle)]);
  s.pos=add(planets[0].center,mul(s.up,151.7));
  s.forward=unit([0,s.up[2],-s.up[1]]);
  return s;
}

export function createWorld({now=()=>performance.now(),maxPlayers=32}={}){
  const players=new Map();
  const objects=createObjects();
  let serial=0,tick=0,accumulator=0;
  const started=now();
  let previous=started;

  function join(){
    if(players.size>=maxPlayers)return null;
    const id='PLAYER-'+String(++serial).padStart(3,'0');
    const used=new Set([...players.values()].map(p=>p.slot));
    let slot=0;while(used.has(slot))slot++;
    players.set(id,{id,slot,state:spawn(slot),keys:new Set(),ack:0,lastInput:now()});
    return {type:'welcome',id,tickRate:TICK_RATE};
  }
  function leave(id){const p=players.get(id);if(p)releaseHeld(p.state,objects);players.delete(id);}

  // Only validated commands are accepted; client-supplied transforms are ignored.
  function receive(id,m){
    const p=players.get(id);
    if(!p||!m||typeof m!=='object')return null;
    if(m.type==='ping'&&Number.isFinite(m.t))return {type:'pong',t:m.t};
    if(m.type!=='input'||!Number.isSafeInteger(m.seq)||m.seq<=p.ack||
       !Array.isArray(m.keys)||!Number.isFinite(m.yaw)||!Number.isFinite(m.pitch))return null;
    p.ack=m.seq;
    p.lastInput=now();
    p.keys=new Set(m.keys.filter(k=>allowed.has(k)));
    if(m.reset===true){releaseHeld(p.state,objects);p.state=spawn(p.slot);p.keys.clear();}
    const s=p.state;
    if(m.toggleJet===true)setJetpack(s,!s.jet);
    if(m.alignGravity===true&&s.jet&&s.source)s.aligning=true;
    applyLook(s,clamp(m.yaw,-Math.PI,Math.PI),clamp(m.pitch,-Math.PI,Math.PI));
    if(typeof m.action==='string'&&!m.reset){
      const result=objectAction(s,id,m.action,objects,[...players.values()].map(p=>p.state));
      if(result!==null)s.objectMessage=result;
    }
    return null;
  }
  function snapshot(at=now()){
    return {type:'snapshot',tick,tickRate:TICK_RATE,uptime:(at-started)/1000,
      objects:objects.map(o=>({...o})),
      players:[...players.values()].map(p=>({id:p.id,ack:p.ack,...p.state,source:p.state.source?.id??null}))};
  }

  // Same fixed-step clock and stale-input timeout in both hosting modes.
  function advance(at=now()){
    accumulator+=Math.max(0,Math.min((at-previous)/1000,.25));
    previous=at;
    let advanced=false;
    while(accumulator>=1/TICK_RATE){
      accumulator-=1/TICK_RATE;tick++;advanced=true;
      for(const p of players.values())if(at-p.lastInput>500)p.keys.clear();
      for(let i=0;i<PHYSICS_RATE/TICK_RATE;i++){
        for(const p of players.values())step(p.state,p.keys,1/PHYSICS_RATE);
        stepObjects(objects,new Map([...players].map(([id,p])=>[id,p.state])),1/PHYSICS_RATE);
      }
    }
    return advanced?snapshot(at):null;
  }
  return {join,leave,receive,advance,snapshot,get playerCount(){return players.size;}};
}
