// Engine-independent world math. Units: metres, seconds, radians.
// Only the server advances player state; the browser imports these helpers for display.
export const planets = [
  {id:'P-01',name:'Origin',center:[0,0,0],radius:150,g:9.81,range:450},
  {id:'P-02',name:'Frontier',center:[650,120,-350],radius:90,g:5,range:250}
];
export const EYE_HEIGHT=1.7;
export const ROLL_SPEED=Math.PI/2; // 90 degrees/second
export const ALIGN_SPEED=2*Math.PI/3; // radians/second (120 degrees/s)
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const mul=(a,s)=>a.map(x=>x*s);
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const len=a=>Math.hypot(...a);
export const unit=a=>mul(a,1/(len(a)||1));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function rotate(v,axis,a){
  return add(add(mul(v,Math.cos(a)),mul(cross(axis,v),Math.sin(a))),mul(axis,dot(axis,v)*(1-Math.cos(a))));
}
// Walking uses a tangent body basis and bounded camera pitch. Flight uses
// an orthonormal body basis for the complete camera orientation (pitch=0).
// Rotations are around current local axes, not global Euler axes.
function orthonormalize(s){
  s.forward=unit(s.forward);
  s.up=unit(sub(s.up,mul(s.forward,dot(s.up,s.forward))));
}
export function lookDirection(s){
  return add(mul(s.forward,Math.cos(s.pitch)),mul(s.up,Math.sin(s.pitch)));
}
export function setJetpack(s,enabled){
  if(s.jet===enabled)return;
  if(enabled){
    const right=unit(cross(s.forward,s.up));
    s.forward=rotate(s.forward,right,s.pitch);
    s.up=rotate(s.up,right,s.pitch);
    s.pitch=0;
    orthonormalize(s);
  }
  s.jet=enabled;
  s.aligning=false;
}
export function applyLook(s,yaw,pitch){
  s.forward=rotate(s.forward,s.up,yaw);
  if(s.jet){
    const right=unit(cross(s.forward,s.up));
    s.forward=rotate(s.forward,right,pitch);
    s.up=rotate(s.up,right,pitch);
    orthonormalize(s);
  }else{
    s.pitch=Math.max(-1.54,Math.min(1.54,s.pitch+pitch));
  }
}
// Signed roll relative to projected gravity up (or world +Y in space).
// Undefined when looking exactly along the reference axis.
export function rollAngle(forward,up,referenceUp){
  const reference=sub(referenceUp,mul(forward,dot(referenceUp,forward)));
  if(len(reference)<1e-6)return null;
  const a=unit(reference);
  const b=unit(sub(up,mul(forward,dot(up,forward))));
  return Math.atan2(dot(forward,cross(a,b)),dot(a,b));
}
export function reset(){
  return {pos:[0,150+EYE_HEIGHT,0],vel:[0,0,0],up:[0,1,0],forward:[0,0,-1],pitch:0,jet:false,aligning:false,grounded:true,source:planets[0],gravity:9.81};
}
export function step(s,keys,dt){
  // Finite, constant-strength gravity fields. Closest surface wins if fields overlap.
  const p=planets.filter(p=>len(sub(s.pos,p.center))<p.range)
    .sort((a,b)=>(len(sub(s.pos,a.center))-a.radius)-(len(sub(s.pos,b.center))-b.radius))[0];
  s.source=p??null;
  s.gravity=p?.g??0;
  const gravityUp=p?unit(sub(s.pos,p.center)):null;
  // Positive roll (E) rotates local up clockwise when looking along forward.
  // Manual roll overrides a pending one-shot gravity alignment.
  const roll=(keys.has('KeyE')?1:0)-(keys.has('KeyQ')?1:0);
  if(s.jet && roll){
    s.aligning=false;
    s.up=rotate(s.up,s.forward,roll*ROLL_SPEED*dt);
  }
  // While flying, keep the camera basis fixed in world space. Gravity remains
  // measurable independently of orientation. G requests a one-shot alignment.
  if(gravityUp && (!s.jet || s.aligning)){
    const old=s.up;
    const axis=cross(old,gravityUp), n=len(axis);
    const angle=Math.atan2(n,Math.max(-1,Math.min(1,dot(old,gravityUp))));
    if(angle>1e-10){
      // At the antipode choose a stable rotation axis from the player basis.
      const rotationAxis=n>1e-10?unit(axis):unit(s.forward);
      const amount=Math.min(angle,ALIGN_SPEED*dt);
      s.up=unit(rotate(old,rotationAxis,amount));
      s.forward=rotate(s.forward,rotationAxis,amount);
    }
    s.aligning=angle>ALIGN_SPEED*dt;
  }else if(!gravityUp){
    s.aligning=false;
  }
  s.forward=unit(sub(s.forward,mul(s.up,dot(s.forward,s.up))));
  orthonormalize(s);
  const right=unit(cross(s.forward,s.up));
  const fwd=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0);
  const strafe=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
  if(s.jet){
    // Assisted flight cancels gravity and brakes velocity when no key is held.
    // The fixed world-space orientation makes unsteered thrust straight.
    let move=add(mul(s.forward,fwd),mul(right,strafe));
    move=add(move,mul(s.up,(keys.has('Space')?1:0)-(keys.has('ShiftLeft')?1:0)));
    s.vel=add(mul(s.vel,Math.exp(-1.4*dt)),mul(unit(move),55*dt));
  }else{
    // Physics still uses radial gravity even while the camera is realigning.
    const physicalUp=gravityUp??s.up;
    let walkForward=sub(s.forward,mul(physicalUp,dot(s.forward,physicalUp)));
    if(len(walkForward)<1e-8)walkForward=cross(physicalUp,right);
    walkForward=unit(walkForward);
    const walkRight=unit(cross(walkForward,physicalUp));
    const move=add(mul(walkForward,fwd),mul(walkRight,strafe));
    let vertical=dot(s.vel,physicalUp);
    let tangent=sub(s.vel,mul(physicalUp,vertical));
    tangent=add(mul(tangent,Math.exp(-10*dt)),mul(unit(move),60*dt));
    if(s.grounded&&keys.has('Space'))vertical=6;
    s.vel=add(tangent,mul(physicalUp,vertical-s.gravity*dt));
  }
  s.pos=add(s.pos,mul(s.vel,dt));
  s.grounded=false;
  // Planet collisions are analytic spheres. No object or player collisions yet.
  for(const body of planets){
    const r=sub(s.pos,body.center),dist=len(r);
    if(dist<=body.radius+EYE_HEIGHT){
      const u=dist>1e-9?unit(r):s.up;
      s.pos=add(body.center,mul(u,body.radius+EYE_HEIGHT));
      const v=dot(s.vel,u);
      if(v<0)s.vel=sub(s.vel,mul(u,v));
      s.grounded=true;
    }
  }
}
