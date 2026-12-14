import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import worker from './worker/index.js'
const token="a".repeat(64), origin="https://k1b35.github.io"
let data
const env={FAMILY_SHA256:createHash("sha256").update(token).digest("hex"),NEURALDEEP_API_KEY:"fake-secret",BUCKET:{async get(){return data&&{json:()=>data,etag:"e"}},async put(n,v){data=JSON.parse(v);return true}}}
const send=(auth=token,method="POST",site=origin)=>worker.fetch(new Request("https://example.org/api/chat",{method,headers:{Origin:site,"X-Family":auth,"Content-Type":"application/json"},body:method==="POST"?JSON.stringify({question:"hello",history:[{question:"one",answer:"two"}]}):undefined}),env)
test("CORS, invitation, conversation, secret masking and quota",async()=>{
 assert.equal((await send("", "OPTIONS")).headers.get("access-control-allow-origin"),origin)
 assert.equal((await send("")).status,403)
 assert.equal((await send(token,"POST","https://example.org")).status,403)
 global.fetch=async(url,opts)=>{
 assert.equal(url,"https://api.neuraldeep.ru/v1/chat/completions")
 assert.equal(JSON.parse(opts.body).messages[2].content,"two")
 return Response.json({choices:[{message:{content:"ok fake-secret "+token}}]})}
 assert.equal((await (await send()).json()).answer,"ok [скрыто] [скрыто]")
 assert.equal((await (await send()).json()).code,"busy")
 data={n:30,time:0}
 assert.equal((await (await send()).json()).code,"daily")
 const storage=new Map()
 const isolated={...env,BUCKET:{async get(n){return storage.has(n)?{json:()=>storage.get(n),etag:"e"}:null},async put(n,v){storage.set(n,JSON.parse(v));return true}}}
 const guest=()=>worker.fetch(new Request("https://example.org/api/public",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({question:"hello",history:[{question:"one",answer:"two"}]})}),isolated)
 assert.equal((await (await guest()).json()).answer,"ok [скрыто] "+token)
 const name=[...storage.keys()][0]
 assert.match(name,/^public\//)
 assert.equal((await (await guest()).json()).code,"busy")
 storage.set(name,{n:30,time:0})
 assert.equal((await (await guest()).json()).code,"daily")
})
