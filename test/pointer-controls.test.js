import test from 'node:test';
import assert from 'node:assert/strict';
import {bindPointerControls} from '../pointer-controls.js';

function setup(){
  const canvas=new EventTarget(),doc={pointerLockElement:null},actions=[];
  let active=true,captures=0;
  canvas.requestPointerLock=()=>{captures++;doc.pointerLockElement=canvas;};
  bindPointerControls(canvas,doc,()=>active,a=>actions.push(a));
  function send(type,button=0,buttons=0,extra={}){
    const event=new Event(type,{cancelable:true});
    Object.assign(event,{button,buttons,altKey:false,ctrlKey:false,...extra});
    canvas.dispatchEvent(event);
    return event;
  }
  return {canvas,doc,actions,send,get captures(){return captures;},disable(){active=false;}};
}

test('pointer capture does not place; secondary press and subsequent click only rotate',()=>{
  const h=setup();
  h.send('mousedown',0,1);h.send('mouseup',0);h.send('click');
  assert.equal(h.captures,1);assert.deepEqual(h.actions,[]);
  for(let i=0;i<4;i++){
    h.send('mousedown',2,2);h.send('mouseup',2);
    assert.equal(h.send('contextmenu',2).defaultPrevented,true);
    h.send('auxclick',2);h.send('click',2);
    // Even if a browser generates a primary-looking click after rotation,
    // the click handler must never commit a placement.
    h.send('click',0);
  }
  assert.deepEqual(h.actions,Array(4).fill('rotate'));
  h.send('mousedown',0,1);h.send('mouseup',0);h.send('click',0);
  assert.deepEqual(h.actions,[...Array(4).fill('rotate'),'place']);
});

test('no placement from middle mouse, button chords, modifier-clicks or inactive/unlocked input',()=>{
  const h=setup();h.doc.pointerLockElement=h.canvas;
  h.send('mousedown',1,4);h.send('mousedown',0,3);
  h.send('mousedown',0,1,{altKey:true});h.send('mousedown',0,1,{ctrlKey:true});
  h.send('mousedown',0,0);h.send('click',0);
  h.disable();h.send('mousedown',0,1);h.send('mousedown',2,2);
  h.doc.pointerLockElement=null;h.send('click',0);
  assert.deepEqual(h.actions,[]);assert.equal(h.captures,0);
});
