import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const html=readFileSync('index.html','utf8');
const moduleSource=html.split('<script type="module">')[1].split('</script>')[0];
test('inline application module parses',()=>{
  const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:moduleSource,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});
// Exercise the same pure classifier as the page without WebGL or camera permission.
const source=moduleSource.slice(moduleSource.indexOf('const distance='),moduleSource.indexOf('function lost()'));
const classify=Function('pref','palmRatio',source+';return classify')({pinch:.25},1);
function fixture(fingers){
  const pt=(x,y)=>({x,y,z:0});
  const p=[pt(.5,.75),pt(.4,.69),pt(.33,.64),pt(.29,.58),pt(.24,.57)];
  for(let i=0;i<4;i++){
    const x=.35+i*.10;
    p.push(pt(x,.5),pt(x,.39),pt(x,fingers[i]?.31:.49),pt(x,fingers[i]?.23:.58));
  }
  return p;
}
for(const [description,n,pose] of [['palm',4,0],['peace',2,4],['fist',0,5],['point',1,6]])test(description,()=>{
  const points=fixture(Array.from({length:n},()=>true));
  assert.equal(classify(points,false).pose,pose);
  assert.equal(classify(points.map(({x,y,z})=>({x:1-.6*x,y:y*.6,z})),false).pose,pose);
});
test('pinch entry, hysteresis and release',()=>{
  const p=fixture([1,1,1,1]);p[4]={...p[8]};assert.equal(classify(p,false).pose,1);
  p[4].x+=.09;assert.equal(classify(p,true).pose,1);assert.equal(classify(p,false).pose,0);
  p[4].x+=.06;assert.equal(classify(p,true).pose,0);
});
test('thumb above a folded palm',()=>{
  const p=fixture([]);p[4]={x:.30,y:.27,z:0};assert.equal(classify(p,false).pose,7);
});
