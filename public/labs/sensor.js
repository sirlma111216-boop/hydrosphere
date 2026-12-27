import godirect from './vendor/godirect.js';
import {downloadCSV,f,profile} from './ui.js';
import {trend} from './trend.js';

// Same BLE service and advertised names as Vernier's selectDevice(true).
// Split selection and open so a failed handshake can release the GATT link.
const gdxOptions={filters:[{namePrefix:'GDX'}],optionalServices:['d91714ef-28b9-4f91-ba16-f0d9a604f112']};
const celsius = unit => /^(?:[°º˚]?c|℃|degc|celsius|degrees?celsius)$/i.test(String(unit).replace(/\s/g,''));
const available = () => window.isSecureContext && typeof navigator.bluetooth?.requestDevice==='function';
const advice='한 모둠에서 버니어 온도 센서를 최대 4대까지 연결해요. 센서마다 라벨 번호를 확인하세요.';
const unsupported='이 환경에서는 웹 블루투스를 사용할 수 없어요. Chrome 또는 Edge에서 수업 주소를 직접 열거나 ‘직접 측정’에서 수온을 입력하세요.';
const expire=3500;

async function closeGdx(device,radio) {
  // SDK 1.8.3 only clears its command pump on a normal close.
  try {
    if(device.opened&&radio.gatt.connected)await device.close();
  }catch{/* A dropped link can no longer acknowledge the stop command. */}
  finally{
    clearInterval(device.deviceWriteInterval);
    if(radio.gatt.connected)radio.gatt.disconnect();
  }
}

const palette=['#ce5028','#007f71','#295cca','#8743ad'];
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');

export function monitor(depths,stages) {
  return `<div class="l-rack-title"><b>고정식 수온 측정</b><span data-probe-count>0 / 4대</span></div>
    <p>센서 끝을 수면 아래 서로 다른 깊이에 고정하세요. 깊이를 선택하고 한 대씩 연결하면 동시에 측정해요. 실험 중에는 센서를 움직이지 마세요.</p>
    <div class="l-rack">${palette.map((color,i)=>`
      <div data-probe="${i}" style="--probe:${color}">
        <label><b>${i+1}번</b><select data-depth aria-label="${i+1}번 센서 깊이">${depths.map((d,j)=>`<option value="${d}" ${i===j?'selected':''}>${d} cm</option>`).join('')}</select></label>
        <span data-device>연결 전</span>
        <strong data-temp>— ℃</strong>
        <small data-recent></small>
        <div><button type="button" data-add-probe>연결</button><button type="button" data-remove-probe hidden>해제</button></div>
      </div>`).join('')}
    </div>
    <div data-monitor hidden>
      <div class="l-line l-track"><b data-timer></b><span data-spread hidden></span><button type="button" data-log>시간별 CSV</button></div>
      <div class="l-graphs">
        <section><b>시간에 따른 수온 변화</b><div data-live-chart></div></section>
        <section><b data-depth-label>현재 깊이별 수온</b><div data-live-profile></div></section>
      </div>
      <div class="l-moments">${stages.map((s,i)=>`<button type="button" data-moment="${i}" aria-pressed="${!i}">${s}</button>`).join('')}</div>
      <button type="button" data-sample disabled>처음 · 일괄 기록</button>
      <p data-last role="status">값이 안정되면 ‘처음’을 기록하고 가열을 시작하세요. 시간 그래프가 0초에서 다시 시작해요.</p>
      <div class="l-line"><small>10분에 수온을 기록하고 정해 둔 세기로 바람을 보내세요. 13분에 다시 기록하세요.</small><button type="button" data-new-run>새 실험</button></div>
    </div>`;
}

export function thermometer({find,on,signal},record,enterReal,clearTable) {
  const message=find('[data-bt-status]'), write=find('[data-sample]');
  const vernier=find('[data-ble="gdx"]'), pasco=find('[data-ble="pasco"]'), end=find('[data-disconnect]');
  const chart=find('[data-live-chart]'), depthChart=find('[data-live-profile]');
  const probes=palette.map((color,index)=>{
    const card=find(`[data-probe="${index}"]`);
    const get=key=>card.querySelector(`[data-${key}]`);
    return {index,color,card,select:get('depth'),depth:Number(get('depth').value),samples:[],
      temp:get('temp'),name:get('device'),status:get('recent'),add:get('add-probe'),remove:get('remove-probe'),
      phase:'empty',seq:0,n:null,at:0};
  });
  let start=null,frozen=null,started=false,refresh,lib;
  const occupied=()=>probes.filter(p=>p.phase!=='empty');
  const busy=()=>probes.some(p=>['opening','closing'].includes(p.phase));
  const fresh=p=>p.phase==='live'&&p.n!==null&&performance.now()-p.at<expire;
  const elapsed=()=>frozen??(start===null?0:(performance.now()-start)/1000);
  const canRecord=()=>occupied().length>0&&occupied().every(fresh);

  function draw(){
    const series=probes.filter(p=>p.samples.length||p.phase==='live'||p.phase==='lost').sort((a,b)=>a.depth-b.depth);
    const t=elapsed();
    find('[data-monitor]').hidden=!series.length;
    find('[data-log]').disabled=!series.some(p=>p.samples.length);
    if(!series.length)return;
    const paused=frozen!==null;
    find('[data-timer]').textContent=`${paused?'측정 종료':started?'실험 경과':'연결 점검'} · ${clock(t)}`;
    chart.innerHTML=trend(series,t);
    const values=series.map(p=>{
      if(!paused)return fresh(p)?p.n:null;
      const [at,n]=p.samples.at(-1)??[];
      return t-at<expire/1000?n:null;
    });
    const valid=values.filter(Number.isFinite);
    const lo=valid.length?Math.max(0,Math.floor(Math.min(...valid))-1):0;
    const step=valid.length?Math.max(1,Math.ceil((Math.max(...valid)+1-lo)/5)):6;
    const ds=series.map(p=>p.depth);
    const spread=find('[data-spread]');
    spread.hidden=series.length<2||values[0]===null||values.at(-1)===null;
    if(!spread.hidden){
      // Compare the two displayed readings, including their displayed rounding.
      const diff=Number(f(values[0]))-Number(f(values.at(-1)));
      spread.textContent=`${ds[0]} cm − ${ds.at(-1)} cm 수온 차  ${f(diff)} ℃`;
    }
    find('[data-depth-label]').textContent=paused?'종료 시 깊이별 수온':'현재 깊이별 수온';
    depthChart.innerHTML=profile([['수면 아래 깊이',values,'#175576']],ds,[lo,lo+step*5,step],'cm',undefined,Math.max(7,...ds));
    const visible=series.filter((p,j)=>values[j]!=null);
    depthChart.querySelectorAll('circle').forEach((c,i)=>c.setAttribute('fill',visible[i].color));
  }

  function update(){
    const active=occupied(),count=active.filter(fresh).length;
    const blocked=!available()||busy();
    const other=active.some(p=>p.pasco);
    vernier.disabled=blocked||!!active.length;
    vernier.hidden=!!active.length;
    end.hidden=!active.length;
    pasco.disabled=blocked||!!active.length;
    write.disabled=!canRecord();
    find('[data-probe-count]').textContent=`${count} / ${other?1:4}대 수신 중`;
    for(const p of probes){
      const empty=p.phase==='empty', lost=p.phase==='lost';
      p.select.disabled=!empty||!!p.samples.length;
      for(const option of p.select.options){
        option.disabled=probes.some(q=>q!==p&&q.depth===Number(option.value)&&(q.phase!=='empty'||q.samples.length));
      }
      p.add.hidden=(!empty&&!lost)||other;
      p.add.disabled=blocked||p.add.hidden;
      p.add.textContent=lost?'재연결':'연결';
      p.add.setAttribute('aria-label',`${p.index+1}번 · ${p.depth} cm 센서 ${p.add.textContent}`);
      p.remove.hidden=empty||p.phase==='closing';
      p.remove.setAttribute('aria-label',`${p.index+1}번 센서 해제`);
      p.card.dataset.phase=p.phase;
      if(empty)p.name.textContent=p.samples.length?'기록 보존 중':'연결 전';
      if(!fresh(p))p.temp.textContent='— ℃';
      p.status.textContent=({empty:other?'PASCO 단독 측정':'연결 가능',opening:'연결 중…',closing:'종료 중…',lost:'수신 끊김',live:p.reason||'실시간 측정'})[p.phase];
    }
    if(!active.length&&start!==null&&frozen===null)frozen=elapsed();
    clearInterval(refresh);
    if(active.length&&!signal.aborted)refresh=setInterval(draw,500);
    draw();
  }

  function gap(p){
    p.n=null;p.temp.textContent='— ℃';
    if(p.samples.length&&p.samples.at(-1)[1]!==null)p.samples.push([elapsed(),null]);
  }

  // Invalidate this connection before awaiting any SDK teardown. Other radios
  // keep their subscriptions and clock even while a chooser is open.
  function remove(p,text,lost=false){
    if(p.phase==='empty'||p.phase==='closing')return;
    const seq=++p.seq;
    clearTimeout(p.stale);clearTimeout(p.watch);clearTimeout(p.poll);
    const close=p.close;
    p.close=null;
    const keep=lost&&!p.pasco;
    if(keep||(frozen===null&&occupied().length>1))gap(p);
    p.n=null;
    p.phase='closing';
    if(text)message.textContent=text;
    update();
    Promise.resolve(close?.()).catch(()=>{}).finally(()=>{
      if(p.seq!==seq)return;
      p.phase=keep&&!p.forget?'lost':'empty';
      p.forget=false;
      if(p.phase==='empty'){p.id=null;p.pasco=false}
      update();
    });
  }
  function disconnect(){
    if(start!==null&&frozen===null)frozen=elapsed();
    for(const p of occupied()){
      if(p.phase==='closing')p.forget=true;
      else remove(p);
    }
    update();
    message.textContent=available()?'연결을 종료했어요. 이 화면에서 표와 그래프는 유지돼요.':unsupported;
  }
  function log(){
    const lines=probes.flatMap(p=>p.samples.filter(([,n])=>n!==null).map(([t,n])=>[t,p.index+1,p.depth,n]));
    lines.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    downloadCSV('tank-live.csv',['경과 시간(s),센서 번호,깊이(cm),수온(℃)',...lines.map(([t,id,d,n])=>[t.toFixed(3),id,d,f(n,2)].join(','))].join('\r\n'));
  }
  function resetTime(begin){
    start=occupied().length?performance.now():null;frozen=null;started=begin;
    for(const p of probes)p.samples=fresh(p)?[[0,p.n]]:[];
    update();
  }
  on('change',e=>{
    const p=probes.find(q=>q.select===e.target);
    if(!p)return;
    const d=Number(p.select.value),q=probes.find(q=>q.depth===d);
    if(!p.select.disabled&&(!q||!q.select.disabled)){
      if(q){q.depth=p.depth;q.select.value=p.depth}
      p.depth=d;
    }
    p.select.value=p.depth;
    update();
  });

  async function connect(p,usePasco){
    if(!available()||busy()||!['empty','lost'].includes(p.phase))return;
    const retry=p.phase==='lost';
    const t=++p.seq;
    const current=()=>p.seq===t&&!signal.aborted;
    const fail=(txt,keep=retry)=>{if(current())remove(p,`${p.index+1}번 · ${txt}`,keep)};
    const lost=()=>fail(usePasco?'연결이 끊겼어요. PASCO 기기를 다시 선택하세요.':'연결이 끊겼어요. 같은 번호를 다시 연결하거나 이 칸을 해제하세요.',true);
    const watch=(ms)=>{clearTimeout(p.watch);p.watch=setTimeout(lost,ms)};
    const waiting=name=>{
      p.name.textContent=name;
      message.textContent=`${p.index+1}번 센서의 첫 수온을 기다리고 있어요.`;
      watch(15000);
    };
    function show(n){
      if(!current())return;
      const first=p.phase!=='live';
      if(first){
        p.phase='live';
        message.textContent='연결한 센서가 함께 측정 중이에요. 각 번호와 고정 깊이를 확인하세요.';
        if(start===null)start=performance.now();
        if(frozen!==null){
          // Preserve real gaps if the last group of probes was stopped.
          for(const q of probes)if(q.samples.length)gap(q);
          frozen=null;
        }
      }
      watch(10000);
      clearTimeout(p.stale);
      if(!Number.isFinite(n)||n<0||n>60){
        gap(p);p.reason='범위 밖 · 0~60 ℃';update();return;
      }
      const wasMissing=p.n===null;
      p.n=n;p.reason='';p.at=performance.now();
      p.temp.textContent=f(n)+' ℃';
      p.samples.push([elapsed(),n]);
      if(first||wasMissing)update();
      else write.disabled=!canRecord();
      p.stale=setTimeout(()=>{
        if(!current())return;
        gap(p);p.reason='새 값 대기 중';update();
      },expire);
    }

    enterReal();
    p.phase='opening';p.pasco=usePasco;
    if(!retry)p.name.textContent='기기 선택';
    update();
    message.textContent='목록에서 센서 라벨과 같은 번호를 고르세요.';
    try{
      if(!usePasco){
        // Keep requestDevice directly inside each trusted button click.
        const radio=await navigator.bluetooth.requestDevice(gdxOptions);
        if(!current())return;
        if(probes.some(q=>q!==p&&q.id===radio.id)){
          fail('이미 연결한 센서예요. 다른 번호를 고르세요.');return;
        }
        if(retry&&p.id&&radio.id!==p.id){
          fail('끊긴 센서와 같은 번호를 고르세요. 교체하려면 먼저 해제하세요.');return;
        }
        p.id=radio.id;p.name.textContent=radio.name||'Go Direct';
        const device=await godirect.createDevice(radio,{open:false});
        if(!current())return;
        const reading=s=>show(s.value);
        let sensor;
        p.close=()=>{
          device.off('device-closed',lost);
          sensor?.off('value-changed',reading);
          return closeGdx(device,radio);
        };
        device.on('device-closed',lost);
        device.keepValues=false;
        p.watch=setTimeout(()=>fail('다른 기기의 연결을 끊고 다시 시도하세요.'),20000);
        try{await device.open(false)}
        finally{if(!current())clearInterval(device.deviceWriteInterval)}
        if(!current()){
          if(radio.gatt.connected&&!probes.some(q=>q.id===radio.id&&['opening','live'].includes(q.phase)))radio.gatt.disconnect();
          return;
        }
        sensor=device.sensors.find(s=>celsius(s.unit));
        if(!sensor){fail('섭씨 채널이 없어요. Go Direct 온도 센서(GDX-TMP)를 선택하세요.');return}
        sensor.setEnabled(true);
        sensor.on('value-changed',reading);
        waiting(radio.name||'Vernier Go Direct');
        device.start(500);
      }else{
        if(!lib){
          lib=await import('https://esm.sh/pasco-ble@0.3.70');
          if(current()){
            pasco.textContent='PASCO 기기 선택';
            remove(p,'준비가 끝났어요. ‘PASCO 기기 선택’을 눌러 주세요.');
          }
          return;
        }
        const device=new lib.PASCOBLEDevice();
        const list=await device.scan();
        if(!current())return;
        if(!list.length){fail('선택한 기기가 없어요.');return}
        await device.connect(list[0]);
        const close=()=>device.disconnect().catch(()=>{});
        if(!current()){close();return}
        p.close=close;
        if(!celsius(device.getMeasurementUnit('Temperature'))){fail('섭씨 Temperature 채널이 있는 PASCO 온도계를 선택하세요.');return}
        device.on('disconnected',lost);
        waiting('PASCO Wireless Temperature');
        const poll=async()=>{
          if(!current())return;
          try{
            show(await device.readData('Temperature'));
            if(current())p.poll=setTimeout(poll,1000);
          }catch{fail('온도 채널을 확인하고 다시 연결하세요.')}
        };
        poll();
      }
    }catch(err){
      if(err.name==='NotFoundError')fail('기기를 선택하지 않았어요. 전원과 번호를 확인하세요.');
      else if(['NotAllowedError','SecurityError'].includes(err.name))fail('블루투스 권한을 확인하고 수업 주소를 새 탭에서 여세요.');
      else if(usePasco&&!lib)fail('학교망에서 esm.sh 접속을 확인하세요.');
      else fail('다른 앱의 센서 연결을 끊고 블루투스와 권한을 확인하세요.');
    }
  }
  message.textContent=available()?advice:unsupported;
  update();
  on('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    if(b===end){disconnect();return}
    if(b.hasAttribute('data-log')){log();return}
    if(b.hasAttribute('data-new-run')){
      if(window.confirm('현재 시간 그래프와 수온표를 비울까요? 필요한 자료는 먼저 CSV로 저장하세요. 연결은 유지돼요.')){
        clearTable();resetTime(false);
      }
      return;
    }
    if(b===write){
      if(!canRecord()){update();return}
      const values=occupied().map(p=>({depth:p.depth,n:p.n}));
      if(record(values)&&!started)resetTime(true);
      return;
    }
    if(b===vernier||b===pasco){connect(probes[0],b===pasco);return}
    const p=probes.find(q=>q.add===b||q.remove===b);
    if(!p)return;
    if(b===p.remove)remove(p,'이 센서의 측정을 종료했어요.');
    else connect(p,false);
  });
  window.addEventListener('pagehide',disconnect,{signal});
  return disconnect;
}
