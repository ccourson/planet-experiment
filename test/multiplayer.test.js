import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { createGameServer } from '../server.js';
import { planets, reset, step, len, sub, unit, dot, cross } from '../simulation.js';

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=4000){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){const value=fn();if(value)return value;await sleep(20);}
  throw new Error('Timed out waiting for state');
}
async function client(url){
  const ws=new WebSocket(url);
  const c={ws,id:null,snapshot:null,pong:null,seq:0};
  ws.on('message',data=>{
    const m=JSON.parse(data);
    if(m.type==='welcome')c.id=m.id;
    if(m.type==='snapshot')c.snapshot=m;
    if(m.type==='pong')c.pong=m;
  });
  c.input=(keys=[],extra={})=>ws.send(JSON.stringify({type:'input',seq:++c.seq,keys,yaw:0,pitch:0,...extra}));
  c.player=id=>c.snapshot?.players.find(p=>p.id===id);
  await until(()=>c.id&&c.snapshot);
  return c;
}

test('radial gravity, jump, jetpack and second planet',()=>{
  const s=reset();
  step(s,new Set(['Space']),1/120);
  assert.ok(s.pos[1]>151.7);assert.equal(s.source.id,'P-01');
  const fly=reset();fly.jet=true;
  for(let i=0;i<120*12;i++)step(fly,new Set(['Space']),1/120);
  assert.ok(len(fly.pos)>planets[0].range);assert.equal(fly.source,null);
  const p=planets[1];const land=reset();
  land.pos=[p.center[0],p.center[1]+p.radius+5,p.center[2]];
  for(let i=0;i<240;i++)step(land,new Set(),1/120);
  assert.equal(land.source.id,p.id);assert.equal(land.grounded,true);
  assert.ok(Math.abs(len(sub(land.pos,p.center))-p.radius-1.7)<1e-6);
});

test('HTTP assets; two clients share authoritative movement, gravity, player IDs and disconnects',async t=>{
  const game=createGameServer();
  t.after(()=>game.close());
  game.server.listen(0,'127.0.0.1');await once(game.server,'listening');
  const port=game.server.address().port, url='ws://127.0.0.1:'+port+'/game';
  for(const path of ['/','/main.js','/style.css','/simulation.js','/playcanvas.mjs','/world.js','/objects.js','/pointer-controls.js','/deployment.js','/transport/local.js','/transport/websocket.js','/workers/simulation-worker.js']){
    const response=await fetch('http://127.0.0.1:'+port+path);
    assert.equal(response.status,200,path);await response.arrayBuffer();
  }
  assert.equal((await fetch('http://127.0.0.1:'+port+'/server.js')).status,404);
  const a=await client(url),b=await client(url);
  t.after(()=>{a.ws.terminate();b.ws.terminate();});
  await until(()=>a.snapshot.players.length===2&&b.snapshot.players.length===2);
  assert.notEqual(a.id,b.id);
  const origin=a.player(a.id).pos, other=b.player(b.id).pos;
  assert.ok(len(sub(origin,other))>2);
  // A sends movement; B observes it. A cannot supply arbitrary position.
  a.input(['KeyW'],{pos:[999999,999999,999999]});
  await until(()=>len(sub(b.player(a.id).pos,origin))>0.8);
  assert.ok(len(sub(b.player(a.id).pos,origin))<10);
  assert.ok(len(sub(b.player(b.id).pos,other))<0.01);
  assert.equal(b.player(a.id).source,'P-01');
  assert.equal(b.player(a.id).gravity,9.81);
  a.input(['Space'],{toggleJet:true});
  await until(()=>b.player(a.id).jet&&len(b.player(a.id).vel)>2);
  // Fly sideways to separate body orientation from planetary radial up.
  const frozenUp=b.player(a.id).up.slice();
  for(let i=0;i<10;i++){a.input(['KeyD']);await sleep(100);}
  await until(()=>dot(unit(b.player(a.id).pos),frozenUp)<.999);
  assert.ok(len(sub(b.player(a.id).up,frozenUp))<1e-8);
  a.input([],{alignGravity:true});
  await until(()=>b.player(a.id).ack===a.seq&&!b.player(a.id).aligning&&dot(unit(b.player(a.id).pos),b.player(a.id).up)>.999);
  assert.equal(b.player(a.id).jet,true);
  assert.ok(len(sub(b.player(a.id).up,frozenUp))>.01);
  // The other browser receives the same server-owned roll basis.
  const preRoll=b.player(a.id).up.slice(), preForward=b.player(a.id).forward.slice();
  for(let i=0;i<6;i++){a.input(['KeyE']);await sleep(100);}
  a.input([]);
  await until(()=>b.player(a.id).ack===a.seq&&dot(b.player(a.id).up,preRoll)<.85);
  const rolled=b.player(a.id);
  assert.ok(len(sub(rolled.forward,preForward))<1e-8);
  assert.ok(Math.abs(dot(rolled.up,rolled.forward))<1e-8);
  await until(()=>a.player(a.id).ack===a.seq);
  assert.ok(len(sub(a.player(a.id).up,rolled.up))<1e-7);
  a.input([],{reset:true});
  await until(()=>b.player(a.id).ack===a.seq&&b.player(a.id).grounded&&!b.player(a.id).jet);
  assert.ok(len(sub(b.player(a.id).pos,origin))<.01);
  assert.equal(a.snapshot.tickRate,30);
  a.ws.send(JSON.stringify({type:'ping',t:123}));await until(()=>a.pong?.t===123);
  b.ws.close();await until(()=>a.snapshot.players.length===1);
});

test('two WebSocket clients observe the same pickup, transfer, placement and disconnect release',async t=>{
  const game=createGameServer();
  t.after(()=>game.close());
  game.server.listen(0,'127.0.0.1');await once(game.server,'listening');
  const url='ws://127.0.0.1:'+game.server.address().port+'/game';
  const a=await client(url),b=await client(url);
  t.after(()=>{a.ws.terminate();b.ws.terminate();});
  const id='CUBE-001';
  const cube=c=>c.snapshot?.objects.find(o=>o.id===id);
  const aim=(c,pos,action)=>{
    const p=c.player(c.id),dir=unit(sub(pos,p.pos)),right=unit(cross(p.forward,p.up));
    c.input([],{yaw:Math.atan2(-dot(dir,right),dot(dir,p.forward)),
      pitch:Math.asin(Math.max(-1,Math.min(1,dot(dir,p.up))))-p.pitch,action});
  };
  await until(()=>a.snapshot.players.length===2&&b.snapshot.players.length===2);
  aim(a,cube(a).pos,'pick');
  await until(()=>cube(a).holder===a.id&&cube(b).holder===a.id);
  aim(b,cube(b).pos,'pick');
  await until(()=>b.player(b.id).ack===b.seq);
  assert.equal(cube(b).holder,a.id);
  assert.equal(b.player(b.id).heldObject,null);
  aim(a,[4,150,1],'place');
  await until(()=>cube(a).state==='placed'&&cube(b).state==='placed');
  assert.deepEqual(cube(a).pos,cube(b).pos);
  aim(b,cube(b).pos,'pick');
  await until(()=>cube(a).holder===b.id&&cube(b).holder===b.id);
  b.ws.close();
  await until(()=>a.snapshot.players.length===1&&cube(a).holder===null);
  assert.equal(a.snapshot.objects.length,6);
  assert.ok(['free','resting'].includes(cube(a).state));
});
