import {clamp,control,meter,held,sprite} from './ui.js'

function gauge(name,icon) {
  return `<div class="hy-gauge"><div class="hy-readout">${sprite(icon)}<div>${name}<strong></strong></div><span></span></div>
    <div class="hy-track"><div></div><i></i></div></div>`
}
function setGauge(el,current,target,range,max,unit,min=0) {
  const scale=x=>100*(x-min)/(max-min)
  const ok=Math.abs(current-target)<=range
  el.classList.toggle('hy-ready',ok)
  el.querySelector('strong').textContent=current.toFixed(1)+' '+unit
  el.querySelector('span').textContent=`목표 ${target-range}~${target+range} ${unit}`
  const zone=el.querySelector('.hy-track div')
  zone.style.left=scale(target-range)+'%'
  zone.style.width=200*range/(max-min)+'%'
  el.querySelector('i').style.left=clamp(0,scale(current),100)+'%'
  return ok
}
const lampT=(lamp,fan)=>18+lamp*2-fan*.5
const layerT=fan=>1+fan

export function windLab({board,on,keys,sound,award,rng,$}) {
  const buttons=(name,kind)=>`<div class="hy-switch"><strong>${name} <b></b></strong>
    <div>${control('−',kind+'-')}${control('＋',kind+'+')}</div></div>`
  board.innerHTML=meter('두 목표를 동시에 유지','')+`
    <div class="hy-instruments">
      ${gauge('표층 수온','buoy')}${gauge('혼합층 두께','drop')}
      <div class="hy-hold"><div></div></div>
    </div>
    <div class="hy-switches">${buttons('전등','lamp')}${buttons('바람','wind')}</div>
    <div class="hy-hint">전등 ← → · 바람 ↓ ↑ · 수조 모형</div>`
  const heat=$('.hy-gauge'), depth=$('.hy-gauge + .hy-gauge')
  const controls=board.querySelectorAll('.hy-switch b')
  const bar=$('.hy-hold div')
  let lamp=2, wind=2, temp=lampT(lamp,wind), layer=layerT(wind), tgtT, tgtL, hold=0, done=0
  function task(){
    const goalWind=(wind+1+Math.floor(5*rng()))%6
    const goalLamp=(lamp+1+Math.floor(5*rng()))%6
    tgtT=Math.round(lampT(goalLamp,goalWind))
    tgtL=layerT(goalWind)
    $('.hy-guide span').textContent='성공 '+done+'회'
    hold=0
  }
  function adjust(key) {
    const n=key.endsWith('+') ? 1:-1
    if(key.startsWith('lamp')) lamp=clamp(0,lamp+n,5)
    else wind=clamp(0,wind+n,5)
    paintControls()
  }
  function paintControls() {
    controls[0].textContent=lamp+'단'
    controls[1].textContent=wind+'단'
    for(const btn of board.querySelectorAll('button')) {
      const k=btn.dataset.key
      const value=k.startsWith('lamp')?lamp:wind
      btn.setAttribute('aria-label',(k.startsWith('lamp')?'전등 ':'바람 ')+(k.endsWith('+')?'강하게':'약하게'))
      btn.disabled=value===(k.endsWith('+')?5:0)
    }
  }
  on(board,'click',event=>{
    const button=event.target.closest('button')
    if(!button) return
    adjust(button.dataset.key)
    sound('tap')
  })
  keys((code,event)=>{
    const key={ArrowRight:'lamp+',ArrowLeft:'lamp-',ArrowUp:'wind+',ArrowDown:'wind-'}[code]
    if(!key) return false
    if(!event.repeat) {adjust(key);sound('tap')}
    return true
  })
  paintControls()
  task()
  return {tick(t,dt){
    temp+=(lampT(lamp,wind)-temp)*dt*3.5
    layer+=(layerT(wind)-layer)*dt*4
    const a=setGauge(heat,temp,tgtT,1,30,'℃',14)
    const b=setGauge(depth,layer,tgtL,.5,7,'cm')
    hold=a&&b?hold+dt:0
    bar.style.width=Math.min(hold*100,100)+'%'
    if(hold>=1) {
      done++
      award(250,'조율 완료','success')
      task()
    }
  },report:()=>`수조 목표 ${done}회 달성`}
}

const weather=[
  ['강한 소나기',-1.32],['강물 유입',-.92],['약한 비',-.6],
  ['약한 증발',.56],['활발한 증발',1.16],['매우 강한 증발',1.47]
]
export function salinity({board,keys,on,rng,award,$}) {
  board.innerHTML=meter('목표 유지','')+`
    <div class="hy-instruments">
      <div class="hy-weather"><b></b><span></span></div>
      ${gauge('표층 염분','drop')}
      <div class="hy-hold"><div></div></div>
      <div class="hy-forecast"></div>
    </div>
    <div class="hy-bal-buttons">${control('← 담수 추가','left')}${control('물 증발 →','right')}</div>
    <div class="hy-hint">길게 눌러 조절 · ← → · 변화 속도를 키운 모형</div>`
  const g=$('.hy-gauge'), desc=$('.hy-weather b'), timer=$('.hy-weather span')
  const forecast=$('.hy-forecast'), fill=$('.hy-hold div')
  const left=$('[data-key=left]'),right=$('[data-key=right]')
  let wet=false,dry=false, salt=34, index=0, elapsed=0, seconds=0, target=34, active=false
  const schedule=Array.from({length:12},(_,i)=>({
    state:weather[Math.floor(rng()*6)],
    target:i<3 ? 34:Math.floor(rng()*5)+31
  }))
  const adjustWet=bool=>{ wet=bool;left.classList.toggle('hy-down',bool) }
  const adjustDry=bool=>{ dry=bool;right.classList.toggle('hy-down',bool) }
  held(left,on,adjustWet)
  held(right,on,adjustDry)
  function key(bool){
    return code=>{
      if(code==='ArrowLeft') adjustWet(bool)
      else if(code==='ArrowRight') adjustDry(bool)
      else return false
      return true
    }
  }
  keys(key(true),key(false))
  function announce() {
    const {state,target:tgt}=schedule[index]
    target=tgt
    desc.textContent=state[0]+(state[1]<0?'　↙ 염분 하락':'　↗ 염분 상승')
    const next=schedule[index+1]
    forecast.textContent=next?`다음  ${next.state[0]} · ${next.target} psu 부근`:'마지막 구간이에요!'
  }
  announce()
  return {tick(t,dt){
    const phase=Math.floor(t/5)
    if(phase!==index) {
      index=phase
      announce()
    }
    const [_,force]=schedule[index].state
    salt=clamp(25,salt+dt*(force+3.8*(Number(dry)-Number(wet))),40)
    const ok=setGauge(g,salt,target,1,40,'psu',25)
    if(ok) {
      elapsed+=dt
      if(elapsed>=1) {
        elapsed-=1
        seconds++
        award(55,null)
        active=true
      }
    } else {
      elapsed=0
      if(active) {award(0,null);active=false}
    }
    $('.hy-guide span').textContent=seconds+'초 성공'
    fill.style.width=100*elapsed+'%'
    timer.textContent=Math.ceil(5-t%5)+'초'
  },report:()=>`염분 목표 ${seconds}초 유지`}
}
