import {control,sprite,meter,navigate} from './ui.js'

export function pipework({board,rng,shuffle,on,keys,sound,award,$}) {
  board.innerHTML = meter('수원에서 농장까지','')+`
    <div class="hy-plumbing"><div class="hy-pipes"></div></div>
    <div class="hy-hint">관을 눌러 회전 · 방향키로 이동하고 Enter</div>`
  const pipes=$('.hy-pipes')
  const N=1,E=2,S=4,W=8
  const dirs = [[N,-4,S],[E,1,W],[S,4,N],[W,-1,E]]
  const neighbor = (i,d) => d===1 && i%4===3 || d===-1 && i%4===0 ? -1 : i+d
  const rotate = pipe => ((pipe << 1) & 15) | (pipe >> 3)
  let tiles, input, output, turns, target, complete=0, wait=0, cells=[]
  function generate(){
    // Each route crosses all four columns once. Turns may snake up or down.
    const template = new Array(16).fill(0)
    let row = Math.floor(rng()*4)
    input=row*4
    for (let col=0;col<4;col++){
      const stop = complete===0 && col%2===0 ? row : shuffle([0,1,2,3].filter(n=>n!==row))[0]
      template[row*4+col]|=W
      while (row!==stop) {
        const dir=row<stop ? 1 : -1
        template[row*4+col]|=dir===1 ? S:N
        row+=dir
        template[row*4+col]|=dir===1 ? N:S
      }
      template[row*4+col]|=E
    }
    output=row*4+3
    target=0
    tiles=template.map((tile,index)=>{
      const initial=tile || (rng()<.5 ? N|E:N|S)
      let value=initial
      const steps=index===input ? 1: Math.floor(rng()*4)
      for(let i=0;i<steps;i++) value=rotate(value)
      if(tile) for(let t=value;t!==initial;t=rotate(t)) target++
      return value
    })
    turns=0
    pipes.innerHTML=tiles.map((_,i)=>`<button type="button" data-tile="${i}" class="hy-pipe">${i===input ? '<span class="hy-source">'+sprite('drop','수원')+'</span>':''}${i===output?'<span class="hy-farm">⚑</span>':''}<span class="hy-conduit"></span></button>`).join('')
    cells=[...pipes.querySelectorAll('button')]
    paint()
  }
  function paint() {
    const filled=new Set()
    if(tiles[input]&W) filled.add(input)
    for (const i of filled) {
      for(const [side,d,opposite] of dirs) {
        const j=neighbor(i,d)
        if((tiles[i]&side) && (tiles[j]&opposite)) filled.add(j)
      }
    }
    const names=['위','오른쪽','아래','왼쪽']
    cells.forEach((cell,i)=>{
      const channels=dirs.filter(([dir])=>tiles[i]&dir)
      cell.lastElementChild.innerHTML=channels.map(([dir])=>`<i class="hy-arm hy-arm-${dir}"></i>`).join('')
      cell.classList.toggle('hy-filled',filled.has(i))
      const outlets=names.filter((_,n)=>tiles[i]&(1<<n)).join(' ')
      cell.setAttribute('aria-label',`${Math.floor(i/4)+1}행 ${1+i%4}열 ${i===input?'수원':i===output?'농장':''} ${outlets} ${filled.has(i)?'물 공급 중':''}`)
    })
    $('.hy-guide span').textContent=`${complete+1}구역 · ${turns}회 회전`
    if (filled.has(output) && (tiles[output]&E)) {
      wait=.85
      complete++
      award(300+Math.max(0,200-20*Math.max(0,turns-target)),'급수 성공','success')
    }
  }
  on(pipes,'click',event=>{
    const button=event.target.closest('button')
    if(!button || wait>0) return
    const i=Number(button.dataset.tile)
    tiles[i]=rotate(tiles[i])
    turns++
    sound('tap')
    paint()
  })
  navigate(keys,()=>cells,4)
  generate()
  return {tick(t,dt){ if (wait>0 && (wait-=dt)<=0) generate() },report:()=>`물길 ${complete}개 연결`}
}

export function salts({board,shuffle,on,keys,sound,award,rng,$}) {
  board.innerHTML=meter('염류를 정확히 실어요','')+`
    <div class="hy-order"></div><div class="hy-cargo"></div>
    <div class="hy-cargo-actions"><span>상자를 다시 누르면 내릴 수 있어요.</span>
    ${control('힌트','hint')}</div>`
  const cargo=$('.hy-cargo'), hint=$('[data-key=hint]')
  let values, goal, psu, mass, selected, hints, wait=0, total=0, complete=0, cells=[]
  function generate() {
    psu=shuffle([30,32,34,35,36,38])[0]
    mass=complete===0 ? 1000 : shuffle(psu%2===0 ? [500,1000,2000]:[1000,2000])[0]
    goal=mass*psu/1000
    hints=false
    selected=new Set()
    // Start with a guaranteed three-crate solution, then add distractors.
    const a=Math.round(goal*(.13+rng()*.21)), b=Math.round(goal*(.22+rng()*.19))
    values=shuffle([a,b,goal-a-b,...Array.from({length:6},()=>Math.max(1,Math.round(goal*(.11+rng()*.54))))])
    $('.hy-order').innerHTML=`<div>${sprite('boat')}<span>해수 ${mass.toLocaleString()} g<br><strong>${psu} psu</strong></span></div><div>실은 염류<strong class="hy-loaded">0 g</strong></div>`
    cargo.innerHTML=values.map((v,i)=>`<button type="button" data-i="${i}" aria-pressed="false">${sprite('salt')}<b>${v} g</b></button>`).join('')
    cells=[...cargo.children]
    $('.hy-guide span').textContent=`출항 ${complete}회`
    hint.disabled=false
    $('.hy-cargo-actions span').textContent='다시 누르면 하역 · 힌트 사용 시 −50점'
  }
  on(hint,'click',()=>{
    if (wait>0) return
    hints=true
    hint.disabled=true
    $('.hy-cargo-actions span').textContent=`${psu} × ${mass} ÷ 1000 = ${goal} g`
  })
  on(cargo,'click',event=>{
    const cell=event.target.closest('button')
    if(!cell || wait>0) return
    const i=Number(cell.dataset.i)
    if(selected.has(i)) selected.delete(i)
    else selected.add(i)
    cell.setAttribute('aria-pressed',String(selected.has(i)))
    const sum=[...selected].reduce((s,index)=>s+values[index],0)
    $('.hy-loaded').textContent=sum+' g'
    if(sum===goal) {
      total+=sum
      complete++
      wait=.75
      award(240+(selected.size<=3?40:0)-(hints?50:0),'출항!','success')
    } else if(sum>goal) {
      award(-25,'초과! 목표 '+goal+' g')
      wait=.8
    } else sound('tap')
  })
  navigate(keys,()=>cells,3)
  generate()
  return {tick(t,dt){
    if(wait>0 && (wait-=dt)<=0) {
      if([...selected].reduce((s,i)=>s+values[i],0)===goal) generate()
      else {
        selected.clear()
        $('.hy-loaded').textContent='0 g'
        cells.forEach(el=>el.setAttribute('aria-pressed','false'))
      }
    }
  },report:()=>`출항 ${complete}회 · 염류 ${total} g 운반`}
}

// National Institute of Fisheries Science, Annual Report of Oceanographic
// Observations, vol. 74, chapter 2. February/August 2025 surface means.
const data = [
  ['동해','℃','10.1','25.7'],['서해','℃','6.6','27.1'],['남해','℃','12.2','28.4'],
  ['동해','psu','34.2','32.8'],['서해','psu','32.6','31.1'],['남해','psu','34.2','31.6']
]

export function matchSeas({board,shuffle,on,keys,sound,award,$}) {
  board.innerHTML=meter('바다와 관측 항목을 맞춰요','')+`
    <div class="hy-cards"></div><div class="hy-hint">2025년 표층 평균 · 국립수산과학원 해양조사연보 제74권</div>`
  const deck=$('.hy-cards')
  let flipped, matched, cards, cells=[], total=0, wait=0, phase='peek'
  function generate() {
    flipped=[]
    matched=new Set()
    cards=shuffle(Array.from({length:12},(_,i)=>i))
    deck.innerHTML=cards.map((id,i)=>{
      const [sea,unit,winter,summer]=data[id%6]
      return `<button class="hy-card ${id<6?'hy-feb':'hy-aug'}" type="button" data-i="${i}">
        <span class="hy-back">${sprite('buoy')}${i+1}</span>
        <span class="hy-face"><small>${id<6?'2월':'8월'}</small><b>${sea}</b><span>${id<6?winter:summer} ${unit}</span></span></button>`
    }).join('')
    cells=[...deck.children]
    phase='peek'
    wait=4
    paint()
  }
  function paint() {
    cells.forEach((cell,index)=>{
      const paired=matched.has(index)
      const shown=paired || phase==='peek' || flipped.includes(index)
      cell.classList.toggle('hy-reveal',shown)
      cell.classList.toggle('hy-paired',paired)
      cell.setAttribute('aria-label',shown?cell.lastElementChild.textContent+(paired?' 맞춘 카드':''):(index+1)+'번 뒷면')
    })
    $('.hy-guide strong').textContent=phase==='peek'?'위치를 기억해요':'같은 바다 · 같은 단위'
    $('.hy-guide span').textContent=phase==='peek'?Math.ceil(wait)+'초':total+'쌍 발견'
  }
  on(deck,'click',event=>{
    const cell=event.target.closest('button')
    if(!cell || phase!=='play') return
    const i=Number(cell.dataset.i)
    if(flipped.includes(i) || matched.has(i)) return
    flipped.push(i)
    if(flipped.length===2) {
      if(cards[flipped[0]]%6===cards[i]%6) {
        flipped.forEach(j=>matched.add(j))
        flipped=[]
        total++
        award(150+(matched.size===12?300:0),'짝 발견','success')
        if(matched.size===12) {phase='clear';wait=.8}
      } else {
        award(0,null)
        phase='miss'
        wait=.75
      }
    } else sound('tap')
    paint()
  })
  navigate(keys,()=>cells,3)
  generate()
  return {tick(t,dt){
    if(wait<=0) return
    const before=Math.ceil(wait)
    wait-=dt
    if(wait<=0){
      if(phase==='clear') generate()
      else {flipped=[];phase='play';paint()}
    } else if(phase==='peek' && before!==Math.ceil(wait)) paint()
  },report:()=>`관측 자료 ${total}쌍 발견`}
}
