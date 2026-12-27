import { lessons } from '../public/lessons.js'
export const lifetime = 1000 * 3600 * 24
export const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('')
const between=(n,max)=>Number.isInteger(n)&&n>=0&&n<max
const err=(error,status=400)=>({error,status})
export function dispatch(room, input, now=Date.now()){
  if(!input || typeof input!=='object') return err('잘못된 요청이에요.')
  const {op,code,token,lesson,name,step,mode,field,value}=input
  if(room && now>=room.expires)return err('이 클래스는 만료되었어요.',op==='create'?409:404)
  let auth=token, teacher=false, member=null, changed=false
  if(op==='create'){
    if(room) return err('다른 코드로 다시 시도해 주세요.',409)
    if(typeof lesson!=='number'||!between(lesson-1,lessons.length))return err('차시를 선택해 주세요.')
    teacher=true
    auth=crypto.randomUUID()
    room={code,admin:auth,lesson,expires:now+lifetime,step:0,free:mode==='free',locked:false,closed:false,started:now,students:[]}
    changed=true
  }else if(!room)return err('클래스를 찾지 못했어요. 코드를 확인해 주세요.',404)
  else if(op==='join'){
    if(room.closed||room.locked) return err('지금은 입장할 수 없어요. 선생님께 알려 주세요.',409)
    if(typeof name!=='string'||!/^[가-힣a-zA-Z0-9]{1,10}$/u.test(name))return err('별명은 한글, 영어, 숫자로 1~10자까지 써 주세요.')
    if(room.students.some(s=>s.name.toLowerCase()===name.toLowerCase()))return err('이미 사용 중인 별명이에요. 다른 별명을 골라 주세요.',409)
    if(room.students.length>=60)return err('정원 60명을 초과했어요.',409)
    auth=crypto.randomUUID()
    member={id:crypto.randomUUID(),key:auth,name,step:room.step,poll:null,concept:0,lab:'',score:null,plays:0,answers:[],note:'',seen:now}
    room.students.push(member)
    changed=true
  }else{
    teacher=typeof auth==='string'&&room.admin===auth
    member=room.students.find(s=>s.key===auth)
    if(!teacher&&!member)return err('참여 정보가 만료되었어요. 다시 입장해 주세요.',403)
    if(op==='manage'&&teacher){
      if(room.closed)return err('종료한 클래스예요.',409)
      if(field==='advance'&&between(step,5)){
        room.step=step;room.started=now
      }else if(['free','locked','closed'].includes(field)&&typeof value==='boolean') room[field]=value
      else if(field==='remove')room.students=room.students.filter(s=>s.id!==value)
      else return err('잘못된 수업 설정이에요.')
      changed=true
    }else if(op==='record'&&member){
      if(room.closed)return err('수업이 끝났어요.',409)
      const spec=lessons[room.lesson-1]
      let target={poll:0,concept:1,lab:2,score:3,answer:4,note:4,step:value}[field]
      if(!room.free && target!==room.step)return err('선생님이 수업 단계를 바꿨어요. 화면을 확인하세요.',409)
      if(field==='step'&&between(value,5))member.step=value
      else if(field==='poll'&&between(value,spec.predictions.length)&&member.poll===null) member.poll=value
      else if(field==='concept'&&between(value,spec.concepts.length+1))member.concept=Math.max(member.concept,value)
      else if(field==='lab'&&typeof value==='string'&&value.length<=1200)member.lab=value.trim()
      else if(field==='score'&&between(value,100000)){
        member.score=Math.max(value,member.score||0);member.plays++
      }else if(field==='answer'&&input.index===member.answers.length&&between(value,spec.questions[input.index]?.choices.length))member.answers.push(value)
      else if(field==='note'&&typeof value==='string'&&value.length<=300)member.note=value.trim()
      else return err('이미 저장했거나 유효하지 않은 기록이에요.',409)
      member.step=target
      changed=true
    }else if(op!=='sync')return err('권한이 없어요.',403)
    if(member && !room.closed)member.seen=now
  }
  const {students,admin,...shared}=room
  const clean=({key,...s})=>s
  const board=students.filter(s=>s.score!==null).sort((a,b)=>b.score-a.score).map(({name,score})=>({name,score}))
  const result={...shared,now,count:students.length,board,
    ...(teacher?{teacher:true,students:students.map(clean)}:{me:clean(member)}),
    ...(['create','join'].includes(op)?{token:auth}:{})}
  return {room,result,changed}
}
export const send=(b,s=200)=>Response.json(b,{status:s,headers:{'Cache-Control':'no-store'}})
export async function api(req, run){
  const url=new URL(req.url)
  if(url.pathname!=='/api/room'||req.method!=='POST')return send({error:'잘못된 요청입니다.'},404)
  if(!req.headers.get('content-type')?.startsWith('application/json')||req.headers.get('Sec-Fetch-Site')==='cross-site')return send({error:'이 사이트에서 요청해 주세요.'},403)
  if(Number(req.headers.get('content-length'))>8192)return send({error:'내용이 너무 길어요.'},413)
  let payload
  try{const raw=await req.text();if(raw.length>6000)throw 0;payload=JSON.parse(raw)}catch{return send({error:'입력을 확인해 주세요.'},400)}
  if(!['create','join','sync','manage','record'].includes(payload?.op))return send({error:'알 수 없는 요청이에요.'},400)
  if(payload.op==='create')payload.code=roomCode()
  if(typeof payload.code!=='string'||!/^[A-HJ-NP-Z2-9]{6}$/.test(payload.code))return send({error:'여섯 자리 코드를 확인해 주세요.'},400)
  return run(payload)
}
