import {lessons} from './lessons.js'
import {conceptAlts} from './concept-alts.js'
import {sceneDescriptions,evidence} from './figures.js'
import {icons} from './vendor/icons.js'
import {mountGame,gameNames} from './play/index.js'
import {mountLab} from './labs/index.js'
import {sound,toggleAudio,music,isAudible} from './sound.js'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], main=$('#main'), pop=$('#pop')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function icon(name,size=19){
 const lines=icons[name]||[]
 return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${lines.map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([key,v])=>key+'="'+v+'"').join(' ')}/ >`.replace('/ >','/>')).join('')}</svg>`
}
const read=(k,def=null)=>{try{return JSON.parse(localStorage.getItem('ocean:'+k))??def}catch{return def}}
function put(k,v){try{localStorage.setItem('ocean:'+k,JSON.stringify(v))}catch{toast('이 기기에서는 기록을 보관할 수 없어요.')}}
const names=['도입','개념 탐사','탐구 활동','게임','정리'], syms=['Lightbulb','BookOpen','FlaskConical','Gamepad2','NotebookPen'], mins=[5,12,13,10,5]
const themes=['전체','수권과 수자원','해수의 수온','해수의 염분','해양의 순환']
const theme=id=>id<3?1:id<6?2:id<9?3:4, number=n=>String(n).padStart(2,'0')
const steps=i=>`${names[i]} · ${mins[i]}분`
const btn=(data,t,cls='solid')=>`<button type="button" class="${cls}" data-action="${data}">${t}</button>`
const blank=()=>({poll:null,concept:0,answers:[],lab:'',note:'',score:null,plays:0,step:0})
let page='home',filter=0,lesson,stage=0,card=0,question=0,record=blank(),room,auth,clean,toastId,liveTimer,epoch=0,pending=false,participantView=false
const gameMode=()=>page==='arcade'
const nav=()=>gameMode()||page==='games'?'games':page==='notes'?'notes':'home'
function toast(t){$('#snack').textContent=t;$('#snack').classList.add('shown');clearTimeout(toastId);toastId=setTimeout(()=>$('#snack').classList.remove('shown'),3300)}
function modal(title,inside){pop.innerHTML=`<div class="row spread"><h2>${esc(title)}</h2><button data-action="dismiss" class="round" aria-label="창 닫기">${icon('X')}</button></div>${inside}`;if(!pop.open)pop.showModal()}
function stop(){if(clean)clean();clean=null;music(false)}
function top(){window.scrollTo({top:0,behavior:'instant'});main.focus({preventScroll:true})}
const inRoom=()=>room&&auth
function header(){
 const audioName=isAudible()?'소리 끄기':'소리 켜기'
 $('#header').innerHTML=`<div class="wrap mast"><button class="logo" data-action="home"><img src="/art/boat.webp" alt="">바다탐사대</button>
 ${inRoom()?`<div class="session"><b>${room.code}</b> <span>${room.teacher?'교사':esc(room.me.name)}</span> <small id="network">연결됨</small></div>`:`<nav>${[['home','수업 탐색','Compass'],['games','게임 센터','Gamepad2'],['notes','탐사 노트','NotebookText']].map(([route,title,svg])=>btn(route,icon(svg)+title,nav()===route?'selected':'')).join('')}</nav>`}
 <div class="actions"><button type="button" class="round" data-action="audio" aria-label="${audioName}" title="${audioName}">${icon(isAudible()?'Volume2':'VolumeX',21)}</button>${inRoom()?btn('leave',room.teacher?'나가기':'교실 나가기','outline'):btn('create',icon('GraduationCap',21)+'교사 모드','teach')}</div></div>`
}
function reset(){
 stop();clearTimeout(liveTimer);epoch++;room=auth=null;participantView=false;pending=false;pop.close()
}
function home(view='home',keep=false){
 if(new URLSearchParams(location.search).get('stage')==='lab'&&!new URLSearchParams(location.search).has('join'))history.replaceState({},'','/')
 reset();page=view;if(!keep)filter=0;header()
 const gaming=view==='games'
 if(view==='notes'){notebook();top();return}
 const recents=read('rooms',[]).filter(x=>x.expires>Date.now())
 main.innerHTML=`${gaming?`<div class="miniHero"><div class="wrap"><small>바다탐사대 &nbsp; / &nbsp; 자유 도전</small><h1>게임 센터</h1><p>한 판에 60초! 연습한 뒤 클래스에서 친구들과 기록을 겨뤄 보세요.</p></div></div>`:`<div class="hero"><div class="wrap heroContent">
 <div class="eyebrow">${icon('BookOpen',17)} 중학교 과학 3 <i></i> Ⅲ단원</div>
 <h1>수권과 해수의 순환</h1>
 <p>실험과 게임으로 지구의 물과 바다를 탐사해 봐요!</p>
 <form id="codeForm"><label>${icon('Users',22)}<input id="code" aria-label="클래스 코드" maxlength="6" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="클래스 코드 6자리" autocapitalize="characters"></label><button class="sun">수업 참여 ${icon('ArrowRight',20)}</button></form>
 <button data-action="browse" class="solo">코드 없이 혼자 학습하기 ${icon('ChevronDown',16)}</button>
 </div></div>`}
 <div class="wrap catalog" id="catalog">
 ${recents.length&&!gaming?`<div class="rejoin">${icon('Radio')} 최근 수업 ${recents.slice(0,3).map(x=>btn('resume:'+x.code,`${x.id}차시 · ${x.code} ${x.teacher?'교사':'학생'}로 복귀`,'resetBtn')).join('')}</div>`:''}
 <div class="row spread sectionTop"><h2>${gaming?'도전할 게임':'차시별 탐사'} <span>10</span></h2>
 <div class="filters">${themes.map((v,i)=>btn('filter:'+i,v,i===filter?'on':'')).join('')}</div></div>
 <div class="grid" id="grid"></div></div>
 <footer><div class="wrap row spread"><div>바다탐사대 &nbsp; · &nbsp; 중학교 과학 3</div>${btn('guide','수업 안내 및 자료 출처 '+icon('ChevronRight',15),'resetBtn')}</div></footer>`
 drawGrid();if(!keep)top()
}
function drawGrid(){
 const gaming=page==='games'
 $$('.filters button').forEach((b,i)=>b.classList.toggle('on',i===filter))
 $('#grid').innerHTML=lessons.filter(l=>!filter||theme(l.id)===filter).map(l=>{
  const r=read('solo'+l.id,blank()), done=r.answers.length===l.questions.length
  return `<button data-action="${gaming?'arcade':'learn'}:${l.id}" class="tile">
   <div class="scene"><img src="/art/${gaming?'games/':''}${l.id}.webp" alt=""><span class="num">${gaming?icon('Gamepad2',17):''}${number(l.id)}${gaming?'':'차시'}</span>${done&&!gaming?`<span class="finished">${icon('Check',15)} 완료</span>`:''}</div>
   <div class="tileText"><div class="tiny">${gaming?l.title:themes[theme(l.id)]}</div><h3>${gaming?gameNames[l.id-1]:l.title}</h3>
   <div class="row spread tileBottom"><span>${icon('Clock3',16)} ${gaming?'60초':'45분'}</span><span>${icon(gaming?'Trophy':'Gamepad2',17)} ${gaming?(r.score??0)+'점':gameNames[l.id-1]}</span><span class="circleGo">${icon('ChevronRight',18)}</span></div></div>
  </button>`
 }).join('')
}
function guide(){
 modal('수업 안내 및 자료 출처',`<div class="prose"><h3>한 차시 45분</h3><p>${mins.map((m,i)=>steps(i)).join(' → ')}</p>
 <p>교사 모드에서 차시를 고르고 코드를 공유하세요. 학생은 코드와 별명만으로 참여해요. 함께 진행할 때는 교사가 수업 단계를 선택하고, 자유 진행에서는 각자 단계를 이동할 수 있어요.</p>
 <p>반별로 클래스를 따로 열어 주세요. 수업 기록은 개설 24시간 뒤에 삭제되므로 그 전에 CSV로 내려받으세요. 개인 학습 기록은 이 기기에만 남아요.</p>
 <h3>실험과 데이터</h3><p>4차시는 모형과 직접 측정 중 선택할 수 있어요. 센서 연결은 블루투스를 지원하는 HTTPS 환경에서 사용하세요. 8차시는 국립수산과학원 관측 자료를 사용해요. 표지와 차시 삽화는 학습을 돕는 창작 그림입니다.</p>
 ${lessons.map(l=>`<details><summary>${l.id}차시 · ${l.title}</summary>${l.references.map(s=>`<p>${esc(s)}</p>`).join('')}</details>`).join('')}</div>`)
}
function notebook(){
 const logs=lessons.map(l=>({l,r:read('solo'+l.id)})).filter(({r})=>r)
 main.innerHTML=`<div class="miniHero"><div class="wrap"><small>이 기기에 기록한 개인 학습</small><h1>탐사 노트</h1><p>정리 완료 ${logs.filter(({l,r})=>r.answers.length===l.questions.length).length} / 10차시</p></div></div>
 <div class="narrow">${logs.length?logs.map(({l,r})=>`<section class="box log"><div class="row spread"><h2>${number(l.id)} &nbsp; ${l.title}</h2>${btn('learn:'+l.id,'이어 보기 '+icon('ArrowRight'),'outline')}</div>
 <p>개념 ${r.concept}/${l.concepts.length} &nbsp; · &nbsp; 게임 ${r.score??0}점 &nbsp; · &nbsp; 정리 ${r.answers.length}문제 중 ${mark(l,r)}문제 정답</p>
 ${r.lab?`<h4>탐구 결과</h4><blockquote>${esc(r.lab)}</blockquote>`:''}${r.note?`<h4>한 줄 정리</h4><p>${esc(r.note)}</p>`:''}
 <details><summary>핵심 개념 다시 보기</summary>${summary(l)}</details></section>`).join('')+btn('clear','개인 기록 비우기','outline'):`<section class="box empty"><img src="/art/boat.webp" alt=""><h2>첫 번째 탐사를 떠나 볼까요?</h2><p>혼자 학습한 내용과 최고 점수가 여기에 쌓여요.</p>${btn('home','수업 탐색 '+icon('ArrowRight'))}</section>`}</div>`
}
const mark=(l,r)=>r.answers.reduce((n,v,i)=>n+Number(v===l.questions[i].correct),0)
const summary=l=>`<img class="summaryArt" src="/art/${l.id}.webp" alt=""><ol class="points">${l.summary.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`
let draft


async function rpc(body){
 const resp=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(9500)})
 const data=await resp.json()
 if(!resp.ok)throw Object.assign(Error(data.error||'다시 시도해 주세요.'),{status:resp.status})
 return data
}
function join(raw){
 const code=String(raw||'').trim().toUpperCase()
 modal('수업 참여',`<form id="joinForm" class="form">
 <label>클래스 코드<input name="code" maxlength="6" value="${esc(code)}" required autocomplete="off" placeholder="6자리 코드" pattern="[a-zA-Z0-9]{6}"></label>
 <label>탐사대 별명<input name="name" placeholder="예) 고래07" maxlength="10" required autocomplete="off" pattern="[가-힣a-zA-Z0-9]{1,10}"></label>
 <p>실명 대신 별명을 사용해 주세요. 반 친구에게는 게임 순위와 별명이, 선생님에게는 답안과 탐구 기록도 보여요. 기록은 개설 후 24시간 동안 보관해요.</p><p class="error" role="alert"></p>
 <button class="solid">교실 입장 ${icon('ArrowRight')}</button></form>`)
 pop.querySelector(code.length===6?'[name="name"]':'input').focus()
}
function createRoom(){
 modal('클래스 만들기',`<form id="makeForm" class="form">
 <label>오늘의 수업<select name="lesson">${lessons.map(l=>`<option value="${l.id}">${number(l.id)}차시 · ${l.title}</option>`).join('')}</select></label>
 <div class="pick"><label><input name="mode" type="radio" value="sync" checked><span>함께 진행<small>선생님이 선택한 단계로 모두 이동해요.</small></span></label>
 <label><input name="mode" type="radio" value="free"><span>자유 진행<small>각자 다섯 단계를 자유롭게 오가요.</small></span></label></div>
 <p>클래스당 최대 60명, 개설 후 24시간 동안 유지됩니다. 교사 권한은 이 브라우저에 저장돼요. 공용 기기에서는 종료 후 기록을 지워 주세요.</p>
 <p class="error" role="alert"></p><button class="solid">${icon('School')} 클래스 열기</button></form>${btn('guide','운영 안내와 자료 출처 보기','resetBtn') }`)
}
function forget(code){put('rooms',read('rooms',[]).filter(s=>s.code!==code));put('key:'+code,null)}
async function enter(data){
 reset()
 const {code,lesson:id,expires,teacher,token}=data
 auth={code,token:token||read('key:'+code)};room=data
 put('key:'+code,auth.token)
 put('rooms',[{code,expires,id,teacher:!!teacher},...read('rooms',[]).filter(x=>x.code!==code&&x.expires>Date.now())])
 lesson=lessons[id-1];page='study';record=data.me||blank()
 stage=room.free&&!teacher?record.step:room.step
 if(location.search)history.replaceState({},'','/')
 render();tick(epoch)
}
async function resume(code){
 try{const data=await rpc({op:'sync',token:read('key:'+code),code});enter(data)}
 catch(e){if([403,404].includes(e.status)){forget(code);home()}toast(e.status?e.message:'연결을 확인해 주세요.')}
}
async function tick(key){
 if(key!==epoch||!auth)return
 if(!pending&&!room.closed&&!document.hidden){
   try{
    const update=await rpc({...auth,op:'sync'})
    if(key!==epoch)return
    if(!pending&&(!room.now||update.now>=room.now)){
      const follow=!update.free&&update.step!==stage
      const rerender=room.free!==update.free||room.closed!==update.closed||follow
      room=update
      if(room.me)record=room.me
      if(follow)stage=room.step
      if(rerender){pop.close();render();toast(room.closed?'수업을 마쳤어요.':'선생님이 수업 진행을 변경했어요.')}
      else refresh()
    }
    if($('#network'))$('#network').textContent='연결됨'
   }catch(e){
    if(key!==epoch)return
    if([403,404].includes(e.status)){forget(auth.code);home();toast(e.message);return}
    if($('#network'))$('#network').textContent='재연결 중'
   }
 }
 if(key===epoch&&auth&&!room.closed)liveTimer=setTimeout(()=>tick(key),room.teacher?2400:4000)
}
async function manage(field,value){
 if(!room?.teacher||pending)return
 const key=epoch
 pending=true
 try{
 const update=await rpc({...auth,op:'manage',field,value,step:value})
 if(key!==epoch)return
 room=update;stage=room.step;pop.close();render()
 }catch(e){toast(e.status?e.message:'수업 설정을 보내지 못했어요.')}finally{pending=false}
}
let queue=Promise.resolve()
function save(field,value,index){
 const key=epoch
 queue=queue.then(async()=>{
 if(epoch!==key)return false
 if(!auth||room.teacher){
   if(field==='answer')record.answers[index]=value
   else if(field==='score'){record.score=Math.max(value,record.score??0);record.plays++}
   else if(field==='concept')record.concept=Math.max(record.concept,value)
   else record[field]=value
   if(!auth)put('solo'+lesson.id,record)
   return true
 }
 pending=true
 try{
   const updated=await rpc({...auth,op:'record',field,value,index})
   if(epoch!==key)return false
   room=updated;record=updated.me
   return true
 }catch(e){toast(e.status?e.message:'저장하지 못했어요. 연결을 확인하고 다시 시도하세요.');return false}
 finally{pending=false}
 }).catch(()=>false)
 return queue
}
function learn(id,arcade,initialStage){
 reset();page=arcade?'arcade':'study';lesson=lessons[id-1]
 record=read('solo'+id,blank());stage=arcade?3:(initialStage??record.step)
 render()
}
async function move(next){
 if(room?.teacher)return manage('advance',next)
 if(room&&!room.free){toast('선생님이 다음 단계를 열 때까지 기다려 주세요.');return}
 if(await save('step',next)){stage=next;render()}
}
function render(){
 stop();header();top()
 if(room?.teacher&&!participantView){dashboard();return}
 if(room?.closed&&!room.teacher){
   main.innerHTML=`<div class="narrow"><section class="box empty"><img src="/art/boat.webp" alt=""><h2>오늘의 탐사를 마쳤어요!</h2><p>${esc(record.name)} · 게임 ${record.score??0}점 · 정리 ${mark(lesson,record)}문제 정답</p>${summary(lesson)}${btn('leave','나가기')}</section></div>`;return
 }
 card=Math.max(0,Math.min(record.concept-1,lesson.concepts.length-1));question=Math.min(record.answers.length,lesson.questions.length)
 const free=!room||room.free||room.teacher, gm=gameMode()
 main.innerHTML=`<div class="study wrap"><div class="row spread lessonTitle"><div class="row">
 ${room?.teacher?btn('dashboard',icon('ArrowLeft')+' 교사 화면','outline'):room?'':btn(gm?'games':'home',icon('ArrowLeft')+(gm?' 게임 센터':' 차시 목록'),'back')}
 <span class="teal">${number(lesson.id)}차시</span><b>${lesson.title}</b></div><span class="duration">${icon('Clock3',16)} ${gm?'60초':steps(stage)}</span></div>
 ${gm?'':`<div class="steps">${names.map((v,i)=>`<button class="${i===stage?'active':''}" data-action="move:${i}" ${!free&&i!==stage?'disabled':''}>${icon(syms[i])}<span>${v}</span></button>`).join('')}</div>`}
 ${room?.teacher?'<p class="tip">수업 시연 중입니다. 교사의 응답은 집계되지 않습니다. 단계 선택 시 함께 진행 중인 학생도 이동합니다.</p>':''}
 <div class="bodyStage" id="work"></div>
 ${gm?'':`<div class="bottom row spread">${stage&&free?btn('move:'+(stage-1),icon('ChevronLeft')+' 이전 단계','outline'):'<span></span>'}
 ${!free?'<span class="tip">선생님이 다음 단계를 열면 자동으로 이동해요.</span>':stage<4?btn('move:'+(stage+1),names[stage+1]+'로 '+icon('ArrowRight')):btn(room?'dashboard':'notes',room?'교사 화면':'탐사 노트 보기')}</div>`}</div>`
 const work=$('#work')
 if(stage===0)opening()
 if(stage===1)explain()
 if(stage===2){
  const rev=epoch
  clean=mountLab(work,{lesson:lesson.id,save:s=>rev===epoch?save('lab',s):Promise.resolve(false),sound,restored:record.lab})
 }
 if(stage===3){
   work.innerHTML='<div class="arena"><div id="play"></div><aside id="board" class="box"></aside></div>'
   const rev=epoch
   clean=mountGame($('#play'),{lesson:lesson.id,seed:room?.code||'solo'+lesson.id,sound,onScore:async n=>{
    if(epoch!==rev||stage!==3)return
    if(await save('score',n))refresh()
    else if($('#board'))$('#board').innerHTML=`<p>기록 전송을 확인해 주세요.</p>${btn('retryScore:'+n,'다시 전송')}`
   }})
   music(true);refresh()
 }
 if(stage===4){draft=record.note;recap()}
}
function opening(){
 const l=lesson
 $('#work').innerHTML=`<section class="box splitTop"><div class="cover"><img src="/art/questions/${l.id}-0.webp" alt="${esc(sceneDescriptions[l.id-1][0])}"><div><strong>오늘의 목표</strong><p>${esc(l.goal)}</p></div></div>
 <div class="lessonCopy"><div class="tag">먼저 예상해 봐요</div><h2>${l.hook}</h2><p>${l.intro}</p>
 <div class="choices">${l.predictions.map((t,i)=>`<button type="button" class="${record.poll===i?'chosen':''}" data-action="poll:${i}" ${record.poll!==null?'disabled':''}><span>${i+1}</span>${esc(t)}</button>`).join('')}</div>
 ${record.poll!==null?`<div class="reveal"><b>함께 살펴봐요</b><p>${esc(l.reveal)}</p></div>`:''}</div></section>`
}
function explain(){
 const l=lesson,c=l.concepts[card]
 $('#work').innerHTML=`<section class="box explain"><div class="row spread"><div class="tag">개념 현미경 &nbsp; ${card+1} / ${l.concepts.length}</div><div class="dots">${l.concepts.map((x,i)=>btn('card:'+i,i+1,i===card?'on':'')).join('')}</div></div>
 <div class="conceptLayout"><img class="conceptArt" src="/art/concepts/${l.id}-${card+1}.webp" alt="${esc(conceptAlts[l.id-1][card])}"><div><h2>${esc(c.title)}</h2><p class="lead">${esc(c.body)}</p></div></div>
 <div class="two"><div class="example"><h3>${icon('Binoculars')} 주변에서 찾기</h3><p>${esc(c.example)}</p></div>
 <div class="analogy"><h3>${icon('Lightbulb')} 이렇게 생각해 봐요</h3><p>${esc(c.analogy)}</p></div></div>
 <details class="ask"><summary>${esc(c.check)} <strong>답 확인 ${icon('ChevronDown',16)}</strong></summary><p>${esc(c.answer)}</p></details>
 <div class="row spread">${card?btn('card:'+(card-1),'이전 개념','outline'):'<span></span>'}${card<l.concepts.length-1?btn('card:'+(card+1),'다음 개념 '+icon('ChevronRight')):'<span class="tag">마지막 개념이에요</span>'}</div></section>`
 if(record.concept<card+1)save('concept',card+1)
}
function recap(){
 const l=lesson,r=record,q=l.questions[question],done=r.answers.length===l.questions.length,v=r.answers[question]
 $('#work').innerHTML=`<div class="recap"><section class="box"><div class="tag">${icon('NotebookText')} 과학 노트</div>${summary(l)}
 <label class="one">내 말로 한 줄 정리<textarea maxlength="300" placeholder="오늘 새로 알게 된 점을 적어 보세요.">${esc(draft??r.note)}</textarea></label>
 ${btn('note',r.note?'수정 저장':'한 줄 저장','outline')}<details><summary>참고 자료</summary>${l.references.map(s=>`<p>${esc(s)}</p>`).join('')}</details>
 </section><section class="box test"><div class="row spread"><div class="tag">개념 확인</div><div class="dots">${l.questions.map((_,i)=>`<button data-action="q:${i}" class="${i===question?'on':''}" ${i>r.answers.length?'disabled':''}>${i+1}</button>`).join('')}</div></div>
 ${q?`<div class="pictureQ"><img src="/art/questions/${l.id}-${question+1}.webp" alt="${esc(sceneDescriptions[l.id-1][question+1])}"><h3>${esc(q.q)}</h3></div>${evidence(l.id,question+1)}<div class="choices">${q.choices.map((t,i)=>`<button type="button" data-action="answer:${i}" ${v!=null?'disabled':''} class="${v==null?'':i===q.correct?'chosen':i===v?'wrong':''}"><span>${i+1}</span>${esc(t)}</button>`).join('')}</div>
 ${v!=null?`<div class="reveal"><b>${v===q.correct?'정답이에요!':'정답은 '+(q.correct+1)+'번이에요.'}</b><p>${esc(q.why)}</p><small>문항 바탕 · ${esc(q.source)}</small></div>
 ${btn('q:'+(question+1),question===l.questions.length-1?'결과 보기':'다음 문제 '+icon('ChevronRight'))}`:''}`:done?`<div class="empty"><img src="/art/buoy.webp" alt=""><h2>${mark(l,r)} / ${l.questions.length}문제 정답</h2><p>위 번호를 눌러 해설을 다시 읽어 보세요.</p>${!room?btn('retry','문제 다시 풀기','outline'):''}</div>`:''}
 </section></div>`
}


document.addEventListener('input',e=>{if(e.target.matches('.one textarea'))draft=e.target.value})
const invite=()=>location.origin+'/?join='+room.code
function dashboard(){
 const l=lesson
 main.innerHTML=`<div class="wrap dashboard">
 <div class="row spread dashTitle"><h2>${number(l.id)}차시 &nbsp; ${l.title}</h2>
 <div class="row">${btn('export',icon('Download')+' 기록 CSV','outline')}${room.closed?btn('leave','수업 목록'):btn('end','수업 종료','danger')}</div></div>
 <div class="dashGrid"><aside class="box qr"><small>클래스 코드</small><strong>${room.code}</strong><canvas id="qr"></canvas>
 ${btn('share',icon('Copy')+' 참여 링크 복사','outline')}${!room.closed?btn('lock',icon(room.locked?'Unlock':'Lock')+(room.locked?' 입장 다시 열기':' 추가 입장 막기'),'resetBtn'):''}</aside>
 <section class="box rowStack"><div class="row spread"><h3>${room.closed?'종료된 클래스':room.free?'자유 진행':'함께 진행'}</h3>
 ${room.closed?'':btn('mode',room.free?'함께 진행으로 전환':'자유 진행으로 전환','outline')}</div>
 <div class="row spread"><h2>${names[room.step]}</h2><strong id="timer"></strong></div>
 <div class="steps">${names.map((s,i)=>`<button data-action="teach:${i}" class="${i===room.step?'active':''}" ${room.closed?'disabled':''}><span>${s}</span> ${mins[i]}분</button>`).join('')}</div>
 <p class="tip">${room.free?'학생들은 각자 단계를 선택합니다.':'단계를 누르면 참여한 학생 화면도 함께 이동합니다.'} ${room.closed?'':'남은 시간은 권장 시간입니다.'}</p>
 <div class="row spread">${room.closed?'':btn('preview',icon('MonitorPlay')+' 수업 시연','outline')+(room.step<4?btn('teach:'+(room.step+1),'다음 단계 '+icon('ArrowRight')):'')}</div></section>
 </div><details class="box"><summary>교사용 발문과 수업 안내</summary><p>${esc(l.teacher)}</p><p>수업은 개설 24시간 뒤에 자동 삭제됩니다. 반별 기록은 미리 저장해 주세요.</p></details>
 <div class="dashStats"><section class="box" id="poll"></section><section class="box" id="testStats"></section><aside class="box" id="board"></aside></div>
 <section class="box"><div class="row spread"><h3 id="rosterTitle"></h3><small>별명을 누르면 개별 기록을 볼 수 있어요.</small></div><div class="overflow" id="roster"></div></section></div>`
 import('./vendor/qr.js').then(({default:qr})=>{if($('#qr'))qr.toCanvas($('#qr'),invite(),{width:150,margin:1})}).catch(()=>toast('QR 대신 참여 링크나 코드를 사용하세요.'))
 refresh()
}
function refresh(){
 if($('#board')){
 const board=room?.board||[]
 $('#board').innerHTML=`<h3>${icon('Trophy',22)} ${room?'클래스 순위':'내 최고 기록'}</h3>`+(room?(board.length?`<ol class="leaders">${board.map((p,i)=>`<li class="${p.name===record.name?'mine':''}"><b>${board.findIndex(b=>b.score===p.score)+1}</b> ${esc(p.name)}<strong>${p.score.toLocaleString()}점</strong></li>`).join('')}</ol>`:'<p>첫 기록을 기다리고 있어요.</p>'):`<strong class="myScore">${(record.score??0).toLocaleString()}점</strong><p>${record.plays}판 도전</p><p class="tip">클래스에 참여하면 친구들과 같은 조건으로 순위를 겨룰 수 있어요.</p>`)
 }
 if(!$('#roster')||!room?.teacher)return
 const a=room.students
 const bar=(v,n,t)=>`<div class="metric"><div class="row spread"><span>${esc(t)}</span><b>${v}/${n}</b></div><progress value="${v}" max="${n||1}"></progress></div>`
 $('#poll').innerHTML='<h3>도입 예상</h3>'+lesson.predictions.map((s,i)=>bar(a.filter(x=>x.poll===i).length,a.length,s)).join('')
 $('#testStats').innerHTML='<h3>문항별 정답률</h3>'+lesson.questions.map((q,i)=>{
 const n=a.filter(s=>s.answers.length>i).length,v=a.filter(s=>s.answers[i]===q.correct).length
 return bar(v,n,(i+1)+'번 · '+(n?Math.round(v/n*100)+'%':'제출 전'))
 }).join('')
 $('#rosterTitle').textContent='참여 '+a.length+'명 · 탐구 제출 '+a.filter(s=>s.lab).length+'명'
 $('#roster').innerHTML=a.length?`<table><thead><tr><th>별명</th><th>현재 단계</th><th>개념</th><th>탐구</th><th>게임 최고</th><th>정리 정답</th><th>한 줄</th></tr></thead>
 <tbody>${a.map(s=>`<tr><td>${btn('inspect:'+s.id,esc(s.name),'resetBtn')}</td><td>${room.now-s.seen>30000?'접속 대기':names[room.free?s.step:room.step]}</td><td>${s.concept}/${lesson.concepts.length}</td><td>${s.lab?'제출':'–'}</td><td>${s.score??'–'}</td><td>${s.answers.length?mark(lesson,s)+'/'+s.answers.length:'–'}</td><td>${s.note?'제출':'–'}</td></tr>`).join('')}</tbody></table>`:'<p class="tip">화면의 QR 코드나 여섯 자리 코드로 학생을 초대하세요.</p>'
 clock()
}
function clock(){
 if(!$('#timer')||!room)return
 const n=Math.max(0,mins[room.step]*60-Math.floor((Date.now()-room.started)/1000))
 $('#timer').textContent=room.closed?'종료':number(Math.floor(n/60))+':'+number(n%60)
}
setInterval(clock,1000)
function inspect(id){
 const a=room.students.find(x=>x.id===id)
 if(!a)return
 modal(a.name+'의 탐사 기록',`<div class="prose"><h3>예상</h3><p>${esc(lesson.predictions[a.poll]||'미응답')}</p><h3>탐구 활동</h3><blockquote>${esc(a.lab||'미제출')}</blockquote><h3>한 줄 정리</h3><p>${esc(a.note||'미제출')}</p><h3>정리 문항</h3>${a.answers.map((x,i)=>`<p>${i+1}번 · ${esc(lesson.questions[i].choices[x])} (${x===lesson.questions[i].correct?'정답':'오답'})</p>`).join('')||'미응답'}</div>${room.closed?'':btn('remove:'+id,'수업에서 내보내기','danger')}`)
}
function report(){
 const head=['차시','별명','도입 예상','개념 카드','탐구 기록','게임 횟수','게임 최고점',...lesson.questions.map((q,i)=>(i+1)+'번 응답'),'정답 수','한 줄 정리']
 const rows=room.students.map(s=>[lesson.title,s.name,lesson.predictions[s.poll]||'',s.concept,s.lab,s.plays,s.score??'',...lesson.questions.map((_,i)=>s.answers[i]!=null?s.answers[i]+1:''),mark(lesson,s),s.note])
 const field=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const blob=new Blob(['\uFEFF'+[head,...rows].map(r=>r.map(field).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`바다탐사대_${lesson.id}차시_${room.code}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000)
}
document.addEventListener('submit',async e=>{
 if(!['codeForm','joinForm','makeForm'].includes(e.target.id))return
 e.preventDefault()
 if(e.target.id==='codeForm'){
 const code=$('#code').value.toUpperCase().trim()
 if(code&&read('key:'+code))return resume(code)
 return join(code)
 }
 const data=Object.fromEntries(new FormData(e.target))
 const submit=e.target.querySelector('button')
 submit.disabled=true
 try{
  const response=await rpc(data.lesson?{op:'create',lesson:Number(data.lesson),mode:data.mode}:{op:'join',code:data.code.toUpperCase(),name:data.name.trim()})
  enter(response)
 }catch(err){e.target.querySelector('.error').textContent=err.status?err.message:'서버에 연결할 수 없어요. 잠시 후 다시 시도하세요.'}
 finally{submit.disabled=false}
})
document.addEventListener('click',async e=>{
 const el=e.target.closest('button[data-action]');if(!el||el.closest('.hydro-lab,#play'))return
 const [act,x]=el.dataset.action.split(':'),i=Number(x)
 if(act==='audio'){toggleAudio();header();return}
 if(act!=='answer')sound('tap')
 switch(act){
 case 'home':case 'games':case 'notes':case 'leave':
  if(inRoom()&&!room.closed){modal('교실에서 나갈까요?',`<p>이 기기에서 최근 수업을 눌러 다시 들어올 수 있어요. 다른 사람의 수업은 계속돼요.</p>${btn('exit','나가기')}`);break}
  if(inRoom())forget(room.code)
  home(act==='leave'?'home':act);break
 case 'exit':history.replaceState({},'','/');home();break
 case 'resume':resume(x);break
 case 'dismiss':pop.close();break
 case 'create':createRoom();break
 case 'guide':guide();break
 case 'browse':$('#catalog').scrollIntoView({behavior:'smooth'});break
 case 'filter':filter=i;drawGrid();break
 case 'learn':case 'arcade':learn(i,act==='arcade');break
 case 'move':move(i);break
 case 'card':card=i;explain();if($('.explain').getBoundingClientRect().top<0)$('#work').scrollIntoView();break
 case 'poll':el.disabled=true;if(await save('poll',i))opening();else el.disabled=false;break
 case 'q':question=i;recap();if(innerWidth<780)$('.test').scrollIntoView();break
 case 'note':if(await save('note',$('.one textarea').value.trim())){el.textContent=record.note?'수정 저장':'한 줄 저장';toast('한 줄 정리를 저장했어요.')}break
 case 'retryScore':if(await save('score',i))refresh();break
 case 'answer':{
  const t=lesson.questions[question],j=question
  el.disabled=true
  if(await save('answer',i,j)){sound(t.correct===i?'success':'fail');recap()}else el.disabled=false
  break
 }
 case 'retry':if(!room){record.answers=[];put('solo'+lesson.id,record);question=0;recap()}break
 case 'clear':modal('개인 기록을 비울까요?',`<p>이 기기의 개인 학습 기록과 게임 점수가 지워져요. 클래스 기록은 유지돼요.</p>${btn('clearNow','개인 기록 비우기','danger')}`);break
 case 'clearNow':lessons.forEach(l=>put('solo'+l.id,null));home('notes');break
 case 'dashboard':participantView=false;render();break
 case 'preview':participantView=true;render();break
 case 'export':report();break
 case 'mode':manage('free',!room.free);break
 case 'lock':manage('locked',!room.locked);break
 case 'teach':manage('advance',i);break
 case 'inspect':inspect(x);break
 case 'share':try{await navigator.clipboard.writeText(invite());toast('참여 링크를 복사했어요.')}catch{modal('참여 링크',`<p>${esc(invite())}</p>`)}break
 case 'end':modal('수업을 종료할까요?',`<p>종료 후에는 답안을 받거나 수업을 다시 열 수 없어요. 개설 후 24시간까지 CSV로 기록을 저장할 수 있어요.</p>${btn('closeClass','종료하기','danger')}`);break
 case 'closeClass':manage('closed',true);break
 case 'remove':modal('학생을 내보낼까요?',`<p>해당 학생의 수업 기록도 삭제됩니다.</p>${btn('removeNow:'+x,'내보내기','danger')}`);break
 case 'removeNow':manage('remove',x);break
 }
})
const params=new URL(location.href).searchParams
const entry=params.get('join')?.toUpperCase()
const labId=Number(params.get('lesson'))
if(!entry&&params.get('stage')==='lab'&&Number.isInteger(labId)&&lessons[labId-1]){
 learn(labId,false,2)
}else{
 home()
 if(entry&&/^[A-Z0-9]{6}$/.test(entry))read('key:'+entry)?resume(entry):join(entry)
}
