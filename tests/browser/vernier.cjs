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
 *
 * Reuse from Playwright before page.goto():
 *   const {installVirtualThermometer} = require('./tests/browser/vernier.cjs');
 *   await page.addInitScript(installVirtualThermometer);
 * After clicking connect for each new device, use page.evaluate(() => {
 *   window.gdxQA.measureAt(2, 24.6); // third physical device, 0-based
 *   window.gdxQA.dropAt(2);
 *   window.gdxQA.nextIndex = 2;     // select the same device on next click
 * });
 * By default a new device is chosen. A cancelled chooser consumes no device.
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
  const diagnostic=window.gdxQA={errors:[],devices:[],requests:[],cancel:false,
    nextUnit:'°C',defaultMask:2,nextIndex:null,peakConnections:0};
  const radios=[];
  const check=(ok,msg)=>{
    if(!ok){diagnostic.errors.push(msg);throw Error(msg);}
  };
  const tag=bytes=>bytes.reduce((acc,b,i)=>i===3?acc:((acc+b)&255),0);
  const view=bytes=>new DataView(bytes.buffer);
  const str=(bytes,offset,text)=>bytes.set(new TextEncoder().encode(text),offset);

  diagnostic.measureAt=(index,n,type=0x06)=>{
    check(radios[index]!==undefined,'unknown device '+index);
    radios[index].measure(n,type);
  };
  diagnostic.dropAt=index=>{
    check(radios[index]!==undefined,'unknown device '+index);
    radios[index].device.gatt.disconnect();
  };
  // Backwards-compatible controls for scripts operating on the last selection.
  diagnostic.measure=(n,type)=>diagnostic.measureAt(diagnostic.lastIndex,n,type);
  diagnostic.drop=()=>diagnostic.dropAt(diagnostic.lastIndex);

  function virtualGATT(index){
    const {nextUnit:unit,defaultMask}=diagnostic;
    diagnostic.nextUnit='°C';
    const id='local-gdx-thermometer-'+index;
    const serial='QA'+String(index+1).padStart(8,'0');
    const trace={id,serial,unit,defaultMask,ops:[],chunks:[],packets:[],observations:[],connected:false,notifying:false,connects:0};
    diagnostic.devices.push(trace);
    const device=Object.assign(new EventTarget(),{name:'GDX-TMP '+serial,id});
    const writes=Object.assign(new EventTarget(),{uuid:commandID,properties:{write:true}});
    let reads,buffer=[],source=23.4,format=0x06,interval,active=false;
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
          str(reply,6,'GDX-TMP');str(reply,22,serial);
          str(reply,38,device.name);break;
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
      async connect(){
        trace.connects++;
        if(this.connected)return this;
        // On reconnect the BluetoothDevice retains its id, but old notification
        // characteristics and their SDK listeners are no longer valid.
        reads=Object.assign(new EventTarget(),{uuid:responseID,properties:{notify:true}});
        reads.startNotifications=async()=>{trace.notifying=true;return reads};
        reads.stopNotifications=async()=>{trace.notifying=false;return reads};
        buffer=[];
        trace.connected=this.connected=true;
        diagnostic.peakConnections=Math.max(diagnostic.peakConnections,diagnostic.devices.filter(d=>d.connected).length);
        return this;
      },
      async getPrimaryService(id){check(id===serviceID,'wrong service UUID');return service},
      disconnect,
    };
    return {device,measure(n,type){source=n;format=type;reading()}};
  }

  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{
    async getAvailability(){return true},
    async requestDevice(options){
      const activated=navigator.userActivation.isActive;
      const request={options,activated};
      diagnostic.requests.push(request);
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
      const index=diagnostic.nextIndex??radios.length;
      diagnostic.nextIndex=null;
      check(Number.isInteger(index)&&index>=0&&index<=radios.length,'invalid selection '+index);
      if(index===radios.length)radios.push(virtualGATT(index));
      diagnostic.lastIndex=index;
      request.index=index;
      return radios[index].device;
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
    const openLab=()=>page.goto(origin+'/?lesson=4&stage=lab',{waitUntil:'domcontentloaded'});
    await openLab();
    const simulated=page.locator('[data-key="real"][data-select="0"]');
    const direct=page.locator('[data-key="real"][data-select="1"]');
    const connect=page.locator('[data-ble="gdx"]');
    const record=page.locator('[data-sample]');
    const disconnect=page.locator('[data-disconnect]');
    const additions=page.locator('[data-add-probe]:enabled:visible');
    const slot=i=>page.locator(`[data-probe="${i}"]`);
    const firstCell=page.locator('[data-cell="0-0"]');
    const nextCell=page.locator('[data-cell="1-0"]');
    const chart=page.locator('[data-live-chart] svg').first();
    // null = a dropped probe. Its remaining peers should keep streaming even
    // if the application disallows a partial recording while it is offline.
    const waitForTemps=(...values)=>page.waitForFunction(expected=>{
      const matched=expected.every((v,i)=>{
        if(v===null)return true;
        const text=document.querySelector(`[data-probe="${i}"] [data-temp]`)?.textContent;
        return Number(text?.match(/-?\d+(?:\.\d+)?/)?.[0])===v;
      });
      return matched&&(expected.includes(null)||document.querySelector('[data-sample]')?.disabled===false);
    },values);
    const measure=async(...row)=>{
      await page.evaluate(values=>values.forEach((n,i)=>{
        if(n!==null)window.gdxQA.measureAt(i,n);
      }),row);
      await waitForTemps(...row);
    };
    const checkRows=async(...rows)=>{
      const cells=await page.locator('[data-cell]').evaluateAll(inputs=>
        Object.fromEntries(inputs.map(el=>[el.dataset.cell,el.value===''?null:el.valueAsNumber]))
      );
      for(let r=0;r<3;r++)for(let c=0;c<5;c++){
        assert.equal(cells[r+'-'+c],rows[r]?.[c]??null,`row ${r}, ${c*2+1} cm`);
      }
    };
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
    await waitForTemps(23.4);
    assert(loaded.includes('/labs/vendor/godirect.js'),'Vendor SDK was not loaded.');
    const first=(await snapshot()).devices[1];
    assert.deepEqual(first.ops.slice(0,8),[0x1a,0x10,0x55,0x56,0x51,0x50,0x1b,0x18]);
    assert.equal(first.period,500000,'500 ms in microseconds');
    assert.deepEqual(first.chunks.slice(0,2),[20,5]);
    assert(first.packets.includes(154)&&first.packets.includes(70));
    await record.click();
    assert.equal(await firstCell.inputValue(),'23.4');
    await checkRows([23.4]);

    // Out-of-range sensor readings must invalidate even a previously usable
    // sample. Recovery should require neither a fresh connection nor a reload.
    await waitForTemps(23.4);
    await page.evaluate(()=>window.gdxQA.measureAt(1,61));
    await page.waitForFunction(()=>document.querySelector('[data-sample]')?.disabled===true);
    assert.equal((await snapshot()).devices[1].connected,true);
    assert.equal(await nextCell.inputValue(),'');
    assert.equal(await firstCell.inputValue(),'23.4');
    await page.evaluate(()=>window.gdxQA.measureAt(1,26.8,0x08));
    await waitForTemps(26.8);
    assert.equal((await snapshot()).requests.length,3);
    await record.click();
    assert.equal(await nextCell.inputValue(),'26.8');
    await checkRows([23.4],[26.8]);
    await page.evaluate(()=>window.gdxQA.measureAt(1,24.7));
    await waitForTemps(24.7);
    await chart.waitFor({state:'visible'});
    await record.click();
    await checkRows([23.4],[26.8],[24.7]);
    await disconnect.click();
    await page.waitForFunction(()=>!window.gdxQA.devices[1].connected);
    await readyToRetry();
    const ended=(await snapshot()).devices[1];
    assert.deepEqual(ended.ops.slice(-2),[0x19,0x54]);
    console.log('PASS: actual SDK, 500 ms, fragmented BLE, 23.4 °C, disabled at 61 °C, recovered at 26.8 °C, stop and disconnect.');

    await checkRows([23.4],[26.8],[24.7]);
    const single=await snapshot();
    assert.equal(single.peakConnections,1);
    assert.deepEqual(single.errors,[]);
    console.log('PASS: one fixed sensor recorded three stages at 1 cm with no other cells modified.');

    // A fresh page gives us an empty table and a fresh set of four physical
    // devices. From here on, device indices match slot indices even after a
    // duplicate selection or a reconnection.
    await openLab();
    await connect.click();
    await waitForTemps(23.4);
    await checkRows();
    await additions.first().waitFor({state:'visible'});
    assert.equal(await additions.count(),3);
    await page.evaluate(()=>{window.gdxQA.nextIndex=0});
    await additions.first().click();
    await page.waitForFunction(()=>window.gdxQA.requests.length===2);
    await slot(1).locator('[data-add-probe]:enabled').waitFor({state:'visible'});
    await measure(20.4);
    const duplicate=await snapshot();
    assert.equal(duplicate.devices.length,1);
    assert.equal(duplicate.devices[0].connects,1,'paired with the same device twice');
    assert.equal(duplicate.devices[0].connected,true,'duplicate attempt released the original probe');
    assert.equal(await additions.count(),3);
    console.log('PASS: duplicate selection rejected while the first sensor continues streaming.');

    for(let i=1;i<4;i++){
      // A zero default mask on the fourth unit tests explicit sensor enable.
      if(i===3)await page.evaluate(()=>{window.gdxQA.defaultMask=0});
      await additions.first().click();
      await page.waitForFunction(i=>window.gdxQA.devices[i]?.observations.length>0,i);
      await waitForTemps(20.4,...Array(i).fill(23.4));
      assert.equal(await additions.count(),3-i);
    }
    const four=await snapshot();
    assert.equal(new Set(four.devices.map(d=>d.id)).size,4);
    assert.equal(four.devices.filter(d=>d.connected).length,4);
    assert.equal(four.devices[3].defaultMask,0);
    assert.equal(await page.locator('[data-probe]').count(),4);
    assert.equal(await page.locator('[data-ble="gdx"]:enabled:visible,[data-add-probe]:enabled:visible').count(),0,
      'an enabled control still allows choosing a fifth device');
    for(let i=0;i<4;i++){
      assert.equal(await slot(i).locator('[data-depth]').inputValue(),String(1+2*i));
    }

    const initial=[20.4,20.3,20.2,20.1];
    const heated=[28.6,26.7,23.2,21.5];
    const windy=[26.3,26.2,26.1,22.5];
    await measure(...initial);
    await chart.waitFor({state:'visible'});
    await record.click();
    await checkRows(initial);
    assert.match(await page.locator('[data-probe-count]').innerText(),/4 \/ 4대/);
    assert.equal(await page.locator('[data-live-profile] circle').count(),4);
    assert.equal(await page.locator('[data-live-chart] path[vector-effect]').count(),4);
    assert.match(await page.locator('[data-spread]').innerText(),/0\.3 ℃/);
    assert.equal(await slot(0).locator('[data-depth]').isDisabled(),true);
    console.log('PASS: four distinct devices, fifth blocked, 1/3/5/7 cm readings, live chart and batch capture.');

    // Disconnect the third sensor, leave the other three online, and verify
    // the new samples do not overwrite the previously recorded row.
    await page.evaluate(()=>window.gdxQA.dropAt(2));
    await slot(2).locator('[data-add-probe]:enabled').waitFor({state:'visible'});
    assert.equal(await additions.count(),1);
    await measure(27.1,25.2,null,21.4);
    assert.equal(await record.isDisabled(),true);
    assert.equal(await page.locator('[data-live-profile] circle').count(),3);
    const dropped=await snapshot();
    assert.deepEqual(dropped.devices.map(d=>d.connected),[true,true,false,true]);
    await checkRows(initial);
    await page.evaluate(()=>{window.gdxQA.nextIndex=2});
    await additions.first().click();
    await page.waitForFunction(()=>{
      const dev=window.gdxQA.devices[2];
      return dev.connects===2&&dev.connected&&dev.ops.filter(op=>op===0x18).length===2;
    });
    await waitForTemps(27.1,25.2,20.2,21.4);
    assert.equal(await slot(2).locator('[data-depth]').inputValue(),'5');
    assert.equal(await additions.count(),0);
    await measure(...heated);
    await record.click();
    await checkRows(initial,heated);
    await measure(...windy);
    await record.click();
    await checkRows(initial,heated,windy);
    await disconnect.click();
    await page.waitForFunction(()=>window.gdxQA.devices.every(d=>!d.connected));
    await readyToRetry();
    await checkRows(initial,heated,windy);
    const report=await snapshot();
    assert.equal(report.peakConnections,4);
    assert.equal(report.devices.length,4);
    assert.deepEqual(report.requests.map(r=>r.index),[0,0,1,2,3,2]);
    assert.deepEqual(report.devices.map(d=>d.connects),[1,1,2,1]);
    for(const dev of report.devices){
      assert.equal(dev.period,500000);
      assert.deepEqual(dev.ops.slice(-2),[0x19,0x54]);
      assert.equal(dev.notifying,false);
    }
    assert.deepEqual(report.errors,[]);
    assert.equal(await page.locator('[data-live-profile] circle').count(),4);
    assert.match(await page.locator('[data-timer]').innerText(),/측정 종료/);
    const download=page.waitForEvent('download');
    await page.locator('[data-log]').click();
    const log=fs.readFileSync(await (await download).path(),'utf8').trim().split(/\r?\n/);
    assert.deepEqual(log.slice(1,5),initial.map((n,i)=>['0.000',i+1,1+2*i,n.toFixed(2)].join(',')));
    assert(!log.join('').includes('QA000'),'sensor serial appeared in export');
    assert(log.some(line=>line.endsWith(',3,5,26.10')));
    console.log('PASS: isolated drop, peers stay live, same-id reconnect, 12 cells across three stages, all four stop.');

    // Switching out of direct mode should also release every open radio.
    await openLab();
    await direct.click();
    await slot(1).locator('[data-depth]').selectOption('9');
    await connect.click();
    await waitForTemps(23.4);
    await additions.first().click();
    await waitForTemps(23.4,23.4);
    await measure(24.2,21.1);
    await record.click();
    assert.equal(await page.locator('[data-cell="0-4"]').inputValue(),'21.1');
    assert.equal(await page.locator('[data-cell="0-1"]').inputValue(),'');
    page.once('dialog',d=>d.accept());
    await page.locator('[data-new-run]').click();
    await checkRows();
    await waitForTemps(24.2,21.1);
    await simulated.click();
    await page.waitForFunction(()=>window.gdxQA.devices.every(d=>!d.connected));
    const clean=await snapshot();
    assert.equal(clean.devices.length,2);
    assert.deepEqual(clean.errors,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS: simulation cleanup. Actual app and SDK, virtual BLE only.');
  }catch(e){
    if(page)console.error(await page.evaluate(()=>({
      status:document.querySelector('[data-bt-status]')?.textContent,
      temps:[...document.querySelectorAll('[data-temp]')].map(el=>el.textContent),
      errors:window.gdxQA?.errors,devices:window.gdxQA?.devices.map(d=>({id:d.id,ops:d.ops,connected:d.connected,latest:d.observations.at(-1)}))
    })).catch(()=>{}));
    throw e;
  }finally{await browser.close()}
}
module.exports={installVirtualThermometer};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
