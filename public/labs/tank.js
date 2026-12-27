import {tags,range,info,table,profile,f,sum,colors,downloadCSV} from './ui.js';
import {thermometer} from './sensor.js';

const depths=[1,3,5,7,9];
const stages=['처음','가열 10분','바람 3분 뒤'];
const winds=['없음','약','중','강'];
const heats=['약','중','강'];
const empty=()=>depths.map(()=>null);
const valid=n=>Number.isFinite(n)&&n>=0&&n<=60;

function simulate(heat,wind) {
  // Equal-volume samples. Heating is stronger near the surface.
  const gain=[5.3,2.6,1.2,.5,.2].map(x=>x*[.6,1,1.4][heat]);
  const warm=gain.map(x=>20+x);
  const end=gain.map(x=>20+1.3*x);
  const mixed=[1,2,3,4][wind];
  const mean=sum(end.slice(0,mixed))/mixed;
  const final=end.map((v,i)=>i<mixed?mean:v);
  return [depths.map(()=>20),warm,final];
}

function capturePanel(){
  return `<section class="l-instrument" aria-label="수조 실험 방법과 무선 온도 센서">
    <div class="l-line l-modes">
      ${tags('real',['가상 실험','직접 측정'])}
      <button type="button" data-ble="gdx">버니어 온도 센서 연결</button>
      <button type="button" data-disconnect hidden>연결 끊기</button>
    </div>
    <p data-bt-status role="status"></p>
    <div data-real hidden>
    <div class="l-monitor" data-monitor hidden>
      <div class="l-meter">
        <span data-device>실시간 수온</span>
        <b data-temp>— ℃</b>
        <small data-recent>첫 측정 대기 중</small>
      </div>
      <div class="l-read">
        <span>센서 끝을 표시된 깊이에 놓고 값이 안정되면 기록하세요.</span>
        <button type="button" data-sample disabled>처음 · 1 cm 기록</button>
        <small role="status" data-last>수온표에서 기록할 칸을 바꿀 수 있어요.</small>
      </div>
    </div>
    <div class="l-line"><b>실측 수온표 (℃) <small data-progress>0 / 15</small></b><button type="button" data-download>CSV 내보내기</button></div>
    <div class="l-table l-real"><table><thead><tr><th>깊이</th>${depths.map(x=>`<th>${x} cm</th>`).join('')}</tr></thead>
    <tbody>${stages.map((s,i)=>`<tr><th scope="row">${s}</th>${depths.map((d,j)=>`<td><input aria-label="${s} ${d} cm 수온" type="number" min="0" max="60" step="0.1" inputmode="decimal" data-cell="${i}-${j}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p>같은 깊이 3곳 이상에서 처음, 가열 10분 뒤, 추가 3분 뒤의 수온을 기록하세요. 센서를 옮길 때 물이 섞이지 않도록 천천히 움직여요. 직접 입력도 가능해요.</p>
    <details><summary>센서 연결 도움말과 PASCO 온도계</summary>
      <p>버니어 Go Direct 온도 센서(GDX-TMP)의 전원 버튼을 한 번 누르세요. 빨간불이 깜박일 때 ‘버니어 온도 센서 연결’을 누르고 라벨과 같은 번호를 고르세요. 연결하면 초록불이 깜박여요.</p>
      <p>목록에 없으면 다른 기기나 Graphical Analysis에서 연결을 끊고 다시 시도하세요. 학교 기기의 블루투스 권한도 확인하세요. <a href="https://www.vernier.com/manuals/gdx-tmp/" target="_blank" rel="noopener">제조사 설명서 ↗</a></p>
      <button type="button" data-ble="pasco">PASCO 준비</button>
      <p>온도계는 한 대씩 연결해요. PASCO는 ‘준비’를 누르면 외부 esm.sh에서 교육·비상업용 공개 모듈을 불러와요. <a href="/labs/vendor/pasco-license.txt" target="_blank" rel="noopener">사용 조건</a></p>
    </details>
    <details><summary>CSV 가져오기</summary><p>‘CSV 내보내기’로 양식을 받으세요. 첫 행은 그대로 두고 두 번째 행부터 깊이(cm), 처음, 가열 뒤, 바람 뒤 수온을 한 줄에 하나씩 넣으세요. 불러오면 현재 표를 덮어써요.</p>
    <input type="file" accept=".csv,text/csv" aria-label="측정 자료 CSV 열기" data-import><p role="status" data-import-tip></p></details>
    <p class="l-info">교사가 준비한 시연에서만 관찰하세요. 가열 중인 등은 만지지 않고 전기 기기와 물은 떨어뜨려 두세요. 센서의 방수 범위는 제품 설명서를 따르세요.</p>
    </div>
  </section>`;
}

export function tank(){
  let realRows=stages.map(empty), toggle;
  return {
    title:'바람이 물을 어디까지 섞을까?',
    guide:'수면 위에서 적외선등으로 10분 동안 가열하고, 등을 켜 둔 채 3분 더 두어요. 등 세기를 같게 하고 바람이 없을 때와 강할 때를 비교하세요.',
    before:capturePanel(),
    controls:`<b>적외선등의 세기</b>${tags('heat',heats,1)}<b>마지막 3분 동안의 바람</b>${tags('wind',winds,1)}
      <div data-clock>${range('t','가상 수조의 시간',13,0,13,1,'분')}
      <div class="l-line"><button type="button" data-run>처음부터 재생</button><button type="button" data-end>13분 뒤 보기</button></div></div>
      ${info('수면에서 잰 깊이 1·3·5·7·9 cm에서 수온을 비교해요. 바람이 강해질수록 위쪽의 수온이 비슷한 구간은 어디까지 내려갈까요?')}
      <details><summary>등과 선풍기는 무엇에 해당할까요?</summary><p>적외선등은 바다에 도달하는 태양 에너지, 선풍기는 바다 위의 바람에 해당해요. 수조가 실제 바다처럼 깊은 것은 아니므로 세 층이 모두 생긴다고 단정할 수 없어요.</p></details>`,
    source:'제공 자료 127~129쪽 연직 수온 실험 및 지학사 107~108쪽을 참고한 가상 모형. 실측값은 별도 입력.',
    question:'등의 세기가 같을 때 바람은 깊이에 따른 수온 차에 어떤 영향을 주었나요? 직접 측정했다면 가상 실험과도 비교해 보세요.',
    capture:'등의 세기를 유지하고 바람만 바꿔 두 결과를 담아 보세요. 실측 1회와 가상 1회를 비교해도 좋아요.',
    install(context){
      const {find,on,state,render,signal}=context;
      let tick;
      const run=find('[data-run]'), slider=find('[data-key="t"]');
      function advance(t){
        slider.value=state.t=t;
        slider.closest('label').querySelector('output').textContent=t+'분';
        if(t===13)stop();
        render();
      }
      function stop(){
        clearInterval(tick);tick=null;
        run.textContent=state.t===13?'처음부터 재생':'이어서 재생';
      }
      on('click',e=>{
        if(e.target===run){
          if(tick){stop();return}
          if(state.t===13)advance(0);
          run.textContent='잠시 멈춤';
          tick=setInterval(()=>advance(Math.min(state.t+1,13)),610);
        }
        if(e.target.hasAttribute('data-end'))advance(13);
      });
      on('input',e=>{if(e.target===slider)stop()});
      const cell=(r,c)=>find(`[data-cell="${r}-${c}"]`);
      let r=0,c=0;
      const choose=(i,j)=>{
        cell(r,c).classList.remove('l-active-cell');
        [r,c]=[i,j];cell(r,c).classList.add('l-active-cell');
        const scroller=find('.l-real');
        if(scroller.scrollWidth>scroller.clientWidth){
          const box=scroller.getBoundingClientRect(),target=cell(i,j).getBoundingClientRect();
          const label=scroller.querySelector('th').offsetWidth;
          if(target.right>box.right-4)scroller.scrollLeft+=target.right-box.right+4;
          else if(target.left<box.left+label+4)scroller.scrollLeft+=target.left-box.left-label-4;
        }
        find('[data-sample]').textContent=`${stages[i]} · ${depths[j]} cm ${realRows[i][j]===null?'기록':'다시 기록'}`;
      };
      choose(0,0);
      on('focusin',e=>{if(e.target.dataset.cell)choose(...e.target.dataset.cell.split('-').map(Number))});
      on('input',e=>{
        if(!e.target.dataset.cell)return;
        const [i,j]=e.target.dataset.cell.split('-').map(Number),n=e.target.valueAsNumber;
        realRows[i][j]=valid(n)?n:null;
        choose(i,j);
        render();
      });
      on('click',e=>{
        if(!e.target.hasAttribute('data-download'))return;
        const csv=['cm,initial,heated,wind',...depths.map((d,j)=>[d,...realRows.map(row=>row[j])].join(','))].join('\r\n');
        downloadCSV('tank.csv',csv);
      });
      on('change',async e=>{
        if(!e.target.hasAttribute('data-import'))return;
        const file=e.target.files?.[0];if(!file)return;
        const msg=find('[data-import-tip]');e.target.value='';
        try{
          if(file.size>8000)throw Error();
          const lines=(await file.text()).trim().split(/\r?\n/);
          if(signal.aborted)return;
          if(lines.length!==6||lines[0].trim()!=='cm,initial,heated,wind')throw Error();
          const rows=stages.map(empty);
          lines.slice(1).forEach((line,j)=>{
            const parts=line.split(',').map(x=>x.trim());
            if(parts.length!==4||Number(parts[0])!==depths[j])throw Error();
            parts.slice(1).forEach((x,i)=>{
              if(!x)return;
              const v=Number(x);if(!valid(v))throw Error();rows[i][j]=Number(f(v));
            });
          });
          realRows=rows;
          rows.forEach((row,i)=>row.forEach((v,j)=>cell(i,j).value=v??''));
          choose(r,c);find('[data-last]').textContent='CSV로 교체한 표에 기록해요.';
          msg.textContent='측정표를 불러왔어요.';render();
        }catch{msg.textContent='양식과 깊이 순서, 수온 범위(0~60 ℃)를 확인하세요. 기존 표는 유지했어요.'}
      });
      let wasReal=false;
      toggle=real=>{
        if(wasReal&&!real)disconnect();
        if(real&&!wasReal)stop();
        find('[data-progress]').textContent=`${realRows.flat().filter(valid).length} / 15`;
        find('[data-clock]').hidden=!!real;
        find('[data-real]').hidden=!real;wasReal=!!real;
      };
      const disconnect=thermometer(context,value=>{
        const n=Number(f(value));
        cell(r,c).value=n;realRows[r][c]=n;
        find('[data-last]').textContent=`${stages[r]} · ${depths[c]} cm에 ${f(n)} ℃ 기록 완료`;
        choose(c===4?Math.min(2,r+1):r,c===4&&r<2?0:Math.min(4,c+1));render();
      },()=>{
        if(!state.real)find('[data-key="real"][data-select="1"]').click();
      });
      return ()=>{stop();disconnect()};
    },
    draw({real,heat,wind,t}){
      toggle(real);
      const rows=real?realRows:simulate(heat,wind);
      const depthsUsed=depths.map((d,i)=>rows.every(row=>row[i]!==null)?i:-1).filter(i=>i!==-1);
      const [initial,warm,end]=rows;
      const points=rows.flat().filter(x=>x!==null);
      const lo=real&&points.length?Math.max(0,Math.floor(Math.min(...points))-1):18;
      const hi=real&&points.length?Math.ceil(Math.max(...points))+1:30;
      const step=Math.ceil((hi-lo)/5);
      const moving=!real&&t<13;
      const live=moving?warm.map((v,i)=>t<=10?20+(v-20)*t/10:v+(end[i]-v)*(t-10)/3):end;
      const curves=[[moving?t+'분':wind?'바람 뒤':'추가 가열 뒤',live,colors[0]],...(!moving||t>10?[['가열 10분',warm,colors[2]]]:[]),['처음',initial,colors[1]]];
      const display=a=>a.map(x=>x==null?'—':f(x));
      const profileText=profile(curves,depths,[lo,lo+step*5,step],'cm');
      const status=t===0?'시작 전':t<=10?'가열 중':wind?'가열과 바람':'추가 가열';
      const view=`<b>${real?'우리 모둠의 실측':`가상 수조 · ${moving?status:'13분 뒤 결과'}`} (℃)</b>${profileText}
        ${real?'':table(['깊이','처음','10분',moving?'현재':'13분'],depths.map((d,j)=>[d+' cm',...display([initial[j],t<10?null:warm[j],live[j]])]))}
        ${real?info('표에 기록한 수온이 그래프에 표시돼요. 측정 범위는 0~60 ℃예요.'):info('표면에 가까울수록 더 데워지고, 바람을 받으면 위쪽의 물이 섞이도록 만든 모형이에요. 실제 수온은 기구와 주변 환경에 따라 달라요.')}`;
      const sig=rows.map(row=>display(row).join(',')).join(' → ');
      const ready=!moving&&(!real||depthsUsed.length>=3);
      return {view,key:[real,heat,wind,sig].join(),tip:ready?'':moving?'13분 뒤의 최종 결과를 담을 수 있어요.':'같은 깊이 3곳 이상에서 세 시점을 모두 기록하세요.',
        note:ready?`${real?'실측':'모형'} 등 ${heats[heat]}·바람 ${winds[wind]} (1·3·5·7·9 cm, ℃) 처음→10분→13분 ${sig}`:''};
    }
  };
}
