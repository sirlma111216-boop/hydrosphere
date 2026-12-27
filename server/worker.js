import { DurableObject } from 'cloudflare:workers'
import {api,dispatch,send} from './room.js'
export class Classroom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    ctx.blockConcurrencyWhile(async()=>{
      const storage=ctx.storage
      const head=await storage.get('class')
      this.room=head?{...head,students:Array.from((await storage.list({prefix:'s:'})).values())}:null
    })
  }
  async action(data){
    const out=dispatch(this.room,data)
    if(out.error)return send({error:out.error},out.status)
    if(out.changed){
      this.room=out.room
      const {students,...head}=this.room
      const store=this.ctx.storage
      if(data.op==='create'||data.op==='manage'){
        if(data.op==='create')store.setAlarm(head.expires)
        if(data.field==='remove'&&typeof data.value==='string')store.delete('s:'+data.value)
        await store.put('class',head)
      }else{
        const person=students.find(x=>x.id===out.result.me.id)
        await store.put('s:'+person.id,person)
      }
    }
    return send(out.result)
  }
  async alarm(){
    this.room=null
    await this.ctx.storage.deleteAll()
  }
}
export default {
  fetch(req,env){
    if(!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    return api(req,data=>env.ROOMS.getByName(data.code).action(data))
  }
}
