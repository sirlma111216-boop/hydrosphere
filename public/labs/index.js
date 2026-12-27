import {html, split} from './ui.js';
import {earth, town, sun, column, salts, exchange, coast, flow, climate} from './inquiries.js';
import {tank} from './tank.js';
import {stepCards,connectCards} from './steps.js';

const lessons=[earth,town,sun,tank,column,salts,exchange,coast,flow,climate];
export function mountLab(root,{lesson,save,sound,restored}) {
  const lab=lessons[Number(lesson)-1]();
  const section=document.createElement('section');
  const find=sel=>section.querySelector(sel);
  const state={};
  const records=[];
  let observation;
  const goal=lab.goal||2;
  section.className='hydro-lab';
  section.innerHTML=`<div class="l-head"><h3>${lab.title}</h3><p>${lab.guide}</p></div>
  ${stepCards(Number(lesson))}
  ${lab.before||''}
  ${split(lab.controls,'<div data-output></div>')}
  ${lab.extra||''}
  <div class="l-record">
    <div class="l-line"><b>관찰 기록 <span data-count></span></b><button type="button" data-record>＋ 지금 결과 담기</button></div>
    <div data-observations></div><p role="status" data-tip></p>
  </div>
  <form>
    <label><b>나의 결론</b> ${lab.question}<textarea rows="3" maxlength="210" placeholder="기록한 결과를 근거로 내 생각을 써 보세요." required></textarea></label>
    <div class="l-line"><p role="status" data-sent></p><button type="submit">탐구 결과 제출</button></div>
  </form>
  ${restored?`<details><summary>이미 제출한 탐구 결과</summary><p>${html(restored)}</p></details>`:''}
  <div class="l-cite">자료 근거 · ${lab.source}</div>`;
  root.replaceChildren(section);
  for(const el of section.querySelectorAll('[data-key]')) {
    if(el.dataset.select===undefined)state[el.dataset.key]=Number(el.value);
    else if(el.ariaPressed==='true'||el.getAttribute('aria-pressed')==='true')state[el.dataset.key]=Number(el.dataset.select);
  }
  function render(){
    observation=lab.draw(state);
    find('[data-output]').innerHTML=observation.view;
    find('[data-tip]').textContent=observation.tip||'';
  }
  function list(){
    find('[data-count]').textContent=`${records.length} / ${goal}회 이상`;
    find('[data-observations]').innerHTML=records.length?records.map(({note},i)=>`<div class="l-entry">${html(note)}<button type="button" data-remove="${i}" aria-label="${i+1}번 기록 삭제">삭제</button></div>`).join(''):`<p>${lab.capture||'한 번 담은 뒤 조건을 바꿔 결과를 비교해 보세요.'}</p>`;
  }
  const listener = new AbortController();
  const options = {signal:listener.signal};
  const on=(type,fn)=>section.addEventListener(type,fn,options);
  connectCards({find,on,signal:listener.signal},Number(lesson));
  const cleanup=lab.install?.({find,on,render,state,section,signal:listener.signal});
  on('input',e=>{
    const el=e.target;
    if(el.matches('input[type=range][data-key]')){
      state[el.dataset.key]=Number(el.value);
      el.closest('label').querySelector('output').textContent=el.value+(el.dataset.unit||'');
      render();
    }
  });
  on('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(e.isTrusted)sound?.('tap');
    const {key,select,remove}=b.dataset;
    if(select!==undefined){
      state[key]=Number(select);
      section.querySelectorAll(`[data-key="${key}"]`).forEach(c=>c.setAttribute('aria-pressed',String(c===b)));
      render();
    }
    if(remove!==undefined){records.splice(+remove,1);list();find('[data-tip]').textContent=''}
    if(b.hasAttribute('data-record')){
      const {note,key,tip}=observation;
      const explain=find('[data-tip]');
      if(!note)explain.textContent=tip||'먼저 활동을 마쳐 주세요.';
      else if(records.some(r=>r.key===key))explain.textContent=lab.repeat||'이미 담은 조건이에요. 다른 조건으로 바꿔 보세요.';
      else if(records.length>=5)explain.textContent='기록은 5개까지 담아요. 필요 없는 기록을 지워 주세요.';
      else{records.push({key,note});list();explain.textContent=records.length>=goal?'비교할 준비가 됐어요. 관찰한 근거로 결론을 써 보세요.':(lab.capture||'조건을 바꿔 한 번 더 담아 보세요.')}
    }
  });
  on('submit',async e=>{
    e.preventDefault();
    const msg=find('[data-sent]');
    if(records.length<goal){msg.textContent=`먼저 서로 다른 결과를 ${goal}개 이상 담아 주세요.`;return}
    const text=find('textarea').value.trim();
    if(text.length<4){msg.textContent='생각을 한 문장으로 써 보세요.';return}
    const btn=find('button[type=submit]');
    btn.disabled=true; msg.textContent='제출 중…';
    try{
      const ok=await save(records.map(r=>r.note).join(' / ')+' ｜ '+text);
      msg.textContent=ok?'탐구 결과를 제출했어요.':'제출되지 않았어요. 연결을 확인하고 다시 시도하세요.';
      if(ok){btn.textContent='수정해서 다시 제출';sound?.('success')}
    }catch{msg.textContent='제출하지 못했어요. 다시 시도하세요.'}
    finally{btn.disabled=false}
  });
  list();render();
  return ()=>{listener.abort();cleanup?.();section.remove()};
}
