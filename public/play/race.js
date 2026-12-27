import {sprite,control,meter,place,clamp,held} from './ui.js'

function item(box,kind,text='',cls='') {
  const el=document.createElement('div')
  el.className='hy-item '+cls
  el.innerHTML=sprite(kind)+(text?'<span>'+text+'</span>':'')
  box.append(el)
  return el
}

export function catchWater({board,on,keys,rng,shuffle,award,$}) {
  board.innerHTML=meter('담수 표본 수집','소금은 피하기')+`
    <div class="hy-field hy-stream">
      ${[1,2,3,4].map(n=>`<button type="button" aria-label="${n}번째 물길" data-lane="${n-1}"><span>${n}</span></button>`).join('')}
    </div>
    <div class="hy-hint">물길 누르기 · ← → · 숫자 1~4</div>`
  const field=$('.hy-field'), player=item(field,'boat','','hy-vessel')
  const lanes=[...field.querySelectorAll('button')]
  const pos=i=>12.5+25*i
  let lane=1, x=pos(lane), next=0, drops=[], count=0, hits=0
  function change(i){
    lane=clamp(0,i,3)
    lanes.forEach((button,n)=>button.classList.toggle('hy-aim',n===lane))
  }
  on(field,'click',event=>{
    const btn=event.target.closest('button')
    if(btn) change(Number(btn.dataset.lane))
  })
  keys(code=>{
    if(code==='ArrowRight') change(lane+1)
    else if(code==='ArrowLeft') change(lane-1)
    else if(/^Digit[1-4]$/.test(code)) change(Number(code.slice(-1))-1)
    else return false
    return true
  })
  change(1)
  return {tick(t,dt){
    x+=clamp(-dt*161,pos(lane)-x,dt*161)
    place(player,x,82)
    if(t>=next) {
      const order=shuffle([0,1,2,3])
      const r=rng()
      const [name,kind,pts]=r<.1?['강물','drop',250]:r<.42?['지하수','drop',140]:['빙하','ice',100]
      const speed=32+t*.52
      function spawn(i,kind,text,value) {
        const el=item(field,kind,text,value<0?'hy-hazard':'')
        place(el,pos(i),0)
        drops.push({el,i,y:0,speed,value})
      }
      spawn(order[0],kind,name,pts)
      spawn(order[1],'salt','소금',-50)
      if(t>=16) spawn(order[2],'salt','소금',-50)
      next+=Math.max(.72,1.45-.014*next)
    }
    drops=drops.filter(d=>{
      const before=d.y
      d.y+=d.speed*dt
      if(before<82 && d.y>=82 && Math.abs(x-pos(d.i))<11) {
        if(d.value>0) count++
        else hits++
        award(d.value,d.value>0 ? '' : '소금!')
        d.el.remove()
        return false
      }
      if(d.y>114) {d.el.remove();return false}
      place(d.el,pos(d.i),d.y)
      return true
    })
  },report:()=>`표본 ${count}개 · 소금 충돌 ${hits}회`}
}

export function snapshot({board,on,keys,rng,award,$}) {
  board.innerHTML=meter('목표 수온','')+`
    <div class="hy-latitudes hy-field"><div class="hy-zones"></div>
      <div class="hy-reticle">${sprite('buoy')}</div></div>
    ${control('지금 촬영하기　⦿','snap','hy-prime')}
    <div class="hy-hint">화면 누르기 또는 스페이스바 · 북반구 모형 수온</div>`
  const reticle=$('.hy-reticle'), zones=$('.hy-zones')
  const labels=['고위도 75°N','중위도 50°N','중위도 35°N','저위도 10°N']
  const temps=[[4,16,24,28],[-1,5,14,26]]
  let target=-1, y=48, angle=0, cooldown=0, count=0, perfect=0, change=false, season=0
  function challenge() {
    target=(target+1+Math.floor(rng()*(target<0?4:3)))%4
    season=Math.floor(count/3)%2
    zones.innerHTML=labels.map((label,i)=>`<div><span>${label}</span><b>${temps[season][i]} ℃</b></div>`).join('')
    $('.hy-guide strong').textContent=`${season?'겨울':'여름'} · ${temps[season][target]} ℃ 촬영`
    $('.hy-guide span').textContent='정중앙 '+perfect+'회'
  }
  function shoot() {
    if(cooldown>0) return
    const diff=Math.abs((target+.5)*25-y)
    const index=clamp(0,Math.floor(y/25),3)
    zones.children[index].classList.add(index===target?'hy-yes':'hy-no')
    if(index===target) {
      if(diff<=3) perfect++
      count++
      change=true
      award(diff<=3?200:Math.round(135-5*diff),diff<=3?'정중앙!':'성공')
    } else {
      change=false
      award(-25,'빗나감')
    }
    cooldown=.58
  }
  on($('.hy-btn'),'click',shoot)
  on($('.hy-field'),'click',shoot)
  keys(code=>{
    if(code==='Space'||code==='Enter') {shoot();return true}
  })
  challenge()
  return {tick(t,dt){
    if(cooldown>0) {
      cooldown-=dt
      if(cooldown<=0) {
        if(change) challenge()
        else $('.hy-no')?.classList.remove('hy-no')
      }
    } else {
      angle+=dt*(1.42+Math.min(t*.025,1.5))
      y=50-46*Math.cos(angle)
      reticle.style.top=y+'%'
    }
  },report:()=>`촬영 ${count}회 · 정중앙 ${perfect}회`}
}

export function dive({board,rng,keys,on,award,$}) {
  board.innerHTML=meter('동해 · 여름','')+`
    <div class="hy-field hy-dive">
      <div class="hy-layers"><div>혼합층</div><div>수온 약층</div><div>심해층</div></div>
    </div>${control('누르면 상승　↑　놓으면 잠수','up','hy-prime')}
    <div class="hy-hint">화면 또는 스페이스바 · 수심 비율을 조정한 모형</div>`
  const field=$('.hy-field'), fish=item(field,'fish','','hy-swimmer')
  const indicator=$('.hy-guide span'), swim=$('.hy-btn')
  let rise=false, y=38, v=0, next=0, points=[], count=0, old=-1, previous=42, missed=0
  const setRise=value=>{
    rise=value
    swim.classList.toggle('hy-down',value)
  }
  held(field,on,setRise)
  held(swim,on,setRise)
  const press=value=>code=>{
    if(code==='Space'||code==='ArrowUp') {setRise(value);return true}
  }
  keys(press(true),press(false))
  return {tick(t,dt){
    const season=Math.floor(t/15)%2
    if(season!==old) {
      old=season
      $('.hy-layers').classList.toggle('hy-winter',Boolean(season))
      $('.hy-guide strong').textContent='동해 · '+(season?'겨울':'여름')
    }
    v=clamp(-56,v+(rise?-225:155)*dt,53)
    y=clamp(7,y+v*dt,93)
    if((y<=7 && v<0)||(y>=93 && v>0)) v=0
    place(fish,20,y)
    fish.style.transform=`translate(-50%,-50%) rotate(${v*.38}deg)`
    const layer=y<(season?37:17)?'혼합층':y<64?'수온 약층':'심해층'
    indicator.textContent='현재 '+layer
    if(t>=next) {
      const depth=clamp(9,previous+(rng()>.5?1:-1)*(12+34*rng()),91)
      previous=depth
      const el=item(field,'buoy','','hy-station')
      points.push({el,x:105,y:depth})
      next+=Math.max(1.05,1.88-.014*next)
    }
    points=points.filter(p=>{
      p.x-=dt*(29+t*.29)
      if(Math.abs(p.x-20)<8 && Math.abs(p.y-y)<10) {
        count++
        award(Math.abs(y-p.y)<4?145:100,layer)
        p.el.remove()
        return false
      }
      if(p.x<10){
        missed++
        award(0,'놓쳤어요')
        p.el.remove()
        return false
      }
      place(p.el,p.x,p.y)
      return true
    })
  },report:()=>`관측 ${count}회 · 놓친 부표 ${missed}개`}
}

export function voyage({board,lesson,rng,keys,on,award,$}) {
  const heat=lesson===10
  board.innerHTML=meter('','')+`<div class="hy-field hy-gyre ${heat?'hy-haul':''}">
    <div class="hy-route">
      <div class="hy-north">북태평양 해류 →</div>
      <div class="hy-east" aria-label="캘리포니아 해류 남쪽으로">캘리포니아 해류 →</div>
      <div class="hy-south">← 북적도 해류</div>
      <div class="hy-west" aria-label="구로시오 해류 북쪽으로">구로시오 해류 →</div>
    </div>
    <div class="hy-midtext">${heat?'저위도에서 열을 모아요':'북태평양'}</div>
    <div class="hy-pointer" hidden>◎</div>
  </div><div class="hy-hint">목적지를 누르거나 방향키로 이동 · 얼음 회피</div>`
  const field=$('.hy-field'), player=item(field,'boat','','hy-vessel')
  const pointer=$('.hy-pointer'), mid=$('.hy-midtext')
  const waypoints=[[16,17],[84,17],[84,83],[16,83]], dock=[47,12]
  const buoy=item(field,'buoy',heat?'항구':'1','hy-dock')
  const hazards=Array.from({length:3},(_,i)=>({el:item(field,'ice','','hy-berg'),phase:rng()*6.28,i,x:0,y:0}))
  let cargo=0, crates=[], next=0, dx=0, dy=0, x=heat?82:16, y=heat?64:83, aim=null,
    shield=0, count=0, strikes=0, total=0, dragging=false
  const down=new Set()
  const distance=(a,b)=>Math.hypot(a-x,b-y)
  function clearAim(){aim=null;pointer.hidden=true}
  function target(event) {
    const bounds=field.getBoundingClientRect()
    aim=[clamp(6,100*(event.clientX-bounds.left)/bounds.width,94),
      clamp(7,100*(event.clientY-bounds.top)/bounds.height,93)]
    place(pointer,...aim)
    pointer.hidden=false
  }
  on(field,'pointerdown',event=>{
    field.setPointerCapture(event.pointerId)
    dragging=true
    target(event)
  })
  on(field,'pointermove',event=>{if(dragging) target(event)})
  on(field,'lostpointercapture',()=>{dragging=false})
  on(window,'blur',()=>{down.clear();dragging=false})
  keys(code=>{
    if(code.startsWith('Arrow')) {down.add(code);clearAim();return true}
  },code=>down.delete(code))
  const axis=(a,b)=>Number(down.has('Arrow'+a))-Number(down.has('Arrow'+b))
  function updateTarget() {
    const pos=heat?dock:waypoints[next]
    place(buoy,...pos)
    if(heat) {
      $('.hy-guide strong').textContent='열 화물　'+cargo+' / 3'
      $('.hy-guide span').textContent='운반 완료 '+total+'개'
      mid.textContent=cargo?'↑ 위쪽 항구로 배달':'↓ 아래쪽에서 열 수집'
    } else {
      buoy.lastElementChild.textContent=next+1
      $('.hy-guide strong').textContent=(next+1)+'번 부표로 이동'
      $('.hy-guide span').textContent=Math.floor(count/4)+'바퀴 · '+count+'개'
      mid.textContent=['구로시오 ↑','북태평양 →','캘리포니아 ↓','← 북적도'][next]
    }
  }
  function restock() {
    for(const c of crates) c.el.remove()
    crates=[21,48,75].map(a=>{
      const c={x:a+8*rng()-4,y:78+10*rng(),el:item(field,'drop','열','hy-heat')}
      place(c.el,c.x,c.y)
      return c
    })
  }
  if(heat) restock()
  updateTarget()
  return {tick(t,dt){
    shield=Math.max(0,shield-dt)
    player.classList.toggle('hy-shield',shield>0)
    let u=axis('Right','Left'), v=axis('Down','Up')
    if(aim) {
      const d=distance(...aim)
      if(d<2) clearAim()
      else {u=(aim[0]-x)/d;v=(aim[1]-y)/d}
    }
    const m=Math.hypot(u,v)
    let flowX=0, flowY=0
    if(y<29 && x<78) flowX=13
    else if(x>71 && y<77) flowY=13
    else if(y>71 && x>22) flowX=-13
    else if(x<29 && y>23) flowY=-13
    const pace=heat?38-cargo*2:38
    dx+=((m?u/m*pace+flowX:0)-dx)*Math.min(1,dt*10)
    dy+=((m?v/m*pace+flowY:0)-dy)*Math.min(1,dt*10)
    x=clamp(6,x+dx*dt,94)
    y=clamp(7,y+dy*dt,93)
    place(player,x,y)
    if(Math.abs(dx)>2) player.firstElementChild.style.transform=dx<0?'scaleX(-1)':''
    for(const h of hazards) {
      const theta=h.phase+t*(.85+.22*h.i)
      h.x=h.i===0?50+34*Math.sin(theta):h.i===1?20+11*Math.sin(theta):81+10*Math.cos(theta)
      h.y=h.i===0?50+36*Math.cos(theta):h.i===1?49+19*Math.cos(theta):50+19*Math.sin(theta)
      place(h.el,h.x,h.y)
      if(shield===0 && distance(h.x,h.y)<8) {
        shield=1.2
        strikes++
        dx*=-.7
        dy*=-.7
        if(heat && cargo>0) {
          cargo--
          award(-40,'화물 손실')
          if(cargo===0 && !crates.length) restock()
        } else award(-40,'얼음 충돌')
        updateTarget()
      }
    }
    if(!heat) {
      if(distance(...waypoints[next])<10){
        next=(next+1)%4
        count++
        award(next===0?350:100,next===0?'한 바퀴!':'통과')
        updateTarget()
      }
      return
    }
    crates=crates.filter(c=>{
      if(distance(c.x,c.y)<9 && cargo<3){
        c.el.remove()
        cargo++
        award(25,'열 수집')
        updateTarget()
        return false
      }
      return true
    })
    if(cargo && distance(...dock)<11) {
      total+=cargo
      award(cargo*150+(cargo===3?200:0),cargo+'개 배달!','success')
      cargo=0
      restock()
      updateTarget()
    }
  },report:()=>`${heat?'열 화물 '+total+'개 운반':Math.floor(count/4)+'바퀴 완주'} · 충돌 ${strikes}회`}
}
