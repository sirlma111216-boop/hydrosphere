import godirect from './vendor/godirect.js';

const celsius = unit => /^(°?c|℃|degc|celsius|degrees?celsius)$/i.test(String(unit).replace(/\s/g,''));
const available = () => window.isSecureContext && navigator.bluetooth?.requestDevice;
const closeGdx = device => {
  if(device?.opened) device.close().catch(()=>{});
};

export function thermometer({find,on,signal}, record) {
  const message=find('[data-bt-status]'), write=find('[data-sample]');
  const vernier=find('[data-ble="gdx"]'), pasco=find('[data-ble="pasco"]'), end=find('[data-disconnect]');
  const display=find('[data-temp]');
  let current=null, release, timer, seq=0, watchdog, lib;
  const reset=text=>{
    seq++;
    clearTimeout(timer);clearTimeout(watchdog);
    release?.();release=undefined;
    current=null;display.textContent='— ℃';write.disabled=true;end.disabled=true;
    message.textContent=text;
    vernier.disabled=pasco.disabled=!available();
  };
  const show=(n,t)=>{
    if(seq!==t||typeof n!=='number'||!Number.isFinite(n)||n<0||n>60)return;
    current=n;
    write.disabled=false;display.textContent=n.toFixed(1)+' ℃';
    message.textContent='값이 안정되면 선택한 칸에 기록하세요.';
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>reset('최근 측정값이 없어 연결을 닫았어요. 다시 연결하세요.'),10000);
  };
  reset(available()?'기기 한 대를 선택하세요.':'이 환경에서는 웹 블루투스를 쓸 수 없어요. 측정표에 값을 직접 입력하세요.');
  on('click',async e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b===end){reset('연결을 닫았어요.');return}
    if(b===write&&current!=null){record(current);return}
    if(!(b===vernier||b===pasco)||!available())return;
    vernier.disabled=pasco.disabled=true;
    end.disabled=false;
    const t=++seq;
    message.textContent='기기를 선택하고 연결을 기다리세요.';
    try{
      if(b===vernier){
        // selectDevice() must run within a user gesture.
        const device=await godirect.selectDevice(true);
        if(t!==seq){closeGdx(device);return}
        release=()=>closeGdx(device);
        device.on('device-closed',()=>{if(t===seq)reset('센서 연결이 끊겼어요.')});
        const sensor=device.sensors.find(s=>s.enabled&&celsius(s.unit));
        if(!sensor){reset('활성화된 섭씨 온도 채널이 없어요. Go Direct 온도계를 선택하세요.');return}
        message.textContent='Vernier 연결됨 · 첫 수온을 기다리는 중';
        watchdog=setTimeout(()=>reset('온도를 받지 못했어요. 온도계와 측정 범위를 확인하세요.'),15000);
        sensor.on('value-changed',s=>show(s.value,t));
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
        message.textContent='PASCO 연결됨 · 첫 수온을 기다리는 중';
        const poll=async ()=>{
          if(seq!==t)return;
          try{
            show(await device.readData('Temperature'),t);
            if(t===seq)timer=setTimeout(poll,1000);
          }catch{if(t===seq)reset('수온을 읽지 못했어요. 온도 채널을 확인하고 다시 연결하세요.')}
        };
        watchdog=setTimeout(()=>reset('온도를 받지 못했어요. 온도계와 측정 범위를 확인하세요.'),15000);
        poll();
      }
    }catch(err){
      if(t===seq)reset(err.name==='NotFoundError'?'기기 선택을 취소했어요.':(b===pasco&&!lib?'PASCO 모듈을 열지 못했어요. 학교망에서 esm.sh 접속을 확인하세요.':'연결 실패 · 다른 앱의 센서 연결을 끊고 블루투스와 권한을 확인하세요.'));
    }
  });
  window.addEventListener('pagehide',()=>reset('연결을 닫았어요.'),{signal});
  return ()=>reset('');
}
