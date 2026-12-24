import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createWorld,TICK_RATE} from '../world.js';
import {len,sub} from '../simulation.js';

test('independent worlds have identical physics for identical inputs and clocks',()=>{
  let t=0;
  const worlds=[createWorld({now:()=>t}),createWorld({now:()=>t,maxPlayers:1})];
  const ids=worlds.map(w=>w.join().id);
  let seq=0;
  for(let i=0;i<120;i++){
    t+=1000/TICK_RATE;
    const message={type:'input',seq:++seq,keys:i<60?['KeyW']:['Space','KeyE'],yaw:.005,pitch:.01,toggleJet:i===60};
    const snapshots=worlds.map((w,j)=>{w.receive(ids[j],message);return w.advance();});
    assert.deepEqual(snapshots[0],snapshots[1]);
  }
  assert.equal(worlds[1].join(),null);
  const p=worlds[0].snapshot().players[0];
  assert.equal(p.jet,true);
  assert.ok(len(p.vel)>1);
  worlds[0].leave(ids[0]);
  assert.equal(worlds[0].playerCount,0);
  assert.equal(worlds[1].playerCount,1);
});

test('shared world rejects stale sequence and client transforms, clears stale movement',()=>{
  let t=0;
  const world=createWorld({now:()=>t});
  const {id}=world.join();
  const start=world.snapshot().players[0].pos;
  world.receive(id,{type:'input',seq:1,keys:['KeyW'],yaw:0,pitch:0,pos:[999,999,999]});
  world.receive(id,{type:'input',seq:1,keys:[],yaw:0,pitch:1,toggleJet:true});
  for(let i=0;i<75;i++){t+=1000/TICK_RATE;world.advance();}
  const p=world.snapshot().players[0];
  assert.equal(p.ack,1);assert.equal(p.jet,false);
  assert.ok(len(sub(p.pos,start))>1&&len(sub(p.pos,start))<8);
  assert.ok(len(p.vel)<.01);
});

test('actual browser-worker entry runs independently and answers the shared protocol',async t=>{
  // Adapt only the browser Worker messaging API to Node worker_threads.
  // The same browser entry and world module execute unchanged in this test.
  const entry=new URL('../workers/simulation-worker.js',import.meta.url).href;
  const source=`import {parentPort} from 'node:worker_threads';
    globalThis.self={postMessage:m=>parentPort.postMessage(m),onmessage:null};
    parentPort.on('message',data=>self.onmessage?.({data}));
    await import(${JSON.stringify(entry)});`;
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(source)),{type:'module'});
  t.after(()=>worker.terminate());
  const messages=[];
  let error=null;
  worker.on('message',m=>messages.push(m));
  worker.on('error',e=>error=e);
  async function until(fn){
    const deadline=Date.now()+5000;
    while(Date.now()<deadline){
      if(error)throw error;
      const value=messages.find(fn);if(value)return value;
      await new Promise(r=>setTimeout(r,10));
    }
    throw Error('Timed out waiting for worker');
  }
  const welcome=await until(m=>m.type==='welcome');
  const initial=await until(m=>m.type==='snapshot');
  assert.equal(initial.players.length,1);
  assert.equal(initial.players[0].id,welcome.id);
  worker.postMessage({type:'input',seq:1,keys:[],yaw:0,pitch:-.34,action:'pick'});
  const picked=await until(m=>m.type==='snapshot'&&m.players[0].ack===1);
  assert.equal(picked.players[0].heldObject,'CUBE-001');
  assert.equal(picked.objects[0].holder,welcome.id);
  worker.postMessage({type:'input',seq:2,keys:['Space'],yaw:0,pitch:0,toggleJet:true});
  const moved=await until(m=>m.type==='snapshot'&&m.players[0].ack===2&&m.players[0].pos[1]>initial.players[0].pos[1]+.05);
  assert.equal(moved.players[0].jet,true);
  worker.postMessage({type:'ping',t:17});
  assert.equal((await until(m=>m.type==='pong')).t,17);
  worker.postMessage({type:'input',seq:3,keys:[],yaw:0,pitch:0,reset:true});
  const reset=await until(m=>m.type==='snapshot'&&m.players[0].ack===3);
  assert.equal(reset.objects[0].holder,null);
  assert.equal(reset.players[0].heldObject,null);
  assert.deepEqual(reset.players[0].pos,initial.players[0].pos);
});
