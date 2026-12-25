import {mkdir,copyFile,cp,writeFile} from 'node:fs/promises';
await mkdir('public/assets',{recursive:true});
await cp('node_modules/@mediapipe/tasks-vision/wasm','public/assets/wasm',{recursive:true});
for(const [font,weight] of [['ibm-plex-mono',400],['orbitron',600]]) await copyFile(`node_modules/@fontsource/${font}/files/${font}-latin-${weight}-normal.woff2`,`public/assets/${font}.woff2`);
const url='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
try {const res=await fetch(url);if(!res.ok)throw Error(res.statusText);const buf=new Uint8Array(await res.arrayBuffer());if(buf.length<1000000)throw Error('Incomplete model');await writeFile('public/assets/hand.task',buf)}catch(error){console.warn('Vision assets unavailable. Retry npm run assets before using camera.',error)}