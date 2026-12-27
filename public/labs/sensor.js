import godirect from './vendor/godirect.js';
import {f} from './ui.js';

// Same BLE service and advertised names as Vernier's selectDevice(true).
// Split selection and open so a failed handshake can release the GATT link.
const gdxOptions={filters:[{namePrefix:'GDX'}],optionalServices:['d91714ef-28b9-4f91-ba16-f0d9a604f112']};
const celsius = unit => /^(?:[°º˚]?c|℃|degc|celsius|degrees?celsius)$/i.test(String(unit).replace(/\s/g,''));
const available = () => window.isSecureContext && typeof navigator.bluetooth?.requestDevice==='function';
const advice='Go Direct 온도 센서의 전원을 켜고 라벨과 같은 번호를 선택하세요.';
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

export function thermometer({find,on,signal}, record,enterReal) {
  const message=find('[data-bt-status]'), write=find('[data-sample]');
  const vernier=find('[data-ble="gdx"]'), pasco=find('[data-ble="pasco"]'), end=find('[data-disconnect]');
  const display=find('[data-temp]'), recent=find('[data-recent]'), monitor=find('[data-monitor]');
  const identity=find('[data-device]');
  let current=null, release, timer, seq=0, watchdog, lib, stale, lastTime=0, history=[];
  const invalidate=()=>{
    clearTimeout(stale);
    current=null;write.disabled=true;
    display.textContent='— ℃';history=[];
    recent.textContent='새 측정값 대기 중';
  };
  const reset=(text=advice)=>{
    seq++;
    clearTimeout(timer);clearTimeout(watchdog);
    const done=release;release=undefined;
    invalidate();monitor.hidden=true;end.hidden=true;
    message.textContent=available()?text:unsupported;
    vernier.hidden=false;
    vernier.disabled=pasco.disabled=!available();
    if(done){
      const t=seq;
      vernier.disabled=pasco.disabled=true;
      Promise.resolve(done()).catch(()=>{}).finally(()=>{
        if(t===seq)vernier.disabled=pasco.disabled=!available();
      });
    }
  };
  const show=(n,t)=>{
    if(seq!==t)return;
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>reset('최근 측정값이 없어 연결을 닫았어요. 다시 연결하세요.'),10000);
    if(!Number.isFinite(n)||n<0||n>60){
      invalidate();
      message.textContent='수온표에 기록할 수 있는 범위는 0~60 ℃예요. 센서 위치와 수온을 확인하세요.';
      if(Number.isFinite(n))display.textContent=f(n)+' ℃';
      return;
    }
    current=n;lastTime=performance.now();
    history.push({at:lastTime,n});
    history=history.filter(x=>lastTime-x.at<=5000).slice(-32);
    const values=history.map(x=>x.n);
    write.disabled=false;display.textContent=f(n)+' ℃';
    recent.textContent=`최근 5초 · ${f(Math.min(...values))}~${f(Math.max(...values))} ℃`;
    const status='연결됨 · 실시간 수온을 받고 있어요.';
    if(message.textContent!==status)message.textContent=status;
    clearTimeout(stale);
    stale=setTimeout(()=>{
      if(t!==seq)return;
      invalidate();message.textContent='수온 수신이 늦어져 새 값을 기다리고 있어요.';
    },expire);
  };
  const waiting=name=>{
    identity.textContent=name;monitor.hidden=false;
    message.textContent='연결됨 · 센서의 첫 수온을 기다리고 있어요.';
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>reset('수온을 받지 못했어요. 센서 전원을 확인하고 다시 연결하세요.'),15000);
  };
  reset();
  on('click',async e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b===end){reset('연결을 닫았어요.');return}
    if(b===write&&current!=null){
      if(performance.now()-lastTime<=expire)record(current);
      current=null;write.disabled=true;history=[];return;
    }
    if(!(b===vernier||b===pasco)||!available()||b.disabled)return;
    enterReal();
    vernier.disabled=pasco.disabled=true;
    vernier.hidden=true;end.hidden=false;
    const t=++seq;
    message.textContent='목록에서 내 센서를 선택한 뒤 연결을 허용하세요.';
    try{
      if(b===vernier){
        // Keep the chooser inside the trusted click, without waiting for any network request.
        const radio=await navigator.bluetooth.requestDevice(gdxOptions);
        if(t!==seq)return;
        message.textContent='버니어 온도 채널을 확인하고 있어요.';
        const device=await godirect.createDevice(radio,{open:false});
        if(t!==seq)return;
        const lost=()=>{if(t===seq)reset('센서 연결이 끊겼어요. 표는 유지돼요. 전원을 켜고 다시 연결하세요.')};
        const reading=s=>show(s.value,t);
        let sensor;
        release=()=>{
          device.off('device-closed',lost);
          sensor?.off('value-changed',reading);
          return closeGdx(device,radio);
        };
        device.on('device-closed',lost);
        watchdog=setTimeout(()=>reset('연결 시간이 길어졌어요. 다른 기기와의 연결을 끊고 다시 시도하세요.'),20000);
        device.keepValues=false;
        try{await device.open(false)}
        finally{if(t!==seq)clearInterval(device.deviceWriteInterval)}
        if(t!==seq){if(radio.gatt.connected)radio.gatt.disconnect();return}
        sensor=device.sensors.find(s=>celsius(s.unit));
        if(!sensor){reset('섭씨 온도 채널을 찾지 못했어요. Go Direct 온도 센서(GDX-TMP)를 선택하세요.');return}
        sensor.setEnabled(true);
        sensor.on('value-changed',reading);
        waiting(radio.name||'Vernier Go Direct');
        device.start(500);
      }else{
        if(!lib){
          message.textContent='PASCO용 공개 모듈 준비 중…';
          lib=await import('https://esm.sh/pasco-ble@0.3.70');
          if(t===seq){
            pasco.textContent='PASCO 기기 선택';
            reset('준비가 끝났어요. ‘PASCO 기기 선택’을 눌러 주세요.');
          }
          return;
        }
        const device=new lib.PASCOBLEDevice();
        const list=await device.scan();
        if(t!==seq)return;
        if(!list.length){reset('선택한 기기가 없어요.');return}
        await device.connect(list[0]);
        const close=()=>device.disconnect().catch(()=>{});
        if(t!==seq){close();return}
        release=close;
        if(!celsius(device.getMeasurementUnit('Temperature'))){reset('섭씨 Temperature 채널이 있는 PASCO 온도계를 선택하세요.');return}
        device.on('disconnected',()=>{if(t===seq)reset('센서 연결이 끊겼어요.')});
        waiting('PASCO Wireless Temperature');
        const poll=async ()=>{
          if(seq!==t)return;
          try{
            show(await device.readData('Temperature'),t);
            if(t===seq)timer=setTimeout(poll,1000);
          }catch{if(t===seq)reset('수온을 읽지 못했어요. 온도 채널을 확인하고 다시 연결하세요.')}
        };
        poll();
      }
    }catch(err){
      if(t!==seq)return;
      if(err.name==='NotFoundError')reset('기기를 선택하지 않았어요. 전원과 번호를 확인한 뒤 다시 연결하세요.');
      else if(['NotAllowedError','SecurityError'].includes(err.name))reset('블루투스 권한이 차단됐어요. 수업 주소를 새 탭에서 열고 사이트 권한을 확인하세요.');
      else if(b===pasco&&!lib)reset('PASCO 모듈을 열지 못했어요. 학교망에서 esm.sh 접속을 확인하세요.');
      else reset('연결 실패 · 다른 앱의 센서 연결을 끊고 블루투스와 권한을 확인하세요.');
    }
  });
  window.addEventListener('pagehide',()=>reset('연결을 닫았어요.'),{signal});
  return ()=>reset();
}
