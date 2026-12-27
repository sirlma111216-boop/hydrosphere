import {f,html} from './ui.js';

const dashes=['none','10 4','3 4','10 4 2 4'];
const gap=3.5;
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');

// Keep each time bin's endpoints and both extremes in observation order.
// Assign segment numbers before thinning so missing readings always break the line.
function points(samples,end) {
  const result=[];
  const bins=300;
  const thin=samples.length>bins*4;
  let bin=-1, first, low, high, last, segment=0;
  function flush(){
    if(!first)return;
    result.push(...[...new Set([first,low,high,last])].sort((a,b)=>a.i-b.i));
  }
  for(let i=0;i<samples.length;i++){
    const [t,n]=samples[i];
    if(!Number.isFinite(n)){segment++;continue}
    if(last && t-last.t>gap)segment++;
    const p={i,t,n,segment};
    if(!thin){
      result.push(p);last=p;
      continue;
    }
    const key=Math.min(bins-1,Math.floor(t/end*bins));
    if(key!==bin){
      flush();
      bin=key;first=low=high=p;
    }
    if(n<low.n)low=p;
    if(n>high.n)high=p;
    last=p;
  }
  flush();
  return result;
}

function temperatureAxis(lines){
  let min=Infinity,max=-Infinity;
  for(const {data} of lines)for(const {n} of data){
    min=Math.min(min,n);max=Math.max(max,n);
  }
  if(min===Infinity)return {bottom:0,top:40,step:10};
  const pad=Math.max(.1,(max-min)*.05);
  const step=[.5,1,2,5,10,20,50,100].find(s=>s*4>=max-min+2*pad) || 100;
  const bottom=Math.floor((min-pad)/step)*step,top=Math.ceil((max+pad)/step)*step;
  if(top-bottom>=4*step)return {bottom,top,step};
  const center=Math.round((max+min)/(2*step))*step;
  return {bottom:center-2*step,top:center+2*step,step};
}

export function trend(series,now) {
  const elapsed=Math.max(now,...series.map(s=>s.samples.at(-1)?.[0]??0));
  const span=Math.max(10,elapsed);
  const tick=[5,10,15,20,30,60,120,180,300,600,900,1200,1800,3600].find(t=>4*t>=span)
    || Math.ceil(span/14400)*3600;
  const end=Math.ceil(span/tick)*tick;
  const lines=series.map(({index,depth,color,samples})=>{
    const data=points(samples,end);
    const [t,n]=samples.at(-1)??[];
    const current=Number.isFinite(n)&&elapsed-t<=gap ? f(n)+' ℃' : '—';
    const stroke=`stroke="${html(color)}" stroke-dasharray="${dashes[index]}" stroke-width="2.6" stroke-linecap="round"`;
    return {depth:html(depth),color:html(color),data,current,stroke};
  });
  const {bottom,top,step}=temperatureAxis(lines);
  const x=t=>+(t/end*100).toFixed(4),y=n=>+((top-n)/(top-bottom)*100).toFixed(4);
  let grid='',labels='';
  for(let t=0;t<=end;t+=tick){
    grid+=`<line x1="${x(t)}%" x2="${x(t)}%" y2="100%"/>`;
    labels+=`<text x="${x(t)}%" y="100%" dy="1.55em">${clock(t)}</text>`;
  }
  for(let n=bottom;n<=top;n+=step){
    grid+=`<line y1="${y(n)}%" y2="${y(n)}%" x2="100%"/>`;
    labels+=`<text x="-8" y="${y(n)}%" dy=".35em" text-anchor="end">${n}</text>`;
  }
  const legend=lines.map(({depth,current,stroke})=>`<span style="white-space:nowrap">
    <svg width="27" height="10" aria-hidden="true"><path d="M2 5H25" ${stroke}/></svg>
    ${depth} cm <strong>${current}</strong></span>`).join('');
  let paths='',markers='';
  const summary=lines.map(({depth,data,color,stroke,current})=>{
    if(!data.length)return `${depth} cm 측정값 없음`;
    let d='',min=Infinity,max=-Infinity;
    for(let i=0;i<data.length;i++){
      const {t,n,segment}=data[i];
      min=Math.min(min,n);max=Math.max(max,n);
      const start=data[i-1]?.segment!==segment;
      d+=(start?'M':'L')+x(t)+' '+y(n);
      if(start && data[i+1]?.segment!==segment)d+='h0';
      const latest=i===data.length-1;
      if(latest || data.length<=10)markers+=`<circle cx="${x(t)}%" cy="${y(n)}%" r="${latest?4:2.5}" fill="${color}" stroke="white" stroke-width="1">
        <title>${depth} cm · ${clock(t)} · ${f(n)} ℃</title></circle>`;
    }
    paths+=`<path ${stroke} vector-effect="non-scaling-stroke" fill="none" stroke-linejoin="round" d="${d}"/>`;
    return `${depth} cm 최저 ${f(min)} ℃, 최고 ${f(max)} ℃, 현재 ${current}`;
  }).join('. ');
  // Only the data paths stretch. Labels, markers and line weights stay in CSS pixels.
  return `<div class="l-key" style="gap:4px 16px">${legend}</div>
    <div style="padding:32px 26px 50px 42px">
      <svg role="img" aria-label="시간에 따른 깊이별 수온 변화. 경과 시간 ${clock(elapsed)}. ${summary}"
        style="display:block;width:100%;height:clamp(164px,29cqi,254px);overflow:visible;font-size:12px;font-weight:600;fill:currentColor;text-anchor:middle">
        <g stroke="#d6e5ea">${grid}</g>
        <g stroke="#748999"><line y2="100%"/><line y1="100%" x2="100%" y2="100%"/></g>
        ${labels}
        <text x="-40" y="-16" text-anchor="start">수온 (℃)</text>
        <text x="50%" y="100%" dy="3.4em">경과 시간 (분:초)</text>
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">${paths}</svg>
        ${markers}
      </svg>
    </div>`;
}
