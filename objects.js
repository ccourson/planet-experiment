// Engine-independent, authoritative object rules. A cube is one metre wide.
// The renderer imports the same ray and placement math for its preview.
import {planets,add,sub,mul,dot,len,unit,cross,rotate,lookDirection} from './simulation.js';
export const PICK_REACH=6;
export const PLACE_REACH=8;
const HALF=.5, BOUND=Math.sqrt(3)*HALF;
const project=(v,n)=>sub(v,mul(n,dot(v,n)));
const radial=(p,body)=>unit(sub(p,body.center));
function tangent(preferred,up,fallback=[0,0,-1]){
  let v=project(preferred,up);
  if(len(v)<1e-8)v=project(fallback,up);
  if(len(v)<1e-8)v=project([1,0,0],up);
  if(len(v)<1e-8)v=project([0,1,0],up);
  return unit(v);
}

export function createObjects(){
  const objects=[];
  for(const planet of planets){
    // Three numbered blocks on each planet, including an easy first target.
    for(const [x,z] of [[0,-3.5],[3,-5],[-3,-5]]){
      const up=unit([x,planet.radius,z]);
      objects.push({
        id:'CUBE-'+String(objects.length+1).padStart(3,'0'),type:'cube',
        size:1,mass:10,pos:add(planet.center,mul(up,planet.radius+HALF)),
        vel:[0,0,0],up,forward:tangent([0,0,-1],up),state:'resting',holder:null
      });
    }
  }
  return objects;
}

export function raySphere(pos,dir,center,radius){
  const oc=sub(pos,center),b=dot(oc,dir),c=dot(oc,oc)-radius*radius;
  const disc=b*b-c;
  if(disc<0)return Infinity;
  const a=-b-Math.sqrt(disc),z=-b+Math.sqrt(disc);
  return a>=0?a:z>=0?z:Infinity;
}

// Exact slab intersection against the oriented cube.
export function rayCube(pos,dir,o){
  const axes=[unit(cross(o.forward,o.up)),o.up,o.forward];
  const rel=sub(pos,o.pos),half=o.size/2;
  let start=0,end=Infinity;
  for(const axis of axes){
    const p=dot(rel,axis),d=dot(dir,axis);
    if(Math.abs(d)<1e-9){if(Math.abs(p)>half)return Infinity;continue;}
    let a=(-half-p)/d,b=(half-p)/d;
    if(a>b)[a,b]=[b,a];
    start=Math.max(start,a);end=Math.min(end,b);
    if(end<start)return Infinity;
  }
  return start;
}

function planetHit(pos,dir){
  let best=null;
  for(const planet of planets){
    const distance=raySphere(pos,dir,planet.center,planet.radius);
    if(Number.isFinite(distance)&&(!best||distance<best.distance))best={planet,distance};
  }
  return best;
}

export function targetObject(pos,dir,objects,ignoreId=null){
  let best=null;
  const limit=planetHit(pos,dir)?.distance??Infinity;
  for(const o of objects){
    if(o.id===ignoreId)continue;
    const distance=rayCube(pos,dir,o);
    if(distance<limit&&(!best||distance<best.distance))best={object:o,distance};
  }
  return best;
}

// Express the cube basis in the camera frame at pickup, then reconstruct it
// in the current camera frame. This preserves the visible attitude at pickup.
function cameraBasis(player){
  const forward=lookDirection(player);
  const right=unit(cross(forward,player.up)),up=unit(cross(right,forward));
  return [right,up,forward];
}
const localVector=(v,basis)=>basis.map(axis=>dot(v,axis));
const worldVector=(v,basis)=>unit(add(add(mul(basis[0],v[0]),mul(basis[1],v[1])),mul(basis[2],v[2])));

// Transport the original heading to a new surface by the shortest rotation
// between surface normals, with a deterministic axis at the antipode.
function surfaceForward(forward,oldUp,newUp){
  const axis=cross(oldUp,newUp),n=len(axis);
  const d=dot(oldUp,newUp);
  const heading=n>1e-9?rotate(forward,unit(axis),Math.atan2(n,d)):forward;
  return tangent(heading,newUp,forward);
}

export function carryPose(player,object){
  const basis=cameraBasis(player),[right,up,forward]=basis;
  let pos=add(player.pos,add(mul(forward,1.55),add(mul(right,.85),mul(up,-.65))));
  // A carried cube cannot sink into a planet, even if the player looks down.
  for(const p of planets){
    const r=sub(pos,p.center),d=len(r);
    if(d<p.radius+BOUND)pos=add(p.center,mul(d>1e-8?unit(r):up,p.radius+BOUND));
  }
  return {pos,
    forward:object?.grip?worldVector(object.grip.forward,basis):forward,
    up:object?.grip?worldVector(object.grip.up,basis):up};
}

export function placementPreview(player,objects,players=[]){
  if(!player.heldObject)return {valid:false,reason:'Nothing held'};
  const dir=lookDirection(player),hit=planetHit(player.pos,dir);
  if(!hit||hit.distance>PLACE_REACH)return {valid:false,reason:'Aim at nearby ground (8 m)'};
  const up=radial(add(player.pos,mul(dir,hit.distance)),hit.planet);
  const pos=add(hit.planet.center,mul(up,hit.planet.radius+HALF));
  const held=objects.find(o=>o.id===player.heldObject);
  if(!held)return {valid:false,reason:'Nothing held'};
  // Placement inherits the last world attitude, not the current viewing angle.
  const original=held.grip?.placement??held;
  const heading=surfaceForward(original.forward,original.up,up);
  const forward=rotate(heading,up,(player.placementTurns??0)*Math.PI/2);
  const pose={pos,up,forward};
  const obstruction=targetObject(player.pos,dir,objects,player.heldObject);
  if(obstruction&&obstruction.distance<hit.distance)return {...pose,valid:false,reason:'Ground is obstructed'};
  // Conservative bounds intentionally leave a small clearance; no grid or stacking yet.
  if(objects.some(o=>o.id!==player.heldObject&&len(sub(o.pos,pos))<BOUND*2))
    return {...pose,valid:false,reason:'Too close to another cube'};
  if(players.some(p=>len(sub(add(p.pos,mul(p.up,-.8)),pos))<1.35))
    return {...pose,valid:false,reason:'Too close to a player'};
  return {...pose,valid:true,reason:'Left click to place'};
}

function updateCarried(o,player){
  Object.assign(o,carryPose(player,o),{vel:[...player.vel]});
}

export function releaseHeld(player,objects){
  const o=objects.find(o=>o.id===player.heldObject);
  if(!o)return false;
  updateCarried(o,player);
  o.state='free';o.holder=null;delete o.grip;
  player.heldObject=null;player.placementTurns=0;
  return true;
}

export function objectAction(player,id,action,objects,players){
  if(action==='pick'){
    if(player.heldObject)return 'Already holding a cube';
    const hit=targetObject(player.pos,lookDirection(player),objects);
    if(!hit||hit.distance>PICK_REACH)return 'Aim at a cube within 6 m';
    const o=hit.object;
    if(o.holder)return 'Cube is held by another player';
    const basis=cameraBasis(player);
    o.grip={forward:localVector(o.forward,basis),up:localVector(o.up,basis),
      placement:{forward:[...o.forward],up:[...o.up]}};
    o.state='held';o.holder=id;
    player.heldObject=o.id;player.placementTurns=0;
    updateCarried(o,player);
    return 'Picked up '+o.id;
  }
  if(action==='drop'){
    const held=player.heldObject;
    return releaseHeld(player,objects)?'Dropped '+held:'Nothing held';
  }
  if(action==='rotate'){
    if(!player.heldObject)return 'Nothing held';
    player.placementTurns=((player.placementTurns??0)+1)%4;
    return 'Placement rotation '+(player.placementTurns*90)+'°';
  }
  if(action==='place'){
    const preview=placementPreview(player,objects,players);
    if(!preview.valid)return preview.reason;
    const o=objects.find(o=>o.id===player.heldObject&&o.holder===id);
    if(!o)return 'Nothing held';
    Object.assign(o,{pos:preview.pos,up:preview.up,forward:preview.forward,vel:[0,0,0],state:'placed',holder:null});
    delete o.grip;
    player.heldObject=null;player.placementTurns=0;
    return 'Placed '+o.id;
  }
  return null;
}

export function stepObjects(objects,players,dt){
  for(const o of objects){
    if(o.state==='held'){
      const holder=players.get(o.holder);
      if(holder)updateCarried(o,holder);
      else{o.state='free';o.holder=null;delete o.grip;}
      continue;
    }
    if(o.state!=='free')continue;
    const p=planets.filter(p=>len(sub(o.pos,p.center))<p.range)
      .sort((a,b)=>(len(sub(o.pos,a.center))-a.radius)-(len(sub(o.pos,b.center))-b.radius))[0];
    if(p)o.vel=add(o.vel,mul(radial(o.pos,p),-p.g*dt));
    o.pos=add(o.pos,mul(o.vel,dt));
    for(const body of planets){
      const r=sub(o.pos,body.center),d=len(r);
      if(d>body.radius+HALF)continue;
      const up=d>1e-8?unit(r):[0,1,0];
      o.pos=add(body.center,mul(up,body.radius+HALF));
      o.forward=surfaceForward(o.forward,o.up,up);o.up=up;
      const v=dot(o.vel,up);
      if(v<0)o.vel=sub(o.vel,mul(up,v));
      o.vel=mul(o.vel,Math.exp(-9*dt));
      if(len(o.vel)<.08){o.vel=[0,0,0];o.state='resting';}
    }
  }
}
