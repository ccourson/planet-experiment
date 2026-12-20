// Engine-independent world math. Units: metres, seconds, radians.
// Only the server advances player state; the browser imports these helpers for display.
export const planets = [
  {id:'P-01',name:'Origin',center:[0,0,0],radius:150,g:9.81,range:450},
  {id:'P-02',name:'Frontier',center:[650,120,-350],radius:90,g:5,range:250}
];
export const EYE_HEIGHT=1.7;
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
export function reset(){
  return {pos:[0,150+EYE_HEIGHT,0],vel:[0,0,0],up:[0,1,0],forward:[0,0,-1],pitch:0,jet:false,grounded:true,source:planets[0],gravity:9.81};
}
export function step(s,keys,dt){
  // Finite, constant-strength gravity fields. Closest surface wins if fields overlap.
  const p=planets.filter(p=>len(sub(s.pos,p.center))<p.range)
    .sort((a,b)=>(len(sub(s.pos,a.center))-a.radius)-(len(sub(s.pos,b.center))-b.radius))[0];
  const old=s.up;
  s.source=p??null;
  s.gravity=p?.g??0;
  if(p){
    s.up=unit(sub(s.pos,p.center));
    const axis=cross(old,s.up),n=len(axis);
    // Parallel transport the player's heading onto the new local tangent plane.
    if(n>1e-7)s.forward=rotate(s.forward,unit(axis),Math.atan2(n,dot(old,s.up)));
  }
  s.forward=unit(sub(s.forward,mul(s.up,dot(s.forward,s.up))));
  const right=unit(cross(s.forward,s.up));
  const fwd=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0);
  const strafe=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
  let move=add(mul(s.forward,fwd),mul(right,strafe));
  let vertical=dot(s.vel,s.up);
  let tangent=sub(s.vel,mul(s.up,vertical));
  if(s.jet){
    // Assisted flight cancels gravity; forward thrust follows camera pitch.
    const look=add(mul(s.forward,Math.cos(s.pitch)),mul(s.up,Math.sin(s.pitch)));
    move=add(mul(look,fwd),mul(right,strafe));
    move=add(move,mul(s.up,(keys.has('Space')?1:0)-(keys.has('ShiftLeft')?1:0)));
    s.vel=add(mul(s.vel,Math.exp(-1.4*dt)),mul(unit(move),55*dt));
  }else{
    tangent=add(mul(tangent,Math.exp(-10*dt)),mul(unit(move),60*dt));
    if(s.grounded&&keys.has('Space'))vertical=6;
    s.vel=add(tangent,mul(s.up,vertical-s.gravity*dt));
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
