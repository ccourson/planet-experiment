import test from 'node:test';
import assert from 'node:assert/strict';
import {reset,step,applyLook,setJetpack,lookDirection,rollAngle,unit,sub,add,mul,len,dot,cross,ROLL_SPEED} from '../simulation.js';

const dt=1/120;
const near=(a,b,eps=1e-8)=>assert.ok(len(sub(a,b))<eps,JSON.stringify({a,b}));
const approx=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,JSON.stringify({a,b}));
function advance(s,keys,t){const pressed=new Set(keys);for(let i=0;i<Math.round(t/dt);i++)step(s,pressed,dt);}
function flight(){const s=reset();s.pos=[0,1000,0];setJetpack(s,true);return s;}
function checkBasis(s){
  approx(len(s.up),1);approx(len(s.forward),1);approx(dot(s.up,s.forward),0);
  approx(len(cross(s.forward,s.up)),1);
}
test('Q/E roll in opposite directions at 90 degrees per second without changing forward',()=>{
  const s=flight();
  advance(s,['KeyE'],1);
  near(s.forward,[0,0,-1]);near(s.up,[1,0,0]);
  approx(rollAngle(s.forward,s.up,[0,1,0]),ROLL_SPEED);
  advance(s,['KeyQ'],1);
  near(s.up,[0,1,0]);
  advance(s,['KeyQ'],1);
  near(s.up,[-1,0,0]);approx(rollAngle(s.forward,s.up,[0,1,0]),-ROLL_SPEED);
  advance(s,['KeyQ','KeyE'],1);near(s.up,[-1,0,0]);
  checkBasis(s);
});
test('full 360-degree pitch and repeated mixed rotations preserve orthonormality',()=>{
  const s=flight();
  for(let i=0;i<4;i++){applyLook(s,0,Math.PI/2);checkBasis(s);}
  near(s.forward,[0,0,-1]);near(s.up,[0,1,0]);
  for(let i=0;i<1000;i++){applyLook(s,.031,.047);step(s,new Set(['KeyE']),dt);}
  checkBasis(s);
  assert.equal(s.pitch,0);
});
test('yaw and pitch use rolled local axes; thrust follows the camera basis',()=>{
  const s=flight();advance(s,['KeyE'],1);
  const up=s.up.slice(),right=unit(cross(s.forward,s.up));
  applyLook(s,0,Math.PI/2);near(s.forward,up);
  const bodyUp=s.up.slice(),bodyRight=unit(cross(s.forward,s.up));
  near(bodyRight,right);
  for(const [key,axis] of [['KeyW',s.forward],['KeyS',mul(s.forward,-1)],['Space',bodyUp],['ShiftLeft',mul(bodyUp,-1)],['KeyD',bodyRight],['KeyA',mul(bodyRight,-1)]]){
    s.vel=[0,0,0];advance(s,[key],.1);near(unit(s.vel),axis);
  }
  const formerRight=bodyRight;
  applyLook(s,Math.PI/2,0);near(s.forward,mul(formerRight,-1));
});
test('enabling jetpack preserves look; walking ignores roll and bounds pitch',()=>{
  const s=reset();applyLook(s,0,.7);const before=lookDirection(s);
  advance(s,['KeyE'],.5);near(s.up,[0,1,0]);
  setJetpack(s,true);near(s.forward,before);
  checkBasis(s);assert.equal(s.pitch,0);
  applyLook(s,0,Math.PI);checkBasis(s);
  const beforeOff=s.forward.slice(),upBeforeOff=s.up.slice();
  setJetpack(s,false);near(s.forward,beforeOff);near(s.up,upBeforeOff);
  applyLook(s,0,10);assert.equal(s.pitch,1.54);
});
test('G and jetpack-off restore gravity alignment from a rolled orientation',()=>{
  for(const keepJet of [true,false]){
    const s=reset();s.pos=[0,200,0];setJetpack(s,true);
    advance(s,['KeyE'],1);
    if(keepJet)s.aligning=true;else setJetpack(s,false);
    advance(s,[],1);
    assert.ok(dot(s.up,unit(s.pos))>0.99999);
    assert.equal(s.aligning,false);checkBasis(s);
    assert.equal(s.jet,keepJet);
  }
});
test('manual roll cancels G alignment; rolling at full thrust keeps forward trajectory straight',()=>{
  const s=reset();s.pos=[0,250,0];setJetpack(s,true);s.aligning=true;
  const origin=s.pos.slice(),forward=s.forward.slice();
  advance(s,['KeyW','KeyE'],2);
  assert.equal(s.aligning,false);
  near(s.forward,forward);
  assert.ok(len(cross(sub(s.pos,origin),forward))<1e-6);
});
