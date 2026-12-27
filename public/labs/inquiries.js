import {tags, range, stats, table, info, bar, profile, source, colors, seas, obs, nifs, f, sum, downloadCSV} from './ui.js';

export function earth(){
  const names=['빙하·빙관·만년설','담수 지하수','그 밖의 담수'];
  const pct=[68.7,30.1,1.2];
  return {title:'지구의 물을 한 통에 담으면?',
    guide:'지구의 물을 100 L로 줄여 봐요. 같은 빙하도 무엇을 100%로 놓느냐에 따라 비율이 바뀔까요?',
    controls:`<b>비율을 구할 기준</b>${tags('basis',['지구의 물 전체','담수만'])}${range('total','지구의 물 전체',100,20,200,20,' L')}
      ${info('먼저 전체에서 담수가 몇 L인지 보세요. 물의 양을 그대로 두고 ‘담수만’을 눌러 막대의 크기와 양을 비교해요.')}`,
    question:'빙하가 차지하는 비율은 왜 두 가지로 말할 수 있을까요?',
    capture:'전체와 담수를 기준으로 한 결과를 각각 담아 주세요.',
    repeat:'비율의 기준을 바꿔서 한 번 더 담아 주세요.',
    source:source('USGS 세계 물 분포표 · 반올림한 수업용 비율','https://www.usgs.gov/water-science-school/science/how-much-water-there-earth'),
    draw({total,basis}){
      const fresh=total*25, mass=i=>fresh*pct[i]/100;
      const denom=basis?fresh:total*1000;
      const ratios=pct.map(p=>p*(basis?1:.025));
      const label=basis?'담수':'전체';
      const view=stats([['전체 염수',f(total*.975,2)+' L'],['전체 담수',f(fresh/1000,2)+' L']])+
        `<strong>${label} ${f(denom/1000,2)} L를 100%로 보면</strong>
        ${!basis?bar('염수',97.5,100,'97.5%',colors[1]):''}
        ${names.map((x,i)=>bar(x,ratios[i],100,f(ratios[i],basis?1:4)+'%',colors[(i+2)%6])).join('')}
        ${table(['담수의 종류','양 (mL)'],names.map((x,i)=>[x,f(mass(i),1)]))}
        ${info('염수에는 해수와 육지의 짠물이 포함돼요. 그 밖의 담수에는 호수와 하천의 물 외에도 여러 종류가 있어요. 모두 바로 마실 수 있는 물일까요?')}`;
      return {view,key:basis,note:`전체 ${total} L 중 빙하 등 ${f(mass(0),1)} mL · ${label} 기준 ${f(ratios[0],basis?1:4)}%`};
    }};
}

export function town(){
  const sectors=['생활','농업','공장','하천 유지'];
  const need=[30,35,20,15];
  const policies=['그대로 쓰기','누수 수리','처리수 재사용'];
  return {title:'가뭄이 든 물결 마을의 회의',
    guide:'하루에 쓸 수 있는 새 물은 80칸이에요. 주민·농부·공장·하천 생물 중 하나의 입장에서 배분한 다음, 입장을 바꿔 합의안을 찾아보세요.',
    controls:`<b>예산으로 선택할 대책 한 가지</b>${tags('policy',policies)}
      ${sectors.map((s,i)=>range('n'+i,s+'에 보낼 새 물',[30,25,15,10][i],0,need[i],5,'칸')).join('')}`,
    question:'누가 양보했나요? 피해를 줄일 추가 대책을 제안해 보세요.',
    source:'지학사 121쪽 8번 수자원 갈등·교과서 143쪽 11번 물 절약 논의에서 재구성. 수량과 비용은 가상 조건.',
    draw(s){
      const a=need.map((_,i)=>s['n'+i]);
      const available=s.policy===1?90:80;
      const received=a.map((x,i)=>x+(i===2&&s.policy===2?15:0));
      const gap=need.map((x,i)=>Math.max(0,x-received[i]));
      const left=available-sum(a);
      const spare=sum(received)-sum(need)+sum(gap);
      const view=stats([['새 물 잔여량',left+'칸'],['전체 부족량',sum(gap)+'칸']])+
        info(['시설을 바꾸지 않으면 80칸을 나눌 수 있어요.','배관을 고치면 새던 물 10칸을 더 나눌 수 있어요.','전날 쓴 물을 공장용으로 처리해 공장에 15칸을 따로 보내요. 생활용으로 옮길 수는 없어요.'][s.policy])+
        `<b>각 부문에 도착한 물 / 필요한 물</b>${sectors.map((x,i)=>bar(x,received[i],need[i],received[i]+' / '+need[i],gap[i]?colors[2]:colors[0])).join('')}
        ${info(spare?'필요량을 넘긴 '+spare+'칸이 있어요. 다른 곳에 새 물을 더 보낼 수 있을까요?':'하천에 물을 남겨야 물고기의 서식 환경도 지킬 수 있어요. 어느 부문의 부족량을 먼저 줄여야 할까요?')}`;
      return {view,key:[s.policy,...a].join(),tip:left<0?'새 물을 '+(-left)+'칸 초과했어요. 양을 줄여 주세요.':'',
        note:left<0?'':`${policies[s.policy]} · 생활/농업/공장/하천 공급 ${received.join('/')}칸 · 총 ${sum(gap)}칸 부족`};
    }};
}

export function sun(){
  const seasons=['춘분·추분','6월 하지','12월 동지'];
  const energy=(lat,season)=>100*Math.max(0,Math.cos((lat-[0,23.45,-23.45][season])*Math.PI/180));
  return {title:'같은 햇빛이 퍼지는 넓이',
    guide:'춘분에 적도와 북위 60°를 비교하세요. 그다음 북위 35°에서 계절만 바꿔 우리나라 주변 바다가 언제 더 데워지기 쉬운지 알아봐요.',
    controls:`<b>북반구의 시기</b>${tags('season',seasons)}${range('lat','북위',0,0,65,5,'°')}
      ${info('손전등을 바닥에 비스듬히 비추면 같은 빛이 더 넓게 퍼져요. 햇빛이 수직으로 비출 때의 단위 면적당 에너지를 100으로 놓았어요.')}`,
    source:source('NOAA 태양 위치 계산식 · 태양이 가장 높을 때의 모형','https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF')+' / '+nifs,
    question:'위도 또는 계절 중 하나만 바꾼 두 기록으로 바다 표면이 데워지기 쉬운 조건을 설명해 보세요.',
    draw({lat,season}){
      const v=energy(lat,season),name=lat?'북위 '+lat+'°':'적도';
      const view=stats([['햇빛이 퍼지는 넓이',f(100/v,2)+'배'],['면적당 에너지',f(v,1)+' / 100']])+
        `<strong>${seasons[season]} 한낮의 면적당 에너지</strong>
        ${[...new Set([0,lat,35,60])].sort((a,b)=>a-b).map(x=>bar(x?'북위 '+x+'°':'적도',energy(x,season),100,f(energy(x,season)),lat===x?colors[0]:colors[2])).join('')}
        ${info('구름과 반사 등을 제외한 순간의 빛 모형이에요. 이 숫자를 수온으로 읽으면 안 돼요. 실제 수온은 낮의 길이, 바다의 열 저장과 해류 등에도 영향을 받아요.')}
        ${table(['실제 표층 수온','2월','8월'],[['2025년 동해',...obs[0].map(row=>f(row[0])+' ℃')]])}`;
      return {view,key:lat+'-'+season,note:`${seasons[season]} ${name} · 빛이 퍼진 넓이 ${f(100/v,2)}배, 면적당 에너지 ${f(v)}/100`};
    }};
}

export function column(){
  const model=[[25,25,19,12,6,4,3.5,3.5],[12,12,12,12,7,4,3.5,3.5]];
  const depths=[0,20,50,100,200,300,400,500];
  const at=(a,d)=>{
    const i=depths.findIndex(x=>x>=d);
    return i<1?a[0]:a[i-1]+(a[i]-a[i-1])*(d-depths[i-1])/(depths[i]-depths[i-1]);
  };
  return {title:'깊은 바다로 수온계 내리기',
    guide:'가로축은 수온, 아래로 갈수록 깊어지는 세로축은 수심이에요. 0~20 m, 50~70 m, 400~420 m를 비교해 수온이 가장 급하게 변하는 구간을 찾으세요.',
    controls:`<b>먼저 살펴볼 계절</b>${tags('season',['여름','겨울'])}${range('d','수온계 깊이',0,0,480,10,' m')}
      ${info('수온계 두 개가 20 m 간격으로 함께 움직여요. 수온이 비슷한 위쪽 층의 두께는 어느 계절에 더 클까요?')}
      <details><summary>독도 북쪽에서 관측한 두 깊이 비교</summary>
      ${table(['2008년','10 m','가장 깊은 조사층'],[['3월','10.6 ℃','10.2 ℃'],['5월','15.5 ℃','9.1 ℃'],['8월','22.8 ℃','11.6 ℃'],['11월','19.2 ℃','11.8 ℃']])}
      <p>관측한 날의 자료예요. 두 지점의 수온 차만으로 수온 약층의 위치까지 알 수 있을까요? 가장 깊은 조사층은 조사 정점에 따라 70~100 m예요.</p></details>`,
    source:'지학사 108쪽 그림 5·6을 참고한 수업용 곡선 / '+source('독도 관측 · 이해원 외(2010) 표 1','https://www.e-kfas.org/Upload/files/kfas/%2819%292010-148%20%EC%9D%B4%ED%95%B4%EC%9B%90.pdf#page=2'),
    question:'기울기가 달라지는 까닭을 혼합층, 수온 약층, 심해층 중 두 가지 이상을 써서 설명해 보세요.',
    draw({d,season}){
      const a=at(model[season],d),b=at(model[season],d+20);
      const curves=[['여름',model[0],colors[2]],['겨울',model[1],colors[1]]];
      const view=profile([curves[season],curves[1-season]],depths,[0,30,5],'m',d)+
        stats([[d+' m',f(a)+' ℃'],[d+20+' m',f(b)+' ℃'],['수온 차',f(a-b)+' ℃']])+
        info('중위도 바다를 단순화한 모형이에요. 실선이 선택한 계절이고, 가로 점선이 첫째 수온계의 깊이예요.');
      return {view,key:season+'-'+d,note:`${curves[season][0]} ${d}→${d+20} m · ${f(a)}→${f(b)} ℃ (차 ${f(a-b)} ℃)`};
    }};
}

export function salts(){
  const parts=[['염화 나트륨',27.2],['염화 마그네슘',3.8],['황산 마그네슘',1.7],['황산 칼슘',1.3],['황산 칼륨',.9],['기타',.1]];
  return {title:'바닷물 표본을 설계하는 저울',
    guide:'해수 1,000 g을 먼저 살펴보세요. 염분을 그대로 두고 해수의 양을 두 배로 늘리면 염류는 몇 g이 될지 예상한 뒤 저울을 바꿔 보세요.',
    controls:range('total','해수의 전체 질량',1000,250,2000,250,' g')+range('sal','염분',35,20,40,1,' psu')+
      info('해수의 질량에는 염류도 들어 있어요. 해수 1,000 g당 염류가 몇 g인지 구하면 염분의 수치가 돼요.')+
      '<details><summary>식으로 계산해 보기</summary><p>염류 질량(g) ≈ 해수 질량(g) × 염분의 수치 ÷ 1,000</p><p>물의 질량(g) = 해수 질량(g) − 염류 질량(g)</p></details>',
    question:'염류가 더 많이 들어 있는 표본이 언제나 더 짤까요? 두 표본의 전체 질량과 염분을 함께 써 보세요.',
    source:'지학사 109쪽 그림 7과 제공 자료 130쪽 그림 9의 교과서 근삿값. 염류의 상대적인 비율이 같다고 가정한 모형.',
    draw({total,sal}){
      const m=total*sal/1000;
      const view=stats([['물',f(total-m,2)+' g'],['염류 전체',f(m,2)+' g']])+
        `<strong>염류 ${f(m,2)} g을 펼쳐 보면</strong><div class="l-band">${parts.map(([n,x],i)=>`<i style="background:${colors[i]};width:${x/35*100}%" title="${n}"></i>`).join('')}</div>
        ${table(['염류','질량 (g)','염류 중 비율'],parts.map(([n,x],i)=>[`<i class="l-dot" style="background:${colors[i]}"></i>${n}`,f(m*x/35,2),f(x/35*100)+'%']))}
        ${info('표는 반올림했어요. 표본별로 염류 중 염화 나트륨의 비율과 해수 전체에서 염류가 차지하는 비율을 구분해요.')}`;
      return {view,key:total+'-'+sal,note:`해수 ${total} g · 염류 ${f(m,2)} g, 그중 염화 나트륨 ${f(m*27.2/35,2)} g · ${sal} psu`};
    }};
}

export function exchange(){
  const names=['비·강물 유입','증발','빙하가 녹음','바닷물이 얼 때','해수를 컵으로 덜기'];
  return {title:'비와 바람, 얼음이 바꾸는 염분',
    guide:'처음에는 염분 35 psu인 해수 1,000 g이에요. 같은 양의 물이 들어올 때와 나갈 때, 남아 있는 해수의 염분을 비교하세요.',
    controls:`<b>어떤 일이 일어났나요?</b>${tags('event',names)}${range('m','이동한 질량',100,25,250,25,' g')}
      ${info('매번 같은 해수에서 다시 시작해요. 컵으로 덜 때는 잘 섞인 해수가, 그 밖에는 순수한 물만 이동한다고 가정해요. 실제 해빙에는 소금기도 조금 남아요.')}`,
    question:'증발과 비가 염분에 서로 반대의 영향을 주는 까닭을 염류의 양과 해수의 양으로 설명해 보세요.',
    source:'지학사 109쪽 그림 8과 제공 자료 131쪽 표층 염분 활동을 재구성한 담수 이동 모형.',
    draw({event,m}){
      const scoop=event===4,gain=event%2===0&&!scoop,total=1000+(gain?m:-m);
      const salt=scoop?35*total/1000:35,sal=salt*1000/total;
      const mass=n=>scoop?f(n,3):n;
      const view=stats([['남은 액체 해수',total+' g'],['변화 후 염분',f(sal,2)+' psu']])+
        table(['비교할 양','처음','변화 후'],[['물','965 g',mass(total-salt)+' g'],['염류','35 g',mass(salt)+' g'],['해수','1,000 g',total+' g']])+
        `<b>염분 비교 (psu)</b>${bar('처음',35,50,'35.00',colors[1])}${bar('변화 후',sal,50,f(sal,2))}
        ${info(`염류 ${mass(salt)} g ÷ 해수 ${total} g × 1,000 ≈ ${f(sal,2)}<br>${scoop?'염류도 물과 같은 비율로 줄었어요. 그래서 염분은 그대로예요.':gain?'염류는 그대로인데 물이 더해져 덜 짜졌어요.':'염류는 그대로인데 액체 상태의 물만 줄어 더 짜졌어요.'}`)}`;
      return {view,key:event+'-'+m,note:`${names[event]} ${m} g · 액체 해수 ${total} g, 염류 ${mass(salt)} g · ${f(sal,2)} psu`};
    }};
}

export function coast(){
  const fields=['표층 수온','50 m 수온','표층 염분','표층 수온 − 50 m 수온'];
  return {title:'우리 바다의 두 달을 나란히',
    guide:'같은 바다의 2월과 8월을 비교한 뒤 같은 달에 서로 다른 바다를 비교해 보세요. 수온과 염분은 같은 방향으로 변할까요?',
    controls:`<b>살펴볼 항목</b>${tags('field',fields)}<b>기록에 담을 해역</b>${tags('sea',seas)}
      ${info('해역별 평균이라서 항구 한 곳에서 잰 값과는 다를 수 있어요. 계절을 비교할 때는 해역과 깊이를 같게 맞추세요.')}
      <button type="button" data-obs>세 해역의 수온·염분 CSV 받기</button>`,
    install({on}){
      on('click',e=>{
        if(!e.target.hasAttribute('data-obs'))return;
        const rows=obs.flatMap((pair,i)=>pair.map((row,m)=>[2025,m?8:2,seas[i],...row.map(x=>f(x)),f(row[0]-row[1]),'국립수산과학원 해양조사연보 제74권 제2장'].join(',')));
        downloadCSV('Korea-seas-2025.csv',['조사연도,월,해역,평균 표층 수온(℃),평균 50m 수온(℃),평균 표층 염분(psu),표층과 50m 수온 차(℃),출처',...rows].join('\r\n'));
      });
    },
    extra:`<details><summary>교과서 속 두 달의 표층 염분 지도도 함께 보기</summary>
      <a href="/art/salinity.png" target="_blank" rel="noopener"><img src="/art/salinity.png" loading="lazy" alt="제공 자료의 2월과 8월 등염분선 지도. 여름에 서쪽 연안의 낮은 염분을 확인할 수 있어요."></a>
      <p>지도를 누르면 크게 열려요. 같은 선 위는 표층 염분이 같아요. 2025년 해역별 평균 표와는 출처와 범위가 달라요. 숫자를 일대일로 대조하기보다 분포의 경향을 비교하세요.</p></details>`,
    question:'비교 조건을 밝히고, 관측값 두 개를 들어 염분이나 수온 차가 생긴 까닭을 추론해 보세요.',
    source:nifs+' / 별도 지도 · 수업용으로 제공된 2월·8월 표층 염분 그림',
    draw({field,sea}){
      const unit=field===2?' psu':' ℃';
      const pairs=obs.map(a=>a.map(row=>field===3?row[0]-row[1]:row[field]));
      const [a,b]=pairs[sea];
      const dif=b-a;
      const stacked=field===3?info('음수라면 그달의 50 m 평균 수온이 표층보다 높은 거예요. 두 수심의 평균만으로 혼합층 두께를 알 수는 없어요.'):
       `<b>${seas[sea]} · ${fields[field]}</b>${bar('2월',a,field===2?35:30,f(a)+unit,colors[1])}${bar('8월',b,field===2?35:30,f(b)+unit,colors[2])}`;
      const view=stats([['8월 값 − 2월 값',(dif>0?'+':'')+f(dif)+unit],['해역',seas[sea]]])+
       table(['2025년'+unit,'2월','8월'],pairs.map(([x,y],i)=>[i===sea?'<strong>✓ '+seas[i]+'</strong>':seas[i],f(x),f(y)]))+
       stacked+(field===2?info('표에 보이는 1 psu 차이가 작아 보인다면 수치도 함께 보세요. 여름 강수와 강물의 유입은 어떤 영향을 줄까요?'):'');
      return {view,key:sea+'-'+field,note:`2025년 ${seas[sea]} ${fields[field]} · 2월 ${f(a)} → 8월 ${f(b)}${unit}`};
    }};
}

export function flow(){
  const edges=['남쪽 바다 · 저위도','서쪽 연안 · 아시아 쪽','북쪽 바다 · 중위도','동쪽 연안 · 아메리카 쪽'];
  const arrows=['서쪽 ←','북쪽 ↑','동쪽 →','남쪽 ↓'];
  const currents=['북적도 해류','구로시오(쿠로시오) 해류','북태평양 해류','캘리포니아 해류'];
  const hints=['북동 무역풍은 북동쪽에서 남서쪽으로 불어요. 해류의 동서 방향을 보세요.','남쪽에서 온 물이 아시아 대륙을 만나면 북태평양 안에서 어느 쪽으로 꺾여야 할까요?','편서풍은 서쪽에서 동쪽으로 불어요.','북쪽 바다에서 도착한 물이 아메리카 연안을 따라 어디로 흘러야 출발점으로 돌아갈까요?'];
  return {title:'표류 부표의 한 바퀴',
    guide:'북태평양 아열대 바다의 흐름을 완성하세요. 동서로 부는 바람을 먼저 보고, 대륙에 막힌 바닷물이 해안을 따라 어디로 갈지 정하세요.',
    controls:edges.map((label,i)=>`<b>${i+1} · ${label}</b>${tags('side'+i,arrows,-1)}`).join(''),
    question:'부표를 서쪽과 동쪽으로 보낸 바람을 하나씩 쓰고, 연안에서 방향을 바꾼 까닭을 덧붙이세요.',
    goal:1,capture:'부표가 처음으로 돌아오면 경로를 담아 주세요.',
    source:'지학사 112~113쪽 그림 11 · 북태평양 아열대 순환의 방향만 나타낸 경로도',
    draw(s){
      const dir=edges.map((_,i)=>s['side'+i]);
      const bad=dir.findIndex((n,i)=>n!==i);
      const label=i=>`<span class="${dir[i]===i?'l-good':''}"><b>${i+1} · ${arrows[dir[i]]||'?'}</b>${dir[i]===i?currents[i]:'방향 선택'}</span>`;
      const view=`<div class="l-path">${label(2)}${label(1)}<strong>북태평양<br>아열대</strong>${label(3)}${label(0)}
        <img src="/art/buoy.webp" alt="" class="${bad===-1?'l-float':''}"></div>
        ${info(bad===-1?'부표가 한 바퀴 돌아왔어요. 아시아 쪽에서 북쪽으로, 아메리카 쪽에서 남쪽으로 흐르면서 시계 방향을 이뤄요.':`<b>${bad+1}번 구간에 주목!</b> ${hints[bad]}`)}
        <div class="l-route">${currents.filter((_,i)=>bad===-1||i<bad).join(' → ')}${bad===-1?' → 출발점 도착':''}</div>
        ${bad===-1?'<button type="button" data-replay>부표 다시 띄우기</button>':''}`;
      return {view,key:'route',tip:bad===-1?'':'네 구간을 모두 연결해 주세요.',note:bad===-1?currents.join(' → ')+' · 시계 방향':''};
    },
    install({on,render}){
      on('click',e=>{if(e.target.hasAttribute('data-replay'))render()});
    }};
}

export function climate(){
  const names=['두 해류가 흐를 때','서쪽 난류가 약해지면','동쪽 한류가 약해지면','두 해류 모두 약해지면'];
  return {title:'같은 위도의 두 도시, 다른 여름',
    guide:'따뜻한 물과 찬물을 같은 양만큼 맞바꾸면 수온 차가 줄어들까요? 모형으로 먼저 확인한 뒤, 해류가 약해질 때 두 도시의 여름을 예상해 보세요.',
    controls:`<b>1 · 저위도와 고위도에서 오가는 물</b>
      ${range('swap','각각 10컵 중 교환할 양',0,0,4,1,'컵')}
      ${info('저위도는 30 ℃, 고위도는 10 ℃인 물이 각각 10컵씩 있어요. 같은 질량의 물을 서로 바꾸고 잘 섞어요. 바깥으로 열이 나가지 않는다고 가정해요.')}
      <b>2 · 같은 위도의 연안 두 곳</b>${tags('change',names)}
      ${info('바람과 육지의 조건은 같고 주변 바닷물의 영향만 달라진다고 가정해요. 실제 기후는 여러 요인이 함께 작용해요.')}
      <details><summary>기온과 습도가 함께 다른 이유는?</summary><p>따뜻한 바다는 공기를 데우고 물이 더 잘 증발하게 해요. 차가운 바다는 공기를 식히고 수증기 공급을 줄일 수 있어요. 이때 상대 습도가 반드시 내려가는 것은 아니에요.</p></details>`,
    question:'한쪽 해류가 약해질 때 그 지역의 여름 기온이 어떻게 달라질지, 어떤 물이 덜 들어오는지와 연결해 보세요.',
    source:'지학사 113~115쪽 열 이동 및 A·B 연안 사례. 물 교환과 해류 약화는 서로 다른 가상 실험.',
    draw({change,swap}){
      const warm=change&1,cool=change&2;
      const a=warm?'기온 하락 예상':'난류 유지',b=cool?'기온 상승 예상':'한류 유지';
      const low=30-2*swap,high=10+2*swap;
      const view=`<b>1 · 두 바다의 모형 수온</b>
        ${bar('저위도',low,30,low+' ℃',colors[2])}${bar('고위도',high,30,high+' ℃',colors[1])}
        ${info(`수온 차는 처음 20 ℃에서 지금 ${low-high} ℃예요. ${swap?'물의 양은 그대로지만 저위도 쪽은 식고 고위도 쪽은 따뜻해졌어요.':'한 컵씩 바꿔 가며 수온 차를 비교해요.'}`)}
        <b>2 · 교과서에 제시된 여름철 평균 기온</b>
        ${bar('A · 서쪽',28.7,35,'28.7 ℃',colors[2])}${bar('B · 동쪽',25.6,35,'25.6 ℃',colors[1])}
        ${table(['비교','A 연안','B 연안'],[['해류','구로시오','캘리포니아'],['공급되는 물','따뜻한 물','차가운 물'],['습도 사례','높음','낮음']])}
        <b>선택한 상황의 변화 예상</b>${stats([['A · 서쪽',a],['B · 동쪽',b]])}
        ${info(change?'위쪽 막대 두 개는 원래 사례의 기온이에요. 해류가 약해진 뒤의 정확한 기온이나 습도는 주어진 자료만으로 계산할 수 없어요.':'여름철 평균 기온 차는 3.1 ℃예요. 두 도시가 태평양의 어느 쪽 연안인지 먼저 확인하세요.')}`;
      const climateNote=change?`${names[change]} · A ${a}, B ${b}`:'원래 사례 · A 28.7 ℃, B 25.6 ℃ · 차 3.1 ℃';
      return {view,key:change+'-'+swap,note:`모형 ${swap}컵 교환, 수온 차 ${low-high} ℃ / ${climateNote}`};
    }};
}
