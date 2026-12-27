import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,sep,extname} from 'node:path'
import {api,dispatch,send} from './room.js'
const root=resolve('public'), rooms=new Map()
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.woff2':'font/woff2','.csv':'text/csv; charset=utf-8'}
setInterval(()=>{ for(const [c,r] of rooms)if(Date.now()>=r.expires)rooms.delete(c) },60000).unref()
createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost')
  try{
    if(u.pathname.startsWith('/api/')){
      const response=await api(new Request(u,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})}),data=>{
        let out=dispatch(rooms.get(data.code),data)
        if(out.error)return send({error:out.error},out.status)
        rooms.set(data.code,out.room)
        return send(out.result)
      })
      res.writeHead(response.status,Object.fromEntries(response.headers))
      return res.end(await response.text())
    }
    let p=resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname))
    if(!p.startsWith(root+sep)) throw Error()
    const body=await readFile(p)
    res.writeHead(200,{'Content-Type':types[extname(p)]||'text/plain; charset=utf-8','Cache-Control':'no-cache'})
    res.end(body)
  }catch{res.writeHead(404);res.end('Not found')}
}).listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log('바다탐사대 http://localhost:'+(process.env.PORT||4173)))
