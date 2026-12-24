// Assemble a self-contained static directory for GitHub Pages or any HTTP host.
import {cp,mkdir,rm,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url),dist=new URL('dist/',root);
await rm(dist,{recursive:true,force:true});
await mkdir(dist,{recursive:true});
for(const name of ['index.html','style.css','main.js','simulation.js','world.js','objects.js','pointer-controls.js','transport','workers']){
  await cp(new URL(name,root),new URL(name,dist),{recursive:true});
}
await cp(new URL('node_modules/playcanvas/build/playcanvas.mjs',root),new URL('playcanvas.mjs',dist));
await cp(new URL('node_modules/playcanvas/LICENSE',root),new URL('PLAYCANVAS-LICENSE.txt',dist));
await writeFile(new URL('deployment.js',dist),'export const MULTIPLAYER_AVAILABLE=false;\n');
await writeFile(new URL('.nojekyll',dist),'');
console.log('Static demo built in dist/ — serve that directory with any HTTP server.');
