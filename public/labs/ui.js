export const f = (n,d=1) => (Math.sign(n)*Math.round((Math.abs(n)+1e-10)*10**d)/10**d).toFixed(d);
export const sum = a => a.reduce((n,x)=>n+x,0);
export const html = x => String(x).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const colors=['#057e79','#3484cc','#ed9345','#6c60b5','#a15163','#728498'];
export function tags(key,labels,selected=0) {
  return `<div class="l-tags">${labels.map((label,i)=>`<button type="button" data-key="${key}" data-select="${i}" aria-pressed="${selected===i}">${label}</button>`).join('')}</div>`;
}
export const range=(key,label,value,min,max,step=1,unit='')=>`<label class="l-field"><span>${label}</span><output>${value}${unit}</output><input data-key="${key}" type="range" value="${value}" min="${min}" max="${max}" step="${step}" data-unit="${unit}"></label>`;
export const stats=items=>`<div class="l-metrics">${items.map(([label,value])=>`<div>${label}<strong>${value}</strong></div>`).join('')}</div>`;
export const bar=(title,n,end,value,color=colors[0])=>`<div class="l-bar"><span>${title}</span><div><i style="width:${Math.min(100,100*n/end)}%;background:${color}"></i></div><b>${value}</b></div>`;
export const table=(columns,rows)=>`<div class="l-table"><table><thead><tr>${columns.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${row[0]}</th>${row.slice(1).map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const split=(controls,visual)=>`<div class="l-split"><div class="l-tools">${controls}</div><div class="l-view">${visual}</div></div>`;
export const info=body=>`<p class="l-info">${body}</p>`;
export const source=(text,url)=>url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${text} ↗</a>` : text;
export function downloadCSV(filename,csv){
  const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.download=filename;a.href=url;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const nifs=source('국립수산과학원 해양조사연보 제74권 2장 · 2025년 해역별 평균','https://www.nifs.go.kr/cmmn/file/annualreport_74.pdf');
export const seas=['동해','황해(서해)','남해'];
// NIFS 2025, Feb/Aug. Surface temperature, 50 m temperature and surface practical salinity.
export const obs=[[[10.1,9.7,34.2],[25.7,11.0,32.8]],[[6.6,7.3,32.6],[27.1,10.9,31.1]],[[12.2,12.8,34.2],[28.4,16,31.6]]];
export function profile(series,depths,[min,max,step],unit='m',guide,axisBottom=depths.at(-1)) {
  const x=v=>46+257*(v-min)/(max-min), y=d=>43+189*d/axisBottom;
  let marks='';
  for(let i=min;i<=max;i+=step)marks+=`<text x="${x(i)}" y="34">${i}</text><path d="M${x(i)} 41V235"/>`;
  const legend=series.map(([label,,color],i)=>`<span><i style="border-top:3px ${i?'dashed':'solid'} ${color}"></i>${label}</span>`).join('');
  const desc=series.map(([label,values])=>label+' '+values.map((v,i)=>v==null?'':depths[i]+unit+' '+f(v)+'도').filter(Boolean).join(', ')).join('. ');
  return `<div class="l-key">${legend}</div><svg class="l-plot" viewBox="0 0 324 246" role="img" aria-label="깊이에 따른 수온. ${desc}">
    <text x="173" y="14">수온 (℃) →</text><text x="21" y="14">${unit} ↓</text>
    <g stroke="#d1dfec" stroke-width=".9">${marks}${depths.filter(d=>d===0||y(d)-y(0)>16).map(d=>`<path d="M45 ${y(d)}H307"/><text x="36" y="${y(d)+4}" text-anchor="end">${d}</text>`).join('')}</g>
    <path d="M45 235V41H307" stroke="#748999" fill="none"/>
    ${series.map(([label,values,color],s)=>`<path stroke="${color}" stroke-width="2.6" fill="none" ${s?'stroke-dasharray="5,3"':''} d="${values.map((v,i)=>v==null?'':(values[i-1]==null?'M':'L')+x(v)+' '+y(depths[i])).join(' ')}"/>${values.map((v,i)=>v==null?'':`<circle cx="${x(v)}" cy="${y(depths[i])}" r="3" fill="${color}"/>`).join('')}`).join('')}
    ${guide!==undefined?`<path stroke="#0a3c56" stroke-dasharray="3 3" d="M45 ${y(guide)}H307"/>`:''}</svg>`;
}
