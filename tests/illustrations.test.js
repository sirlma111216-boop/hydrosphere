import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {lessons} from '../public/lessons.js'
import {conceptAlts} from '../public/concept-alts.js'
import {evidence,sceneDescriptions} from '../public/figures.js'
const check=f=>{
 const bytes=readFileSync('public/art/'+f+'.webp')
 assert.equal(bytes.subarray(8,12).toString(),'WEBP',f)
 assert.ok(bytes.length>1500)
}
test('도입과 개념, 탐구, 게임, 정리 삽화가 준비되어 있다',()=>{
 assert.equal(lessons.length,10)
 assert.equal(readdirSync('public/art/labs').filter(f=>f.endsWith('.webp')).length,30)
 for(const l of lessons){
  const id=l.id
  check(id); check('games/'+id)
  assert.equal(l.concepts.length,4)
  assert.equal(l.questions.length,3)
  l.concepts.forEach((c,i)=>{
   check('concepts/'+id+'-'+(i+1))
   check('questions/'+id+'-'+i)
   assert.ok(conceptAlts[id-1][i] && sceneDescriptions[id-1][i])
  })
  l.questions.forEach((q,i)=>{
   assert.ok(q.source && q.why && q.choices[q.correct])
   assert.equal(q.choices.length,5)
   assert.ok(!evidence(id,i+1).includes('undefined'))
  })
 }
})
