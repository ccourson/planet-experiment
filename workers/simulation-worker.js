// Browser-only authoritative simulation. This worker is private to one tab.
import {createWorld,PHYSICS_RATE} from '../world.js';
const world=createWorld({maxPlayers:1});
const welcome=world.join();
self.onmessage=({data})=>{
  const reply=world.receive(welcome.id,data);
  if(reply)self.postMessage(reply);
};
self.postMessage(welcome);
self.postMessage(world.snapshot());
setInterval(()=>{
  const snapshot=world.advance();
  if(snapshot)self.postMessage(snapshot);
},1000/PHYSICS_RATE);
