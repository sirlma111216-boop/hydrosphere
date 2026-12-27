import {catchWater, snapshot, dive, voyage} from './race.js'
import {pipework, salts, matchSeas} from './puzzles.js'
import {windLab, salinity} from './balance.js'
import {clamp,sprite,control} from './ui.js'

const games = [
  [catchWater, '담수 구조대', 'boat', '바다에 빠진 담수 표본을 건져요.',
    '물길을 누르거나 ← →로 배를 옮겨요. 빙하와 물방울은 모으고 소금 결정은 피하세요. 드물게 나오는 강물 표본은 250점!',
    '빙하도 지하수도 담수예요. 지구의 담수는 대부분 빙하와 지하수 형태예요. 게임 속 표본의 등장 비율은 실제 물의 분포와 달라요.'],
  [pipework, '물길 수리공', 'drop', '물이 마르기 전에 농장까지 배관을 이어요.',
    '관을 눌러 시계 방향으로 돌려요. 왼쪽 물방울에서 오른쪽 깃발까지 물이 닿으면 성공! 적게 돌릴수록 보너스가 커요.',
    '생활용수와 농업용수를 안정적으로 공급하려면 물을 확보하고 배관을 정비해 새는 물도 줄여야 해요.'],
  [snapshot, '태양광 스냅', 'buoy', '목표 수온의 바다를 정확한 순간에 촬영해요.',
    '부표가 목표 수온의 위도 띠에 들어오면 화면이나 스페이스바를 누르세요. 한가운데에 가까울수록 점수가 높아요. 계절이 바뀌면 수온도 달라져요.',
    '다른 조건이 같다면 저위도 바다는 태양 에너지를 더 많이 받아 수온이 높아요. 같은 위도에서도 계절에 따라 수온이 달라져요.'],
  [windLab, '수조 조율사', 'buoy', '가열과 바람으로 두 목표 구간을 동시에 맞춰요.',
    '버튼을 눌러 전등과 선풍기를 조절해요. 전등은 표층을 데우고 바람은 물을 섞어 혼합층을 두껍게 해요. 두 바늘을 목표 안에서 1초 유지하세요.',
    '바람이 강해지면 따뜻한 표층의 물이 아래의 찬물과 더 깊게 섞이고 혼합층이 두꺼워져요. 가열과 섞임을 단순화한 모형이에요.'],
  [dive, '심해 다이버', 'fish', '잠수와 상승으로 수온 관측 부표를 모아요.',
    '화면이나 스페이스바를 누르는 동안 상승하고 놓으면 잠수해요. 부표와 같은 높이를 맞추세요. 혼합층이 계절마다 달라져요.',
    '수온이 깊이에 따라 급격히 낮아지는 곳은 수온 약층이에요. 동해에서는 여름에 수온 약층이 뚜렷하고 겨울에 혼합층이 두꺼워져요.'],
  [salts, '염류 선적소', 'salt', '주문한 해수에 들어 있는 염류만큼 상자를 실어요.',
    '여러 상자를 골라 염류의 합을 맞춰요. 염분은 해수 1,000 g당 염류의 양이에요. 목표량을 넘기면 화물이 초기화돼요. 딱 맞추면 자동 출항!',
    '염분이 35 psu인 해수 1,000 g에는 염류가 약 35 g, 물이 약 965 g 들어 있어요. 염류에는 염화 나트륨 외의 물질도 포함돼요.'],
  [salinity, '소금물 서핑', 'drop', '변하는 날씨에도 염분을 목표 띠 안에 유지해요.',
    '비와 강물은 염분을 낮추고 증발은 염분을 높여요. 다음 날씨를 보면서 버튼을 짧게 누르거나 길게 눌러 조절하세요. 오래 버틸수록 보너스!',
    '염류의 양이 그대로일 때 물만 증발하면 염분이 올라가요. 비가 오거나 강물이 들어오면 물의 양이 늘어 염분이 내려가요.'],
  [matchSeas, '바다 짝꿍', 'buoy', '같은 바다, 같은 관측 항목의 두 계절을 찾아요.',
    '처음 4초 동안 위치를 기억해요. 같은 바다의 2월과 8월 수온끼리, 염분끼리 짝을 맞추세요. 연속으로 찾으면 콤보 점수!',
    '이 관측 자료에서는 세 바다 모두 8월이 2월보다 표층 수온이 높고 염분이 낮아요. 여름에 많은 비가 내리고 강물도 흘러들어요.'],
  [voyage, '환태평양 랠리', 'boat', '북태평양의 해류를 타고 순서대로 부표를 돌아요.',
    '가려는 곳을 누르거나 방향키로 조종해요. 다음 부표를 따라 시계 방향으로 돌며 얼음을 피하세요. 해류와 같은 방향으로 가면 더 빨라요.',
    '북동 무역풍은 북적도 해류를 서쪽으로, 편서풍은 북태평양 해류를 동쪽으로 움직여요. 이 두 해류가 대륙 가장자리의 해류와 이어져요. 얼음은 경기용 장애물이에요.'],
  [voyage, '열 수송 특급', 'boat', '난류를 타고 저위도의 열을 북쪽까지 운반해요.',
    '아래쪽의 열을 모아 위쪽 항구로 배달하세요. 가려는 곳을 누르거나 방향키로 움직여요. 한 번에 3개를 실으면 보너스! 얼음에 닿으면 하나를 잃어요.',
    '해류는 저위도에서 얻은 열을 고위도로 옮겨요. 난류가 흐르는 해안은 비슷한 위도의 한류가 흐르는 해안보다 대체로 따뜻해요. 열 화물과 장애물은 게임 속 비유예요.']
]

export const gameNames = games.map(game => game[1])

const missionArt = [
  '빙하 사이를 지나는 탐사선에서 뜰채로 담수 표본을 건지는 대원들',
  '농장에 물을 대기 위해 끊어진 관에 굽은 배관을 끼우는 모습',
  '햇빛에 반짝이는 바다 한가운데의 관측 부표를 카메라로 겨누는 대원',
  '가열등 아래 놓인 수조에 바람을 보내려고 선풍기의 세기를 조절하는 손',
  '물고기가 수온 관측 부표를 향해 푸른 바닷속을 헤엄치는 모습',
  '항구에서 염류가 든 상자를 기중기로 들어 올려 배에 싣는 장면',
  '비와 햇빛 사이에서 파도를 타며 균형을 잡는 물방울',
  '같은 바닷가 등대의 겨울과 여름 풍경을 그린 카드 한 쌍',
  '얼음을 피해 노란 부표를 순서대로 돌고 있는 경주선',
  '세 개의 금빛 열 화물을 싣고 눈 덮인 북쪽 항구로 향하는 배'
]

// One reproducible stream for each class and lesson. Retries use the same course.
function generator(seed) {
  let x = 17
  for (const c of seed) x = Math.imul(x ^ c.charCodeAt(0), 16777619)
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    return x / 4294967296
  }
}
export function mountGame(root,{lesson,seed='coast',onScore=()=>{},sound=()=>{}}) {
  const number = Number(lesson)
  const [run,title,icon,subtitle,rules,science] = games[number-1]
  const bestKey = 'hydro:arcade:best:'+number
  let best = 0, stopped = false, round = null, frame
  try { best = Number(localStorage.getItem(bestKey)) || 0 } catch {}
  root.innerHTML = `<section class="hy-play" style="--hy-scene:url('/art/${number}.webp')" aria-label="${title}"><div class="hy-view"></div></section>`
  const view = root.querySelector('.hy-view')
  const $ = selector => view.querySelector(selector)
  function splash(result) {
    const head = `<div class="hy-top"><span>60초 도전</span><span>내 최고 기록　${best.toLocaleString()}점</span></div>`
    view.innerHTML = result ? `<div class="hy-splash">
      ${head}
      <div class="hy-intro">
      <div class="hy-display">${sprite(icon)}
        <span>${result.record ? '새로운 개인 기록!' : '도전 완료'}</span>
        <h3>${result.score.toLocaleString()}점</h3>
        <strong>${result.detail}</strong></div>
      <div class="hy-rules"><b>게임 속 과학</b>
      <p>${science}</p>
      ${control('다시 도전하기 ↻','start','hy-prime')}</div></div></div>`
      : `<div class="hy-mission">
        <div class="hy-feature">
          <img src="/art/games/${number}.webp" alt="${missionArt[number-1]}" width="621" height="410" fetchpriority="high" draggable="false">
          ${head}
        </div>
        <div class="hy-briefing">
          <div class="hy-caption"><span>${number}차시</span> <h3>${title}</h3></div>
          <strong>${subtitle}</strong>
          <p>${rules}</p>
          ${control('게임 시작하기 ▶','start','hy-prime')}
        </div>
      </div>`
    $('.hy-btn').addEventListener('click',start,{once:true})
  }
  function start() {
    if (round || stopped) return
    sound('tap')
    round = new AbortController()
    const signal = round.signal
    const on = (el,type,fn,opts={}) => el.addEventListener(type,fn,{...opts,signal})
    view.innerHTML = `<div class="hy-arena" tabindex="-1"><div class="hy-hud">
      <strong>${title}</strong><span><b class="hy-streak">0</b> 콤보</span>
      <span><b class="hy-score">0</b>점</span><span><b class="hy-seconds">60</b>초</span>
      </div><div class="hy-progress"><div></div></div>
      <div class="hy-board"></div></div>`
    const arena = $('.hy-arena'), board = $('.hy-board')
    const hud = {score:$('.hy-score'), combo:$('.hy-streak'), time:$('.hy-seconds'), progress:$('.hy-progress div')}
    arena.focus({preventScroll:true})
    const box = arena.getBoundingClientRect()
    if (box.top < 0 || box.bottom > innerHeight) arena.scrollIntoView({block:'center',behavior:'instant'})
    let score = 0, combo = 0, peak = 0
    const rng = generator(seed+'-'+number)
    const shuffle = list => {
      for (let i=list.length-1; i>0; i--) {
        const j = Math.floor(rng()*(i+1))
        ;[list[i],list[j]]=[list[j],list[i]]
      }
      return list
    }
    const feedback = (msg,bad=false) => {
      const pop = document.createElement('span')
      pop.className = 'hy-pop'+(bad?' hy-bad':'')
      pop.textContent = msg
      arena.append(pop)
      pop.addEventListener('animationend',()=>pop.remove(),{once:true})
    }
    function award(pts, msg='', type='collect') {
      if (signal.aborted) return
      if (pts > 0) combo++
      else combo = 0
      peak = Math.max(peak,combo)
      const total = pts + (pts>0 ? Math.min(10,combo-1)*5 : 0)
      score = clamp(0,score+total,99999)
      hud.score.textContent = score.toLocaleString()
      hud.combo.textContent = combo
      if (msg !== null) feedback([msg, total ? (total>0 ? '+' : '−')+Math.abs(total) : ''].filter(Boolean).join(' '),pts<=0)
      sound(pts>0 ? type : 'fail')
    }
    function keys(callback,release=()=>{}) {
      const bind = (fn,down) => event => {
        if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
        if (!arena.contains(document.activeElement) && document.activeElement !== document.body) return
        if (event.code === 'Tab' || event.code === 'Escape') return
        if (down && event.repeat && !event.code.startsWith('Arrow')) {
          if (event.code === 'Space') event.preventDefault()
          return
        }
        if (fn(event.code,event) === true) event.preventDefault()
      }
      on(window,'keydown',bind(callback,true))
      on(window,'keyup',bind(release,false))
    }
    const play = run({board,lesson:number,$,rng,shuffle,on,keys,sound,award,feedback})
    const began = performance.now()
    let last = 0, shownSecond=60
    function update() {
      if (signal.aborted) return
      const t = (performance.now()-began)/1000
      if (t >= 60) {
        round.abort()
        round = null
        const record = score > best
        best = Math.max(best,score)
        try { localStorage.setItem(bestKey,String(best)) } catch {}
        splash({score,record,detail:`${play.report()} · 최고 ${peak}콤보`})
        sound('win')
        onScore(score)
        return
      }
      if (shownSecond !== Math.ceil(60-t)) {
        shownSecond = Math.ceil(60-t)
        hud.time.textContent = shownSecond
        if (shownSecond <= 10) hud.time.classList.add('hy-urgent')
      }
      hud.progress.style.transform = 'scaleX('+(1-t/60)+')'
      // Subdivide slow frames to keep collision tests comparable on older tablets.
      // Do not replay a whole hidden minute when a background tab becomes active.
      last=Math.max(last,t-.4)
      while(t-last>.05) {
        last+=.05
        play.tick(last,.05)
      }
      play.tick(t,t-last)
      last=t
      frame=requestAnimationFrame(update)
    }
    update()
  }
  splash()
  return () => {
    stopped = true
    round?.abort()
    cancelAnimationFrame(frame)
    if (root.contains(view)) root.replaceChildren()
  }
}
