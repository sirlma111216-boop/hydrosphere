export const clamp = (a,x,b) => Math.max(a, Math.min(x,b))
export const sprite = (name,alt='') => `<img class="hy-sprite" src="/art/${name}.webp" alt="${alt}" draggable="false">`
export const control = (text,key,cls='') => `<button type="button" class="hy-btn ${cls}" data-key="${key}">${text}</button>`
export const meter = (label,extra='') => `<div class="hy-guide"><strong>${label}</strong><span>${extra}</span></div>`
export const place = (el,x,y) => {
  el.style.left=x+'%'
  el.style.top=y+'%'
}

// Keyboard navigation for grid games. Enter and Space use the native button action.
export function navigate(keys, buttons, columns) {
  keys(code=>{
    const d={ArrowRight:1,ArrowLeft:-1,ArrowDown:columns,ArrowUp:-columns}[code]
    const list=buttons()
    const i=list.indexOf(document.activeElement)
    if (d) {
      list[i===-1?0:(i+d+list.length)%list.length].focus({preventScroll:true})
      return true
    }
    if (i===-1 && (code==='Space' || code==='Enter')) {
      list[0].focus({preventScroll:true})
      return true
    }
  })
}

export function held(element,on,action) {
  const release=()=>action(false)
  on(element,'pointerdown',event=>{
    event.preventDefault()
    element.setPointerCapture(event.pointerId)
    action(true)
  })
  for (const type of ['pointerup','pointercancel','lostpointercapture']) on(element,type,release)
  on(window,'blur',release)
}
