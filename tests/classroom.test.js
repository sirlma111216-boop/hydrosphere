import test from 'node:test'
import assert from 'node:assert/strict'
import {api, dispatch, lifetime, roomCode, send} from '../server/room.js'
import {lessons} from '../public/lessons.js'

const createdAt=Date.UTC(2026,8,1,9)
const code='T9KLA2'
const codePattern=/^[A-HJ-NP-Z2-9]{6}$/

// Exercise the common class logic with a controlled clock. Successful responses
// are copied, just as they would be when serialized over HTTP.
function classroom(lesson=1, mode='guided') {
  let room, now=createdAt
  function call(input, expected=200) {
    const before=expected===200 ? null : structuredClone(room)
    const out=dispatch(room,{code,...input},now)
    assert.equal(out.status??200,expected,out.error)
    if(expected!==200) {
      assert.ok(out.error)
      assert.deepEqual(room,before,'A rejected request changed class state')
      return
    }
    room=out.room
    assert.equal(out.changed,input.op!=='sync')
    return structuredClone(out.result)
  }
  const initial=call({op:'create',lesson,mode})
  const teacher=initial.token
  return {
    initial,teacher,call,
    after:ms=>{now+=ms},
    join:(name,status)=>call({op:'join',name},status),
    sync:(token,status)=>call({op:'sync',token},status),
    advance:(step,status)=>call({op:'manage',field:'advance',token:teacher,step},status),
    manage:(field,value,status)=>call({op:'manage',token:teacher,field,value},status),
    record:(token,field,value,status,index)=>call({op:'record',token,field,value,index},status)
  }
}

test('개설할 때 차시와 중복 코드를 검증하고 만료 시각을 설정한다',()=>{
  for(let i=0;i<100;i++) assert.match(roomCode(),codePattern)
  for(const lesson of [null,undefined,'1',0,-1,1.5,lessons.length+1,{},{toString:false},[]]) {
    assert.equal(dispatch(null,{op:'create',lesson,code}).status,400)
  }
  const c=classroom()
  assert.equal(c.initial.code,code)
  assert.equal(c.initial.teacher,true)
  assert.equal(c.initial.free,false)
  assert.equal(c.initial.step,0)
  assert.equal(c.initial.count,0)
  assert.equal(c.initial.expires-createdAt,lifetime)
  assert.equal(lifetime,24*60*60*1000)
  c.call({op:'create',lesson:2},409)
  c.after(lifetime-1)
  assert.equal(c.sync(c.teacher).lesson,1)
  c.after(1)
  c.sync(c.teacher,404)
  c.join('뒤늦은참여',404)
  c.call({op:'create',lesson:2},409)
  // 저장소에서 지난 수업의 데이터가 제거된 뒤에만 같은 코드를 다시 사용한다.
  const next=dispatch(null,{op:'create',code,lesson:2},createdAt+lifetime)
  const replacement=next.result
  assert.notEqual(replacement.token,c.teacher)
  assert.equal(replacement.count,0)
  assert.equal(dispatch(next.room,{op:'sync',token:c.teacher},createdAt+lifetime).status,403)
})

test('학생 별명은 1~10자이며 중복을 허용하지 않고 60명까지만 받는다',()=>{
  const c=classroom()
  for(const name of ['',null,[],1,'가 나','바다!', '12345678901']) c.join(name,400)
  const first=c.join('Marine9')
  c.join('mARINE9',409)
  const second=c.join('가나다라마바사아자차')
  assert.notEqual(first.token,second.token)
  assert.notEqual(first.me.id,second.me.id)
  for(let i=2;i<60;i++) c.join('탐험가'+i)
  c.join('수평선',409)
  assert.equal(c.sync(c.teacher).count,60)
  c.manage('remove',first.me.id)
  c.sync(first.token,403)
  const again=c.join('Marine9')
  assert.notEqual(again.token,first.token)
  assert.equal(again.count,60)
})

test('교사만 학급을 관리하며 학생 응답에는 다른 학생의 기록과 인증값이 없다',()=>{
  const c=classroom(1,'free')
  const a=c.join('푸른돛'), b=c.join('해류')
  c.sync(undefined,403)
  c.sync('없음',403)
  c.call({op:'manage',token:a.token,field:'locked',value:true},403)
  c.record(c.teacher,'score',80,403)
  c.record(a.token,'lab','나의 실험 기록')
  c.record(a.token,'note','나의 정리')
  c.record(a.token,'score',120)
  const other=c.sync(b.token)
  assert.equal(other.me.id,b.me.id)
  assert.deepEqual(other.board,[{name:'푸른돛',score:120}])
  for(const field of ['students','teacher','token','admin']) assert.ok(!(field in other))
  const serialized=JSON.stringify(other)
  for(const text of [a.token,b.token,c.teacher,a.me.id,'나의 실험 기록','나의 정리']) {
    assert.ok(!serialized.includes(text))
  }
  const teacher=c.sync(c.teacher)
  assert.equal(teacher.students.find(s=>s.id===a.me.id).note,'나의 정리')
  assert.equal(teacher.teacher,true)
  assert.ok(!('me' in teacher))
  for(const secret of [a.token,b.token,c.teacher]) assert.ok(!JSON.stringify(teacher).includes(secret))
  c.after(20000)
  assert.equal(c.sync(b.token).me.seen,createdAt+20000)
})

test('교사 진행 모드에서는 현재 단계만 기록하고 자유 모드에서는 각자 이동한다',()=>{
  const c=classroom(), a=c.join('봄').token
  c.advance(-1,400)
  c.advance(5,400)
  c.advance('2',400)
  c.manage('free','false',400)
  c.record(a,'step',3,409)
  c.record(a,'concept',1,409)
  c.record(a,'lab','측정',409)
  c.record(a,'score',1,409)
  c.record(a,'answer',0,409,0)
  c.record(a,'note','기록',409)
  c.after(1000)
  assert.equal(c.advance(2).started,createdAt+1000)
  const b=c.join('여름')
  assert.equal(b.me.step,2)
  assert.equal(c.sync(a).step,2)
  assert.equal(c.record(a,'lab','  확인  ').me.lab,'확인')
  c.manage('free',true)
  assert.equal(c.record(a,'step',4).me.step,4)
  assert.equal(c.sync(b.token).me.step,2)
  c.record(a,'step',5,409)
  c.manage('free',false)
  c.record(a,'note','이전 단계에서 작성',409)
})

test('입장 잠금은 기존 학생을 유지하며 종료 뒤에는 읽기만 가능하다',()=>{
  const c=classroom()
  const a=c.join('바람').token
  c.manage('locked',true)
  c.join('바다',409)
  c.record(a,'poll',0)
  c.manage('locked',false)
  c.join('바다')
  c.manage('closed',true)
  c.join('파도',409)
  c.record(a,'step',0,409)
  c.manage('closed',false,409)
  c.advance(3,409)
  assert.equal(c.sync(a).me.poll,0)
  assert.equal(c.sync(c.teacher).closed,true)
})

test('게임은 0점도 표시하고 재도전 횟수와 최고점만 순위에 반영한다',()=>{
  const c=classroom()
  const [a,b,d]=['갈매기','산호','수달'].map(name=>c.join(name).token)
  c.join('돌고래')
  c.advance(3)
  for(const score of [-1,1.3,'500',null,100000]) c.record(a,'score',score,409)
  c.record(a,'score',900)
  c.record(a,'score',700)
  c.record(b,'score',99999)
  c.record(d,'score',0)
  const r=c.sync(a)
  assert.equal(r.me.plays,2)
  assert.equal(r.me.score,900)
  assert.deepEqual(r.board,[{name:'산호',score:99999},{name:'갈매기',score:900},{name:'수달',score:0}])
})

test('10차시 모두 단계별 제출 범위와 문항의 순서를 확인한다',()=>{
  assert.equal(lessons.length,10)
  for(const lesson of lessons) {
    const c=classroom(lesson.id), student=c.join('탐구').token
    const submit=(...args)=>c.record(student,...args)
    submit('poll',lesson.predictions.length,409)
    submit('poll',0)
    submit('poll',1,409)
    c.advance(1)
    submit('concept',lesson.concepts.length+1,409)
    submit('concept',lesson.concepts.length)
    assert.equal(submit('concept',1).me.concept,lesson.concepts.length)
    c.advance(2)
    submit('lab','기'.repeat(1201),409)
    submit('lab','기'.repeat(1200))
    c.advance(3)
    submit('score',1234)
    c.advance(4)
    submit('answer',0,409,1)
    for(const [i,question] of lesson.questions.entries()) {
      submit('answer',question.choices.length,409,i)
      submit('answer',question.correct,200,i)
      submit('answer',question.correct,409,i)
    }
    submit('answer',0,409,lesson.questions.length)
    submit('note','물'.repeat(301),409)
    submit('note','물'.repeat(300))
    const saved=c.sync(c.teacher).students[0]
    assert.deepEqual(saved.answers,lesson.questions.map(q=>q.correct))
    assert.equal(saved.note.length,300)
    assert.equal(saved.lab.length,1200)
  }
})

function request(body,headers={},method='POST',path='/api/room') {
  return new Request('https://class.example'+path,{
    method, headers:{'Content-Type':'application/json; charset=utf-8',...headers},
    body:method==='POST' ? (typeof body==='string'?body:JSON.stringify(body)) : undefined
  })
}

test('HTTP 요청 검증에서 잘못된 경로·형식·코드·과도한 크기를 거부한다',async()=>{
  const payload={op:'join',code,name:'학생'}
  for(const [req,status] of [
    [request(payload,{},'GET'),404],
    [request(payload,{},'POST','/api/missing'),404],
    [request(payload,{'Content-Type':'text/plain'}),403],
    [request(payload,{'Sec-Fetch-Site':'cross-site'}),403],
    [request(payload,{'Content-Length':'8193'}),413],
    [request({...payload,name:'a'.repeat(6001)}),400],
    [request('{'),400],
    [request(null),400],
    [request({op:'unknown',code}),400],
    [request({...payload,code:'123'}),400],
    [request({...payload,code:'A0IO1B'}),400]
  ]) {
    const res=await api(req,()=>assert.fail('Malformed request reached the class handler'))
    assert.equal(res.status,status)
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.ok((await res.json()).error)
  }
})

test('HTTP 개설·참여·조회 흐름에서 서버가 코드를 만들고 방을 구별한다',async()=>{
  const rooms=new Map()
  async function post(payload) {
    const res=await api(request(payload),data=>{
      const out=dispatch(rooms.get(data.code),data)
      if(out.error)return send({error:out.error},out.status)
      rooms.set(data.code,out.room)
      return send(out.result)
    })
    assert.equal(res.headers.get('Cache-Control'),'no-store')
    assert.match(res.headers.get('Content-Type'),/application\/json/)
    return {body:await res.json(),status:res.status}
  }
  const {body:a}=await post({op:'create',code:'ignored',lesson:1})
  const {body:b}=await post({op:'create',lesson:10})
  assert.match(a.code,codePattern)
  assert.match(b.code,codePattern)
  const {body:s}=await post({op:'join',code:a.code,name:'동해'})
  assert.equal(s.count,1)
  assert.equal((await post({op:'sync',code:b.code,token:s.token})).status,403)
  assert.equal((await post({op:'sync',code:b.code,token:b.token})).body.count,0)
  assert.equal((await post({op:'sync',code:a.code,token:a.token})).body.count,1)
})
