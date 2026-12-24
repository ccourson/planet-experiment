// Keep gameplay commands on button-down, never on the later click event.
// Some pointer-lock/context-menu paths also emit a click after a right press.
export function bindPointerControls(canvas,doc,isActive,action){
  const primary=e=>e.button===0&&!e.altKey&&!e.ctrlKey;
  canvas.addEventListener('click',e=>{
    // Click is only for acquiring pointer lock, never for placing anything.
    if(!isActive()||doc.pointerLockElement===canvas||!primary(e))return;
    try{const p=canvas.requestPointerLock();p?.catch(()=>{});}catch{}
  });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('mousedown',e=>{
    if(!isActive()||doc.pointerLockElement!==canvas)return;
    if(e.button===2){e.preventDefault();action('rotate');return;}
    // Require an unmodified, exclusive physical primary-button press.
    if(primary(e)&&e.buttons===1){e.preventDefault();action('place');}
  });
}
