import test from 'node:test';
import assert from 'node:assert/strict';
import {reset,step,planets,add,sub,mul,dot,len,unit,cross,ALIGN_SPEED,setJetpack} from '../simulation.js';

const dt=1/120;
const noKeys=new Set();
const angle=(a,b)=>Math.atan2(len(cross(a,b)),dot(a,b));
const look=s=>add(mul(s.forward,Math.cos(s.pitch)),mul(s.up,Math.sin(s.pitch)));
function advance(s,keys,seconds){for(let i=0;i<seconds/dt;i++)step(s,keys,dt);}
const near=(a,b,eps=1e-8)=>assert.ok(len(sub(a,b))<eps);

test('unsteered jetpack flies straight through gravity and into space',()=>{
  const s=reset();s.pitch=Math.PI/6;setJetpack(s,true);
  const origin=s.pos.slice(), heading=look(s);
  let inField=false,inSpace=false;
  for(let i=0;i<120*15;i++){
    step(s,new Set(['KeyW']),dt);
    if(s.source)inField=true;else inSpace=true;
    near(look(s),heading);
    assert.ok(len(cross(sub(s.pos,origin),heading))<1e-6,'off straight flight path');
  }
  assert.ok(inField&&inSpace);
  assert.ok(len(s.vel)>30);
});

test('G aligns to local gravity smoothly, then releases orientation',()=>{
  const s=reset();s.jet=true;s.pos=[200,200,0];s.aligning=true;
  const radial=unit(s.pos), before=s.up.slice();
  step(s,noKeys,dt);
  assert.ok(s.aligning);
  assert.ok(angle(before,s.up)<=ALIGN_SPEED*dt+1e-9);
  advance(s,noKeys,1);
  assert.equal(s.aligning,false);near(s.up,radial);
  const aligned=s.up.slice();
  advance(s,new Set(['KeyW']),1);
  near(s.up,aligned);
  assert.ok(angle(s.up,unit(s.pos))>0.05);
});

test('switching off jetpack restores radial acceleration before camera finishes aligning',()=>{
  const s=reset();s.pos=[200,200,0];s.jet=false;
  const radial=unit(s.pos);
  step(s,noKeys,dt);
  assert.ok(s.aligning);
  near(s.vel,mul(radial,-planets[0].g*dt));
  advance(s,noKeys,1);
  assert.ok(angle(s.up,unit(s.pos))<1e-6);
});

test('antipodal alignment never loses camera basis',()=>{
  const s=reset();s.pos=[0,-200,0];s.jet=true;s.aligning=true;
  advance(s,noKeys,2);
  near(s.up,[0,-1,0]);assert.ok(Math.abs(dot(s.up,s.forward))<1e-8);
  assert.ok(Math.abs(len(s.forward)-1)<1e-8);
  assert.equal(s.aligning,false);
});

test('alignment outside any gravity field is ignored; walking remains grounded',()=>{
  const s=reset();s.pos=[0,1000,0];s.jet=true;s.aligning=true;
  step(s,noKeys,dt);assert.equal(s.aligning,false);near(s.up,[0,1,0]);
  const walker=reset();advance(walker,new Set(['KeyW']),10);
  assert.ok(walker.grounded);
  assert.ok(Math.abs(len(walker.pos)-151.7)<1e-7);
  assert.ok(angle(walker.up,unit(walker.pos))<.001);
});
