import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trend} from '../public/labs/trend.js';

const trace=(index,samples)=>({index,depth:1+2*index,color:'#103f63',samples});
const paths=graph=>Array.from(graph.matchAll(/<path [^>]*vector-effect="non-scaling-stroke"[^>]* d="([^"]*)"/g),m=>m[1]);

test('4차시 수온 그래프가 13분간의 네 센서와 순간 최댓값을 유지한다',()=>{
  const lines=[0,1,2,3].map(i=>trace(i,Array.from({length:1561},(_,j)=>[j/2,j===333?28+i:20+i])));
  const graph=trend(lines,780);
  assert.match(graph,/경과 시간 13:00/);
  assert.equal(paths(graph).length,4);
  for(const [i,line] of lines.entries()){
    assert.ok(graph.includes(`${line.depth} cm 최저 ${20+i}.0 ℃, 최고 ${28+i}.0 ℃, 현재 ${20+i}.0 ℃`));
    assert.equal(line.samples.length,1561);
  }
  for(const path of paths(graph)){
    assert.equal(path.match(/M/g).length,1);
    assert.ok(path.match(/[ML]/g).length<=1200);
  }
});

test('끊김과 수신 지연 구간은 선으로 잇지 않고 오래된 값은 현재 수온에서 제외한다',()=>{
  const graph=trend([trace(0,[[0,20],[1,21],[2,null],[3,22],[4,23],[10,24],[11,25]])],15);
  assert.equal(paths(graph)[0].match(/M/g).length,3);
  assert.match(graph,/현재 —/);
});
