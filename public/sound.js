let enabled=false, playing=false
const bg=new Audio('/audio/bg.mp3')
bg.preload='none'
bg.loop=true
bg.volume=.15
export const isAudible=()=>enabled
export function toggleAudio(){ enabled=!enabled;music(playing);sound('tap') }
export function music(on){
  playing=on
  if(enabled&&on&&!document.hidden) bg.play().catch(()=>{})
  else bg.pause()
}
document.addEventListener('visibilitychange',()=>music(playing))
let last=0
export function sound(type){
  if(!enabled||document.hidden)return
  if(Date.now()-last<60&&type==='tap')return
  last=Date.now()
  const a=new Audio('/audio/'+(['success','win'].includes(type)?'win':'pop')+'.mp3')
  a.volume=type==='tap'?.22:.45
  a.playbackRate=({tap:1,collect:1.45,success:1.22,fail:.65,win:1})[type]||1
  a.preservesPitch=false
  a.play().catch(()=>{})
}
