import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,TICK_RATE} from '../world.js';
import {createObjects,rayCube,placementPreview,targetObject,objectAction,stepObjects} from '../objects.js';
import {planets,reset,add,sub,mul,dot,len,unit,cross,lookDirection} from '../simulation.js';

const near=(a,b,eps=1e-6)=>assert.ok(len(sub(a,b))<eps,JSON.stringify({a,b}));
function harness(){
  let time=0;const world=createWorld({now:()=>time});
  const ids=[],seq=new Map();
  const join=()=>{const id=world.join().id;ids.push(id);seq.set(id,0);return id;};
  const player=id=>world.snapshot().players.find(p=>p.id===id);
  const cube=id=>world.snapshot().objects.find(o=>o.id===id);
  function send(id,extra={}){
    const n=seq.get(id)+1;seq.set(id,n);
    world.receive(id,{type:'input',seq:n,keys:[],yaw:0,pitch:0,...extra});
  }
  function aim(id,pos,extra={}){
    const p=player(id),dir=unit(sub(pos,p.pos)),right=unit(cross(p.forward,p.up));
    const yaw=Math.atan2(-dot(dir,right),dot(dir,p.forward));
    const pitch=Math.asin(Math.max(-1,Math.min(1,dot(dir,p.up))))-p.pitch;
    send(id,{yaw,pitch,...extra});
  }
  function tick(seconds,id,keys=[]){
    for(let i=0;i<Math.round(seconds*TICK_RATE);i++){
      if(id&&i%5===0)send(id,{keys});
      time+=1000/TICK_RATE;world.advance();
    }
  }
  return {world,join,player,cube,send,aim,tick};
}

test('cube registry, exact ray, range, planet occlusion and held-object lock',()=>{
  const cubes=createObjects(),a={...reset(),heldObject:null},b={...reset(),heldObject:null};
  assert.equal(cubes.length,6);assert.equal(new Set(cubes.map(o=>o.id)).size,6);
  const o=cubes[0];a.pitch=-.34;b.pitch=-.34;
  assert.equal(targetObject(a.pos,lookDirection(a),cubes).object.id,o.id);
  assert.ok(Number.isFinite(rayCube(a.pos,lookDirection(a),o)));
  const far={...a,pos:[0,-151.7,0],forward:[0,1,0],up:[0,0,1],pitch:0};
  assert.equal(targetObject(far.pos,lookDirection(far),cubes),null);
  assert.match(objectAction(a,'A','pick',cubes,[a,b]),/Picked up/);
  assert.equal(o.holder,'A');
  // Aim B directly at the now-carried object; he cannot acquire it.
  b.forward=unit(sub(o.pos,b.pos));b.up=unit(cross(unit(cross(b.forward,b.up)),b.forward));b.pitch=0;
  assert.match(objectAction(b,'B','pick',cubes,[a,b]),/held by another/);
  assert.equal(b.heldObject,null);assert.equal(o.holder,'A');
  assert.match(objectAction(a,'A','pick',cubes,[a,b]),/Already holding/);
});

test('world validates pick, rotation, placement and transfer; resets release held object',()=>{
  const h=harness(),a=h.join(),b=h.join();const id='CUBE-001';
  h.send(a,{action:'pick',objectId:id,pos:h.cube(id).pos});
  assert.equal(h.player(a).heldObject,null); // not aiming at the cube; transform ignored
  h.aim(a,h.cube(id).pos,{action:'pick'});
  assert.equal(h.player(a).heldObject,id);assert.equal(h.cube(id).holder,a);
  h.aim(a,[4,150,1]);
  const before=placementPreview(h.player(a),h.world.snapshot().objects,h.world.snapshot().players);
  assert.equal(before.valid,true,before.reason);
  h.send(a,{action:'rotate'});
  const after=placementPreview(h.player(a),h.world.snapshot().objects,h.world.snapshot().players);
  assert.ok(Math.abs(dot(before.forward,after.forward))<1e-8);
  h.send(a,{action:'place',pos:[999,999,999]});
  const placed=h.cube(id);assert.equal(placed.state,'placed');assert.equal(placed.holder,null);
  near(placed.pos,after.pos);near(placed.forward,after.forward);
  assert.equal(h.player(a).heldObject,null);
  h.aim(b,placed.pos,{action:'pick'});
  assert.equal(h.player(b).heldObject,id);
  h.send(b,{reset:true});assert.equal(h.cube(id).state,'free');assert.equal(h.cube(id).holder,null);
  assert.equal(h.player(b).heldObject,null);
});

test('blocked surface placement and drop dynamics including zero gravity',()=>{
  const cubes=createObjects(),p={...reset(),id:'A',heldObject:cubes[0].id,placementTurns:0};
  cubes[0].holder='A';cubes[0].state='held';
  assert.equal(placementPreview(p,cubes,[p]).valid,false);
  p.pitch=-1.3;assert.equal(placementPreview(p,cubes,[p]).valid,false);
  const o=cubes[0];o.pos=[0,180,0];o.holder=null;o.state='free';o.vel=[0,0,0];
  for(let i=0;i<600;i++)stepObjects(cubes,new Map(),1/120);
  assert.equal(o.state,'resting');near(o.pos,[0,150.5,0]);
  o.pos=[0,750,0];o.state='free';o.vel=[1,2,3];
  for(let i=0;i<120;i++)stepObjects(cubes,new Map(),1/120);
  near(o.pos,[1,752,3]);near(o.vel,[1,2,3]);
});

test('carry a cube across space to Frontier, drop and settle without duplication',()=>{
  const h=harness(),a=h.join(),id='CUBE-001';
  h.aim(a,h.cube(id).pos,{action:'pick'});assert.equal(h.player(a).heldObject,id);
  h.send(a,{toggleJet:true});
  const p=planets[1],destination=add(p.center,[0,p.radius+25,0]);
  h.aim(a,destination);
  for(let i=0;i<800&&len(sub(h.player(a).pos,destination))>35;i++)h.tick(1/TICK_RATE,a,['KeyW']);
  assert.ok(len(sub(h.player(a).pos,destination))<35);
  h.tick(5,a,[]);assert.equal(h.player(a).source,p.id);
  assert.equal(h.cube(id).holder,a);assert.ok(len(sub(h.cube(id).pos,h.player(a).pos))<3);
  h.send(a,{action:'drop'});
  h.tick(15,a,[]);
  assert.equal(h.cube(id).state,'resting');assert.equal(h.cube(id).holder,null);
  assert.ok(Math.abs(len(sub(h.cube(id).pos,p.center))-p.radius-.5)<1e-6);
  assert.equal(h.world.snapshot().objects.length,6);
});

test('disconnect releases held cube into the shared world',()=>{
  const h=harness(),a=h.join(),id='CUBE-001';
  h.aim(a,h.cube(id).pos,{action:'pick'});assert.equal(h.cube(id).holder,a);
  h.world.leave(a);assert.equal(h.cube(id).holder,null);assert.equal(h.cube(id).state,'free');
  assert.equal(h.world.snapshot().objects.length,6);
});

test('rotated placement survives pickup and repeated placement from a different viewpoint',()=>{
  const h=harness(),a=h.join(),b=h.join(),id='CUBE-001';
  const initial=h.cube(id);
  h.aim(a,initial.pos,{action:'pick'});
  near(h.cube(id).forward,initial.forward);
  near(h.cube(id).up,initial.up);
  h.aim(a,[4,150,1]);
  const preview=()=>placementPreview(h.player(a),h.world.snapshot().objects,h.world.snapshot().players);
  const original=preview();assert.equal(original.valid,true,original.reason);
  h.send(a,{action:'rotate'});
  const rotated=preview();
  assert.ok(Math.abs(dot(original.forward,rotated.forward))<1e-8);
  h.send(a,{action:'place'});
  const placed=h.cube(id);near(placed.forward,rotated.forward);
  // The second player sees the cube from a different direction.
  h.aim(b,placed.pos,{action:'pick'});
  near(h.cube(id).forward,placed.forward);near(h.cube(id).up,placed.up);
  assert.equal(h.player(b).placementTurns,0);
  h.aim(b,mul(placed.up,planets[0].radius));
  const again=placementPreview(h.player(b),h.world.snapshot().objects,h.world.snapshot().players);
  assert.equal(again.valid,true,again.reason);
  near(again.forward,placed.forward,1e-3);
  near(again.up,placed.up,1e-3);
  h.send(b,{action:'place'});
  near(h.cube(id).forward,again.forward);
  assert.equal(h.cube(id).grip,undefined);
});

test('carried attitude is attached to the camera frame and release does not reset it',()=>{
  const h=harness(),a=h.join(),id='CUBE-001';
  h.aim(a,h.cube(id).pos,{action:'pick'});
  h.send(a,{toggleJet:true});
  h.send(a,{yaw:.8,pitch:-.4});
  h.tick(.2,a,['KeyE']);
  const p=h.player(a),o=h.cube(id),forward=lookDirection(p);
  const right=unit(cross(forward,p.up)),up=unit(cross(right,forward));
  near([dot(o.forward,right),dot(o.forward,up),dot(o.forward,forward)],o.grip.forward);
  near([dot(o.up,right),dot(o.up,up),dot(o.up,forward)],o.grip.up);
  h.send(a,{action:'drop'});
  near(h.cube(id).forward,o.forward);near(h.cube(id).up,o.up);
  assert.equal(h.cube(id).grip,undefined);
});
