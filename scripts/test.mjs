import assert from 'node:assert/strict';
import worker from '../worker/index.js';
class Bucket{map=new Map();async get(k){const v=this.map.get(k);return v?{json:async()=>JSON.parse(new TextDecoder().decode(v.data)),arrayBuffer:async()=>v.data.buffer.slice(v.data.byteOffset,v.data.byteOffset+v.data.byteLength),httpMetadata:v.meta}:null}async put(k,value,opts={}){if(opts.onlyIf&&this.map.has(k))return null;const data=typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value);this.map.set(k,{data,meta:opts.httpMetadata});return {etag:'ok'}}async delete(k){this.map.delete(k)}async list({prefix}){return {objects:[...this.map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}}}
const env={BUCKET:new Bucket(),CREDENTIAL_ENCRYPTION_KEY:'ab'.repeat(32)};
const origin='https://test.example';
async function api(name,args={},user='alice'){const req=new Request(origin+'/api/tool',{method:'POST',headers:{origin,'content-type':'application/json','oai-authenticated-user-id':user},body:JSON.stringify({name,arguments:args})});const r=await worker.fetch(req,env);const out=await r.json();return {status:r.status,...out}}
const realFetch=globalThis.fetch;let submissions=0;globalThis.fetch=async(url,opts)=>{assert.equal(opts.redirect,'manual');if(String(url).endsWith('/credits'))return Response.json({credits:100});if(String(url).endsWith('/flux-3-image')){submissions++;const body=JSON.parse(opts.body);assert.equal(body.resolution,'2k');assert.equal(body.aspect_ratio,'auto');assert.equal(body.images.length,2);assert.ok(body.prompt.includes('image 1'));return Response.json({id:'bfl-test',polling_url:'https://api.bfl.ai/v1/get_result?id=bfl-test'})}if(String(url).includes('get_result'))return Response.json({status:'Pending'});throw Error('Unexpected fetch')};
const missing=await worker.fetch(new Request(origin+'/api/tool',{method:'POST',headers:{origin},body:'{}'}),env);assert.equal(missing.status,400);
let r=await worker.fetch(new Request(origin+'/api/connect',{method:'POST',headers:{origin,'oai-authenticated-user-id':'alice'},body:JSON.stringify({key:'bfl-test-private-key'})}),env);assert.equal(r.status,200);assert.ok(!new TextDecoder().decode(env.BUCKET.map.get('users/alice/credential').data).includes('bfl-test-private-key'));
assert.equal((await api('compose_status')).connected,true);assert.equal((await api('compose_status',{},'bob')).connected,false);
const d=await api('compose_create');assert.ok(d.id);assert.equal((await api('compose_read',{draft_id:d.id},'bob')).status,400);
const png=new Uint8Array(25);png[0]=137;png[1]=80;const v=new DataView(png.buffer);v.setUint32(16,512);v.setUint32(20,512);const data=Buffer.from(png).toString('base64');
for(const role of ['scene','person']){const r=await api('compose_upload',{draft_id:d.id,role,mime:'image/png',data});assert.ok(r[role])}
await api('compose_update',{draft_id:d.id,prompt:'Edit image 1 by replacing the person with the person from image 2. Preserve framing.'});
const args={draft_id:d.id,request_id:'one-request'};await Promise.all([api('compose_generate',args),api('compose_generate',args)]);assert.equal(submissions,1);await api('compose_generate',args);assert.equal(submissions,1);
assert.equal((await api('compose_poll',args)).status,'Pending');assert.equal(submissions,1);
r=await worker.fetch(new Request(origin+'/api/connect',{method:'POST',headers:{origin:'https://evil.example','oai-authenticated-user-id':'alice'},body:'{}'}),env);assert.equal(r.status,403);
const mcp=await worker.fetch(new Request(origin+'/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}),env);const tools=(await mcp.json()).result.tools;assert.ok(tools.length>0);assert.ok(tools.every(t=>!t._meta?.ui));
const resourceList=await worker.fetch(new Request(origin+'/mcp',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:2,method:'resources/list'})}),env);assert.deepEqual((await resourceList.json()).result.resources,[]);
// Redirect regression: a foreign redirect never triggers another fetch or saves a key.
let redirectCalls=0;
globalThis.fetch=async(url,opts)=>{redirectCalls++;assert.equal(opts.redirect,'manual');assert.equal(String(url),'https://api.bfl.ai/v1/credits');return new Response(null,{status:302,headers:{location:'https://untrusted.example/steal'}})};
const redirectResponse=await worker.fetch(new Request(origin+'/api/connect',{method:'POST',headers:{origin,'oai-authenticated-user-id':'redirect-user'},body:JSON.stringify({key:'test-private-key'})}),env);
assert.equal(redirectResponse.status,400);assert.match((await redirectResponse.json()).error,/unexpected redirect/);assert.equal(redirectCalls,1);assert.equal(env.BUCKET.map.has('users/redirect-user/credential'),false);
globalThis.fetch=realFetch;console.log('PASS: authentication, CSRF, encrypted key storage, user isolation, image slots, fixed BFL payload, concurrency idempotency, resume absence of custom UI resources, Workers manual redirects and no credential forwarding.');
