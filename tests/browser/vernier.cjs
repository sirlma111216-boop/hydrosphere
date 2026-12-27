/* Optional browser test. From the project root:
 *   npm install --no-save --package-lock=false playwright
 *   npx playwright install chromium
 *   node tests/browser/vernier.cjs
 * An installed Chrome/Chromium (CHROME_PATH) can replace the browser download.
 * For local QA only. Read local public/ assets into an isolated Chrome context.
 * Only navigator.bluetooth is synthetic: the UI, BLE adapter, protocol queue, frame
 * parsing, sensor events and recording all use the unchanged browser app + SDK.
 *
 * Fixture contract follows VernierST/godirect-js 1.8.3, src/{godirect,Device,
 * constants,WebBluetoothDeviceAdapter}.js. Fake metadata/samples are NOT
 * device captures or assurance of firmware, radio or actual browser permissions.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const assets = path.resolve(__dirname, '../../public');
const origin = 'https://vernier-fixture.test';

function installVirtualThermometer() {
  const serviceID='d91714ef-28b9-4f91-ba16-f0d9a604f112';
  const commandID='f4bf14a6-c7d5-4b6d-8aa8-df1a7c83adcb';
  const responseID='b41e6675-a329-40e0-aa01-44d2f444babe';
  const diagnostic=window.gdxQA={errors:[],devices:[],requests:[],cancel:false,nextUnit:'°C',defaultMask:2};
  const check=(ok,msg)=>{
    if(!ok){diagnostic.errors.push(msg);throw Error(msg);}
  };
  const tag=bytes=>bytes.reduce((acc,b,i)=>i===3?acc:((acc+b)&255),0);
  const view=bytes=>new DataView(bytes.buffer);
  const str=(bytes,offset,text)=>bytes.set(new TextEncoder().encode(text),offset);

  function virtualGATT(){
    const {nextUnit:unit,defaultMask}=diagnostic;
    diagnostic.nextUnit='°C';
    const trace={unit,defaultMask,ops:[],chunks:[],packets:[],observations:[],connected:false,notifying:false};
    diagnostic.devices.push(trace);
    const device=Object.assign(new EventTarget(),{name:'GDX-TMP QA',id:'local-gdx-thermometer'});
    const writes=Object.assign(new EventTarget(),{uuid:commandID,properties:{write:true}});
    const reads=Object.assign(new EventTarget(),{uuid:responseID,properties:{notify:true}});
    let buffer=[],source=23.4,format=0x06,interval,active=false;
    function notify(bytes){
      if(!trace.connected)return;
      check(trace.notifying,'SDK did not call startNotifications');
      bytes[1]=bytes.length;
      bytes[3]=tag(bytes);
      trace.packets.push(bytes.length);
      for(let i=0;i<bytes.length;i+=20){
        // A notification's value must be an independent DataView. The SDK
        // reassembles larger metadata replies from the backing buffers.
        reads.value=view(bytes.slice(i,i+20));
        reads.dispatchEvent(new Event('characteristicvaluechanged'));
      }
    }
    function reading(){
      if(!active||!trace.connected)return;
      const single=format===0x08;
      const bytes=new Uint8Array(single?12:13);
      bytes[0]=0x20;
      bytes[4]=format;
      if(single)bytes[6]=1;
      else view(bytes).setUint16(5,2,true); // Bit 1 = channel 1.
      bytes[7]=1;
      view(bytes).setFloat32(single?8:9,source,true);
      trace.observations.push(source);
      notify(bytes);
    }
    function reply(req){
      const op=req[4];
      trace.ops.push(op);
      // Synthetic reply fields use the offsets parsed by Device.js. The SDK
      // matches command and counter at bytes 4 and 5 of non-measurement replies.
      const len=({0x10:12,0x55:64,0x56:4,0x51:4,0x50:148})[op]||1;
      const reply=new Uint8Array(6+len);
      reply[0]=0x98;
      reply[4]=op;
      reply[5]=req[2];
      const data=new DataView(reply.buffer,6);
      switch(op){
        case 0x1a: check(req.length===25,'init packet must be joined from two writes');break;
        case 0x10: data.setUint8(2,1);data.setUint8(10,88);break;
        case 0x55:
          str(reply,6,'GDX-TMP');str(reply,22,'QA00000001');
          str(reply,38,'GDX-TMP QA');break;
        case 0x56: data.setUint32(0,defaultMask,true);break;
        case 0x51: data.setUint32(0,2,true);break;
        case 0x50:
          check(req[5]===1,'unexpected sensor number');
          data.setUint8(0,1);data.setUint32(2,1,true);
          str(reply,14,'Temperature');str(reply,74,unit);
          data.setFloat64(100,0.1,true);data.setFloat64(108,-20,true);
          data.setFloat64(116,100,true);data.setUint32(124,100000,true);
          data.setUint32(128,10000000,true);data.setUint32(136,250000,true);
          data.setUint32(140,10000,true);
          break;
        case 0x1b: trace.period=view(req).getUint32(7,true);break;
        case 0x18:
          check(view(req).getUint32(7,true)===2,'wrong channel mask at start');
          active=true;break;
        case 0x19:
        case 0x54: active=false;clearInterval(interval);break;
        default:check(false,'unexpected command '+op);
      }
      setTimeout(()=>{
        if(!trace.connected)return;
        notify(reply);
        if(op===0x18){
          clearInterval(interval);
          check(trace.period===500000,'expected sampling every 500 ms');
          interval=setInterval(reading,trace.period/1000);
        }
      },3);
    }
    reads.startNotifications=async()=>{trace.notifying=true;return reads};
    reads.stopNotifications=async()=>{trace.notifying=false;return reads};
    writes.writeValue=async bytes=>{
      check(trace.connected,'write after disconnect');
      const part=bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      check(part.length<=20,'SDK sent oversized BLE chunk');
      trace.chunks.push(part.length);
      buffer.push(...part);
      if(buffer.length<buffer[1])return;
      const req=Uint8Array.from(buffer);
      buffer=[];
      check(req[0]===0x58&&req.length===req[1]&&tag(req)===req[3],'invalid SDK command frame');
      reply(req);
    };
    function disconnect(){
      if(!trace.connected)return;
      active=false;trace.connected=false;trace.notifying=false;
      device.gatt.connected=false;clearInterval(interval);
      device.dispatchEvent(new Event('gattserverdisconnected'));
    }
    const service={uuid:serviceID,getCharacteristics:async()=>[writes,reads]};
    device.gatt={
      connected:false,device,
      async connect(){trace.connected=this.connected=true;return this},
      async getPrimaryService(id){check(id===serviceID,'wrong service UUID');return service},
      disconnect,
    };
    diagnostic.drop=disconnect;
    diagnostic.measure=(n,type=0x06)=>{source=n;format=type;reading()};
    return device;
  }

  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{
    async getAvailability(){return true},
    async requestDevice(options){
      const activated=navigator.userActivation.isActive;
      diagnostic.requests.push({options,activated});
      check(activated,'expected browser user activation');
      check(options.optionalServices?.includes(serviceID)||options.filters?.some(f=>f.services?.includes(serviceID)),'service permission not requested');
      if(diagnostic.cancel){
        diagnostic.cancel=false;
        // Hold the chooser open so the test can inspect the pending UI.
        return new Promise((_,reject)=>{
          diagnostic.dismiss=()=>{
            delete diagnostic.dismiss;
            reject(new DOMException('User cancelled the chooser','NotFoundError'));
          };
        });
      }
      return virtualGATT();
    }
  }});
}

async function run(){
  const installed=[process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));
  const browser=await chromium.launch({headless:true,...(installed?{executablePath:installed}:{})});
  let page;
  try{
    const ctx=await browser.newContext({viewport:{width:1100,height:860},serviceWorkers:'block'});
    page=await ctx.newPage();
    page.setDefaultTimeout(9000);
    const errors=[], loaded=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(installVirtualThermometer);
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.origin!==origin)return r.abort();
      const file=path.resolve(assets,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(!file.startsWith(assets+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
      loaded.push(url.pathname);
      return r.fulfill({path:file});
    });
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.locator('[data-action="learn:4"]').first().click();
    await page.locator('.steps [data-action="move:2"]').first().click();
    const simulated=page.locator('[data-key="real"][data-select="0"]');
    const direct=page.locator('[data-key="real"][data-select="1"]');
    const connect=page.locator('[data-ble="gdx"]');
    const record=page.locator('[data-sample]');
    const disconnect=page.locator('[data-disconnect]');
    const firstCell=page.locator('[data-cell="0-0"]');
    const nextCell=page.locator('[data-cell="0-1"]');
    const waitForTemp=target=>page.waitForFunction(v=>{
      const text=document.querySelector('[data-temp]')?.textContent;
      return text?.includes(v)&&document.querySelector('[data-sample]')?.disabled===false;
    },target);
    const snapshot=()=>page.evaluate(()=>JSON.parse(JSON.stringify(window.gdxQA)));
    const readyToRetry=()=>page.waitForFunction(()=>
      document.querySelector('[data-ble="gdx"]')?.disabled===false &&
      document.querySelector('[data-sample]')?.disabled===true
    );

    // One click from simulation must reveal real measurements and launch the
    // chooser without clicking the mode selector or opening any disclosures.
    await connect.waitFor({state:'visible'});
    assert.equal(await simulated.getAttribute('aria-pressed'),'true');
    await page.evaluate(()=>{window.gdxQA.cancel=true});
    await connect.click();
    await page.waitForFunction(()=>typeof window.gdxQA.dismiss==='function');
    assert.equal(await direct.getAttribute('aria-pressed'),'true');
    assert.equal(await record.isDisabled(),true);
    await page.evaluate(()=>window.gdxQA.dismiss());
    await readyToRetry();
    assert.equal(await direct.getAttribute('aria-pressed'),'true');
    await firstCell.waitFor({state:'visible'});
    assert.equal((await snapshot()).requests.length,1);
    assert.equal((await snapshot()).devices.length,0);

    // The name still says "Temperature". Detect the wrong unit from the
    // parsed SDK metadata and close the device before it starts streaming.
    await page.evaluate(()=>{window.gdxQA.nextUnit='°F'});
    await connect.click();
    await page.waitForFunction(()=>{
      const dev=window.gdxQA.devices[0];
      return dev?.ops.includes(0x50)&&!dev.connected;
    });
    await readyToRetry();
    const invalid=(await snapshot()).devices[0];
    assert.equal(invalid.unit,'°F');
    assert(!invalid.ops.includes(0x18),'started a non-Celsius channel');
    assert.equal(await firstCell.inputValue(),'');
    console.log('PASS: simulation to direct mode, cancel, reject wrong units and release the device.');

    await connect.click();
    await waitForTemp('23.4');
    assert(loaded.includes('/labs/vendor/godirect.js'),'Vendor SDK was not loaded.');
    const first=(await snapshot()).devices[1];
    assert.deepEqual(first.ops.slice(0,8),[0x1a,0x10,0x55,0x56,0x51,0x50,0x1b,0x18]);
    assert.equal(first.period,500000,'500 ms in microseconds');
    assert.deepEqual(first.chunks.slice(0,2),[20,5]);
    assert(first.packets.includes(154)&&first.packets.includes(70));
    await record.click();
    assert.equal(await firstCell.inputValue(),'23.4');

    // Out-of-range sensor readings must invalidate even a previously usable
    // sample. Recovery should require neither a fresh connection nor a reload.
    await page.evaluate(()=>window.gdxQA.measure(61));
    await page.waitForFunction(()=>document.querySelector('[data-sample]')?.disabled===true);
    assert.equal((await snapshot()).devices[1].connected,true);
    assert.equal(await nextCell.inputValue(),'');
    assert.equal(await firstCell.inputValue(),'23.4');
    await page.evaluate(()=>window.gdxQA.measure(26.8,0x08));
    await waitForTemp('26.8');
    assert.equal((await snapshot()).requests.length,3);
    await nextCell.focus();
    await record.click();
    assert.equal(await nextCell.inputValue(),'26.8');
    await disconnect.click();
    await page.waitForFunction(()=>!window.gdxQA.devices[1].connected);
    await readyToRetry();
    const ended=(await snapshot()).devices[1];
    assert.deepEqual(ended.ops.slice(-2),[0x19,0x54]);
    console.log('PASS: actual SDK, 500 ms, fragmented BLE, 23.4 °C, disabled at 61 °C, recovered at 26.8 °C, stop and disconnect.');

    await connect.click();
    await waitForTemp('23.4');
    await page.evaluate(()=>window.gdxQA.drop());
    await readyToRetry();
    assert.equal(await firstCell.inputValue(),'23.4');
    assert.equal(await nextCell.inputValue(),'26.8');
    // There is still a Celsius channel, but it is not enabled by default.
    // SDK start() must receive an explicitly enabled sensor in this case.
    await page.evaluate(()=>{window.gdxQA.defaultMask=0});
    await connect.click();
    await waitForTemp('23.4');
    await simulated.click();
    await page.waitForFunction(()=>window.gdxQA.devices[3]?.connected===false);
    const report=await snapshot();
    assert.equal(report.devices.length,4);
    assert(report.devices.every(dev=>!dev.connected));
    assert(report.devices.slice(1).every(dev=>dev.period===500000));
    assert.deepEqual(report.errors,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS: unexpected GATT disconnect, data retention, explicit channel enable, reconnection and simulation cleanup.');
    console.log('Actual UI and unchanged SDK, virtual BLE only. Device trace:',report.devices.map(d=>({unit:d.unit,commands:d.ops.map(x=>x.toString(16)),periodUs:d.period,connected:d.connected})));
  }catch(e){
    if(page)console.error(await page.evaluate(()=>({
      status:document.querySelector('[data-bt-status]')?.textContent,
      temp:document.querySelector('[data-temp]')?.textContent,
      errors:window.gdxQA?.errors,devices:window.gdxQA?.devices.map(d=>({ops:d.ops,connected:d.connected}))
    })).catch(()=>{}));
    throw e;
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
