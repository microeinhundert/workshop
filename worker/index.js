const HTML="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>FLUX Person Compose — BFL connection</title><style>body{font:16px/1.6 system-ui,sans-serif;background:#f5f5f1;color:#243128;margin:0}main{max-width:560px;margin:8vh auto;padding:32px;background:white;border:1px solid #dee4da;border-radius:16px}h1{font:30px Georgia,serif}input{box-sizing:border-box;width:100%;font:inherit;padding:12px;border:1px solid #b5c3b1;border-radius:8px;margin:8px 0 20px}button{font:inherit;border:1px solid #b5c3b1;background:#35583f;color:white;border-radius:8px;padding:10px 16px;cursor:pointer}button+button{background:white;color:#35583f}small{color:#687266}label{display:block}a{color:#35583f}#status{min-height:28px}@media(max-width:600px){main{margin:20px 12px;padding:22px}}</style><main><small>FLUX PERSON COMPOSE · PRIVATE SETUP</small><h1>Connect BFL, then return to chat.</h1><p>The composition workflow happens in your ChatGPT conversation. This page is only for securely configuring your API key.</p><ol><li>Sign in to <a href=\"https://dashboard.bfl.ai/\" target=\"_blank\" rel=\"noopener\">BFL Dashboard</a>.</li><li>Select your organization or project and create an API key using its API-key controls.</li><li>Ensure the account has credits, then paste the key below.</li></ol><label for=\"key\">BFL API key</label><input id=\"key\" type=\"password\" autocomplete=\"off\" placeholder=\"Enter privately here\"><button id=\"connect\">Verify & connect</button> <button id=\"disconnect\">Remove saved key</button><p id=\"status\" role=\"status\" aria-live=\"polite\"></p><small>Your key is encrypted on the server and never sent to the conversation. Verification checks BFL access without generating an image. After connecting, return to chat and say “BFL is connected.”</small></main><script>\nconst status=document.getElementById('status');async function send(path,body){const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||'Connection failed');return d}\ndocument.getElementById('connect').onclick=async()=>{const field=document.getElementById('key');const key=field.value;field.value='';const button=document.getElementById('connect');button.disabled=true;status.textContent='Verifying…';try{await send('/api/connect',{key});status.textContent='BFL connected. Return to your ChatGPT conversation to continue.'}catch(e){status.textContent=e.message}finally{button.disabled=false}};\ndocument.getElementById('disconnect').onclick=async()=>{try{await send('/api/disconnect',{});status.textContent='Saved key removed.'}catch(e){status.textContent=e.message}};\n</script></html>";
const API='https://api.bfl.ai/v1/flux-3-image';
// Workers supports follow/manual only. Never forward BFL credentials on redirects.
async function externalFetch(url, options = {}) {
 const response = await fetch(url, {...options, redirect:'manual'});
 if(response.status >= 300 && response.status < 400) {
  throw Error('BFL returned an unexpected redirect. The request was stopped without forwarding credentials.');
 }
 return response;
}
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const safeId=x=>{if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(x))throw Error('Invalid identifier');return x};
const owner=req=>{const id=req.headers.get('oai-authenticated-user-id');if(!id)throw Error('Sign in to your private Studio to continue');return safeId(id)};
const prefix=id=>'users/'+id+'/';
async function read(env,key){const o=await env.BUCKET.get(key);return o?o.json():null}
async function write(env,key,value){await env.BUCKET.put(key,JSON.stringify(value),{httpMetadata:{contentType:'application/json'}})}
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
function bytes(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function cryptoKey(env){if(!env.CREDENTIAL_ENCRYPTION_KEY)throw Error('Credential storage needs configuration');return crypto.subtle.importKey('raw',Uint8Array.from(env.CREDENTIAL_ENCRYPTION_KEY.match(/../g),x=>parseInt(x,16)), 'AES-GCM',false,['encrypt','decrypt'])}
async function getKey(env,id){const c=await read(env,prefix(id)+'credential');if(!c)return null;const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(c.iv),additionalData:new TextEncoder().encode(id)},await cryptoKey(env),bytes(c.data));return new TextDecoder().decode(raw)}
async function putKey(env,id,value){const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},await cryptoKey(env),new TextEncoder().encode(value));await write(env,prefix(id)+'credential',{iv:b64(iv),data:b64(new Uint8Array(encrypted))})}
function pollURL(value){const u=new URL(value);if(u.protocol!=='https:'||!(u.hostname==='api.bfl.ai'||u.hostname.endsWith('.bfl.ai'))||u.username||u.password)throw Error('Invalid BFL polling host');return u.href}
function validPrompt(value){if(typeof value!=='string'||value.trim().length<30||value.length>30000)throw Error('Provide a complete composition prompt');if(/@[A-Za-z_][\w-]*/.test(value))throw Error('Use image 1 for the scene and image 2 for the person');return value}
function imageDimensions(data,mime){if(mime==='image/png'&&data.length>24&&data[0]===137&&data[1]===80){const v=new DataView(data.buffer,data.byteOffset,data.byteLength);return [v.getUint32(16),v.getUint32(20)]}if(mime==='image/jpeg'&&data[0]===255&&data[1]===216){let i=2;while(i+9<data.length){if(data[i++]!==255)continue;const marker=data[i++];if(marker===217||marker===218)break;if(marker===216||marker===0)continue;const len=data[i]*256+data[i+1];if([192,193,194].includes(marker))return [data[i+5]*256+data[i+6],data[i+3]*256+data[i+4]];if(len<2)break;i+=len}}throw Error('Use a valid JPEG or PNG image')}
const bboxSchema={type:'array',items:{type:'integer',minimum:0,maximum:1000},minItems:4,maxItems:4};
const nullableBox={anyOf:[bboxSchema,{type:'null'}]};
const rowsSchema={type:'array',minItems:1,maxItems:64,items:{type:'object',additionalProperties:false,properties:{id:{type:'string'},from:{anyOf:[{type:'string',enum:['ref_image_0','ref_image_1']},{type:'null'}]},src_bbox:nullableBox,tgt_bbox:nullableBox,desc:{type:'string'}},required:['id','from','src_bbox','tgt_bbox','desc']}};
function checkBox(box){if(!Array.isArray(box)||box.length!==4||box.some(x=>!Number.isInteger(x)||x<0||x>1000)||box[0]>=box[2]||box[1]>=box[3])throw Error('Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area');}
function validateRows(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>64)throw Error('Save 1–64 measured bounding-box rows before generating');
 const ids=new Set();
 for(const r of rows){
  if(!r||typeof r!=='object'||Object.keys(r).sort().join(',')!=='desc,from,id,src_bbox,tgt_bbox')throw Error('Each row needs exactly id, from, src_bbox, tgt_bbox, desc');
  if(typeof r.id!=='string'||!/^[a-z][a-z0-9_]*_[0-9]+$/.test(r.id)||/^ref_image_/.test(r.id)||ids.has(r.id))throw Error('Use unique lowercase element IDs ending in _1, _2, etc.');ids.add(r.id);
  if(typeof r.desc!=='string'||!r.desc.trim()||r.desc.length>4000)throw Error('Each box needs a concrete description');
  if(r.from!==null&&!['ref_image_0','ref_image_1'].includes(r.from))throw Error('Box references must be ref_image_0 (base) or ref_image_1 (person)');
  if(r.from===null){if(r.src_bbox!==null||r.tgt_bbox===null)throw Error('New rows require null source and a target box');}
  else if(r.src_bbox===null)throw Error('Reference rows need a source box');
  if(r.src_bbox!==null)checkBox(r.src_bbox);if(r.tgt_bbox!==null)checkBox(r.tgt_bbox);
  if(r.from==='ref_image_0'&&JSON.stringify(r.src_bbox)===JSON.stringify(r.tgt_bbox))throw Error('Preservation boxes are disabled. Use boxes only for changed regions; omit preservation instructions.');
 }
 return JSON.parse(JSON.stringify(rows));
}
function boxPrompt(d){
 const prompt=validPrompt(d.prompt);const rows=validateRows(d.boxes);
 const actions=rows.map(r=>{const tag='<'+r.id+'>';if(r.tgt_bbox===null)return 'Remove '+tag+' from <'+r.from+'> and restore the scene behind it.';if(r.from===null)return 'Create '+tag+' in its target box: '+r.desc+'.';return 'Place '+tag+' from <'+r.from+'> in its target box: '+r.desc+'.'}).join(' ');
 return 'Edit <ref_image_0> (image 1) directly. Use <ref_image_1> (image 2) as the identity reference for the edited person.\n\n'+prompt+'\n\n'+actions+'\n'+JSON.stringify(rows);
}
async function resultObject(env,root,did,jid,options){return (await env.BUCKET.get(root+'results/'+did+'/'+jid,options))||(await env.BUCKET.get(root+'results/'+jid,options));}
async function resultMetadata(env,root,did,jid){return (await env.BUCKET.head(root+'results/'+did+'/'+jid))||(await env.BUCKET.head(root+'results/'+jid));}
function resultInfo(o,origin,did,jid,job){return o?{available:true,mime:o.httpMetadata.contentType,size_bytes:o.size,download_url:origin+'/download/'+did+'/'+jid,fetch_url:job.result_source_url||null}:null;}
const specs=[
 ['compose_open','Read connection and composition status for the conversational workflow',{draft_id:{type:'string'}}],
 ['compose_status','Read BFL connection status and saved compositions',{}],
 ['compose_create','Create an empty composition draft',{}],
 ['compose_read','Read a composition including scene and person images',{draft_id:{type:'string'}}],
 ['compose_upload','Attach an image to the scene or person slot',{draft_id:{type:'string'},role:{type:'string',enum:['scene','person']},data:{type:'string'},mime:{type:'string'}}],
 ['compose_update','Save creative choices and a complete five-paragraph prompt; does not generate',{draft_id:{type:'string'},prompt:{type:'string'},boxes:rowsSchema,choices:{type:'object'},outfits:{type:'array',items:{type:'object',properties:{title:{type:'string'},description:{type:'string'}},required:['title','description']}}}],
 ['compose_generate','Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.',{draft_id:{type:'string'},request_id:{type:'string'}}],
 ['compose_history','List saved generations of a draft with request IDs and lineage; use these IDs to select any image for follow-up editing',{draft_id:{type:'string'},cursor:{type:'string'}}],
 ['compose_edit','Start a follow-up draft using any completed generation as the base image and preserving the original person reference. Does not generate or charge.',{draft_id:{type:'string'},source_request_id:{type:'string'},instruction:{type:'string'}}],
 ['compose_result','Get a completed image download link without returning image bytes; no new generation',{draft_id:{type:'string'},request_id:{type:'string'}}],
 ['compose_result_chunk','Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',{draft_id:{type:'string'},request_id:{type:'string'},offset:{type:'integer',minimum:0}}],
 ['compose_poll','Check an existing BFL job and cache its result; returns small status metadata, never inline image bytes or a new generation',{draft_id:{type:'string'},request_id:{type:'string'}}]
];
function toolList(){return specs.map(([name,description,properties])=>({name,description,inputSchema:{type:'object',properties,additionalProperties:false,required:Object.keys(properties).filter(x=>!(name==='compose_open')&&!(name==='compose_history'&&x==='cursor')&&!(name==='compose_update'&&['prompt','choices','outfits','boxes'].includes(x)))},annotations:{readOnlyHint:['compose_open','compose_status','compose_read','compose_history','compose_result','compose_result_chunk'].includes(name),destructiveHint:false,openWorldHint:name==='compose_generate'}}))}
async function draft(env,id,did){const d=await read(env,prefix(id)+'drafts/'+safeId(did));if(!d)throw Error('Composition not found');return d}
async function getImages(env,id,d){const out={};for(const role of ['scene','person'])if(d[role]){const o=await env.BUCKET.get(prefix(id)+'images/'+d[role].id);if(o)out[role]={...d[role],data:b64(new Uint8Array(await o.arrayBuffer()))}}return out}
async function execute(name,a,env,id,origin){
 const root=prefix(id);
 if(name==='compose_status'||name==='compose_open') {const listed=await env.BUCKET.list({prefix:root+'drafts/',limit:30});const drafts=await Promise.all(listed.objects.map(o=>read(env,o.key)));return {connected:!!(await read(env,root+'credential')),setup_url:origin+'/connect',drafts:drafts.filter(Boolean).map(d=>({id:d.id,updated:d.updated,hasScene:!!d.scene,hasPerson:!!d.person})),draft_id:a.draft_id||null}}
 if(name==='compose_create'){const d={id:crypto.randomUUID(),choices:{mode:'replace',clothing:'reference',pose:'scene'},prompt:'',updated:new Date().toISOString()};await write(env,root+'drafts/'+d.id,d);return d}
 const d=await draft(env,id,a.draft_id);const save=async()=>{d.updated=new Date().toISOString();await write(env,root+'drafts/'+d.id,d);return d};
 if(name==='compose_read')return {...d,images:await getImages(env,id,d)};
 if(name==='compose_upload'){if(!['scene','person'].includes(a.role)||!['image/jpeg','image/png'].includes(a.mime))throw Error('Invalid image role or format');if(typeof a.data!=='string'||a.data.length>12*1024*1024)throw Error('Image is too large');const data=bytes(a.data);const [w,h]=imageDimensions(data,a.mime);if(w<256||h<256||w*h>16000000)throw Error('Images must be at least 256×256 and at most 16 megapixels');const iid=crypto.randomUUID();await env.BUCKET.put(root+'images/'+iid,data,{httpMetadata:{contentType:a.mime}});d[a.role]={id:iid,mime:a.mime,width:w,height:h};d.prompt='';d.boxes=[];d.outfits=[];return save()}
 if(name==='compose_update'){if(a.boxes!==undefined)d.boxes=validateRows(a.boxes);if(a.prompt!==undefined)d.prompt=validPrompt(a.prompt);if(a.choices){const choices=JSON.stringify(a.choices);if(choices.length>10000)throw Error('Choices too long');d.choices=JSON.parse(choices)}if(a.outfits){if(!Array.isArray(a.outfits)||a.outfits.length>6)throw Error('Invalid outfits');d.outfits=a.outfits.map(x=>({title:String(x.title).slice(0,100),description:String(x.description).slice(0,1000)}))}return save()}
 if(name==='compose_history'){
  const listed=await env.BUCKET.list({prefix:root+'jobs/'+d.id+'/',limit:50,...(a.cursor?{cursor:a.cursor}:{})});
  const jobs=await Promise.all(listed.objects.map(o=>read(env,o.key)));
  return {draft_id:d.id,parent:d.parent||null,generations:jobs.filter(Boolean).map(j=>({request_id:j.id,status:j.status,created:j.created,parent:j.input?.parent||null,prompt:j.input?.prompt||null,boxes:j.input?.boxes||null})),next_cursor:listed.truncated?listed.cursor:null};
 }
 if(name==='compose_edit'){
  const sourceId=safeId(a.source_request_id);const job=await read(env,root+'jobs/'+d.id+'/'+sourceId);
  if(!job||job.status!=='Ready')throw Error('Select a completed generation from this draft');
  if(typeof a.instruction!=='string'||!a.instruction.trim()||a.instruction.length>20000)throw Error('Provide the follow-up edit instruction');
  const result=await resultObject(env,root,d.id,sourceId);if(!result)throw Error('The generated image is not available; resume its download first');
  const person=job.input?.person||d.person;if(!person)throw Error('Person reference is missing');
  const iid=crypto.randomUUID();const raw=new Uint8Array(await result.arrayBuffer());
  await env.BUCKET.put(root+'images/'+iid,raw,{httpMetadata:result.httpMetadata});
  let dimensions={};try{const [width,height]=imageDimensions(raw,result.httpMetadata.contentType);dimensions={width,height}}catch{}
  const child={id:crypto.randomUUID(),scene:{id:iid,mime:result.httpMetadata.contentType,...dimensions},person:JSON.parse(JSON.stringify(person)),parent:{draft_id:d.id,request_id:sourceId},choices:{mode:'followup',instruction:a.instruction},prompt:'Edit image 1: '+a.instruction.trim()+'. Render the edited person with the identity supplied by image 2.',boxes:[],updated:new Date().toISOString()};
  await write(env,root+'drafts/'+child.id,child);return child;
 }
 const jid=safeId(a.request_id);const jk=root+'jobs/'+d.id+'/'+jid;
 if(name==='compose_generate'){
  const existing=await read(env,jk);if(existing)return existing;
  if(!d.scene||!d.person)throw Error('Add scene and person images first');const prompt=boxPrompt(d);const key=await getKey(env,id);if(!key)throw Error('Connect BFL on the private setup page first');
  const job={id:jid,draft_id:d.id,status:'Submitting',created:new Date().toISOString(),input:JSON.parse(JSON.stringify({scene:d.scene,person:d.person,prompt:d.prompt,boxes:d.boxes,parent:d.parent||null})),resolution:'2k',aspect_ratio:'auto'};
  const claimed=await env.BUCKET.put(jk,JSON.stringify(job),{onlyIf:{etagDoesNotMatch:'*'}});if(!claimed)return (await read(env,jk))||job;
  try{const imgs=await getImages(env,id,job.input);const r=await externalFetch(API,{method:'POST',headers:{'x-key':key,'content-type':'application/json'},body:JSON.stringify({prompt,images:[imgs.scene.data,imgs.person.data],resolution:'2k',aspect_ratio:'auto',grounding:false})});if(!r.ok){job.status='Rejected';job.message='BFL returned HTTP '+r.status+'. Check the connection, credits or request.'}else{const res=await r.json();job.bfl_id=res.id;job.polling_url=pollURL(res.polling_url);job.status='Pending';job.cost=res.cost??null}}catch{job.status='Unknown';job.message='Submission outcome is uncertain. Do not submit again; check your BFL dashboard.'}
  await write(env,jk,job);d.lastJob=jid;await save();return job;
 }
 if(name==='compose_result'||name==='compose_result_chunk'){
  const job=await read(env,jk);if(!job||job.status!=='Ready')throw Error('The result is not ready; poll the existing job first');
  if(name==='compose_result_chunk'){
   if(!Number.isSafeInteger(a.offset)||a.offset<0)throw Error('Invalid download offset');
   const full=await resultMetadata(env,root,d.id,jid);if(!full)throw Error('Result not stored yet; poll the existing job');
   if(a.offset>=full.size)return {offset:a.offset,next_offset:a.offset,total_bytes:full.size,eof:true,data:''};
   const o=await resultObject(env,root,d.id,jid,{range:{offset:a.offset,length:49152}});const data=new Uint8Array(await o.arrayBuffer());
   return {mime:o.httpMetadata.contentType,offset:a.offset,next_offset:a.offset+data.length,total_bytes:full.size,eof:a.offset+data.length>=full.size,data:b64(data)};
  }
  const o=await resultMetadata(env,root,d.id,jid);if(!o)throw Error('Result not stored yet; poll the existing job');
  // Legacy jobs did not save the signed BFL delivery URL. Recover it without resubmitting.
  if(!job.result_source_url&&job.polling_url){try{const key=await getKey(env,id);if(key){const r=await externalFetch(pollURL(job.polling_url),{headers:{'x-key':key},signal:AbortSignal.timeout(10000)});if(r.ok){const current=await r.json();if(current.status==='Ready'&&current.result?.sample){const u=new URL(current.result.sample);if(u.protocol==='https:'&&!u.username&&!u.password){job.result_source_url=u.href;await write(env,jk,job)}}}}}catch{}}
  return {id:jid,draft_id:d.id,status:'Ready',result:resultInfo(o,origin,d.id,jid,job)};
 }
 if(name==='compose_poll'){
  const job=await read(env,jk);if(!job)throw Error('Job not found');if(job.status==='Ready'){const o=await resultMetadata(env,root,d.id,jid);if(o)return {id:jid,draft_id:d.id,status:'Ready',result:resultInfo(o,origin,d.id,jid,job)};}
  if(!job.polling_url)return job;const key=await getKey(env,id);if(!key)throw Error('Reconnect BFL to resume');const r=await externalFetch(pollURL(job.polling_url),{headers:{'x-key':key},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Polling failed; resume the same job later');const res=await r.json();job.status=res.status;job.progress=res.progress??null;
  if(res.status==='Ready'){const u=new URL(res.result?.sample);if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid BFL result URL');const host=u.hostname;if(!(host.endsWith('.bfl.ai')||host.endsWith('.bfl.ml')||host.endsWith('.blob.core.windows.net')||host.endsWith('.amazonaws.com')))throw Error('Unrecognized BFL download host; result remains at BFL');const image=await externalFetch(u.href,{signal:AbortSignal.timeout(20000)});const mime=image.headers.get('content-type')?.split(';')[0];if(!image.ok||!['image/jpeg','image/png','image/webp'].includes(mime))throw Error('Result download failed; resume this job');const data=new Uint8Array(await image.arrayBuffer());if(data.length>24*1024*1024)throw Error('Result too large');await env.BUCKET.put(root+'results/'+d.id+'/'+jid,data,{httpMetadata:{contentType:mime}});job.result_source_url=u.href}
  await write(env,jk,job);if(job.status==='Ready')return execute(name,a,env,id,origin);return job;
 }
 throw Error('Unknown tool');
}
export default {async fetch(req,env){const url=new URL(req.url);try{
 if(url.pathname==='/mcp'){
  if(req.method==='GET')return new Response('Method not allowed',{status:405});if(req.method!=='POST')return new Response(null,{status:405});const q=await req.json();let result;
  if(q.method==='server/discover')result={resultType:'complete',supportedVersions:['2026-07-28'],capabilities:{tools:{}}};
  else if(q.method==='initialize')result={protocolVersion:q.params?.protocolVersion||'2025-11-25',serverInfo:{name:'flux-person-compose-studio',version:'1.0.0'},capabilities:{tools:{}}};
  else if(q.method.startsWith('notifications/'))return new Response(null,{status:202});
  else if(q.method==='tools/list')result={tools:toolList()};
  else if(q.method==='resources/list')result={resources:[]};
  else if(q.method==='resources/read')throw Error('This plugin uses conversational chat; custom UI is disabled');
  else if(q.method==='tools/call'){
   try{
    const data=await execute(q.params.name,q.params.arguments||{},env,owner(req),url.origin);
    const chunk=q.params.name==='compose_result_chunk';
    const summary={...data,images:data.images?Object.fromEntries(Object.entries(data.images).map(([role,i])=>[role,{...i,data:undefined}])):undefined,polling_url:undefined,...(chunk?{data:undefined}:{})};
    const content=[{type:'text',text:JSON.stringify(summary)}];
    if(q.params.name==='compose_read')for(const i of Object.values(data.images||{}))content.push({type:'image',data:i.data,mimeType:i.mime});
    if(q.params.name==='compose_result'&&data.result)content.push({type:'resource_link',uri:data.result.fetch_url||data.result.download_url,name:'flux-composition',mimeType:data.result.mime,size:data.result.size_bytes,description:'Completed FLUX image. Download and display it separately from status polling.'});
    result={content,structuredContent:chunk?{...data,polling_url:undefined}:summary};
    console.info(JSON.stringify({event:'compose_tool_completed',tool:q.params.name,status:data.status||'ok',response_bytes:JSON.stringify(result).length,result_bytes:data.result?.size_bytes||null}));
   }catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
  }
  else return json({jsonrpc:'2.0',id:q.id,error:{code:-32601,message:'Method not found'}});return json({jsonrpc:'2.0',id:q.id,result});
 }
 if(url.pathname.startsWith('/download/')){
  if(req.method!=='GET')return new Response(null,{status:405});const id=owner(req);const parts=url.pathname.split('/');if(parts.length!==4)return new Response('Not found',{status:404});
  const did=safeId(parts[2]),jid=safeId(parts[3]);await draft(env,id,did);const job=await read(env,prefix(id)+'jobs/'+did+'/'+jid);if(!job||job.status!=='Ready')return new Response('Not ready',{status:404});const o=await resultObject(env,prefix(id),did,jid);if(!o)return new Response('Result not stored',{status:404});
  const mime=o.httpMetadata.contentType;const ext=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';return new Response(o.body,{headers:{'content-type':mime,'content-disposition':'attachment; filename="flux-composition.'+ext+'"','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }
 if(url.pathname.startsWith('/api/')){const id=owner(req);if(req.method!=='POST'||req.headers.get('origin')!==url.origin)return json({error:'Forbidden'},403);const a=await req.json();if(url.pathname==='/api/connect'){if(typeof a.key!=='string'||a.key.trim().length<8||a.key.length>4096)throw Error('Enter a valid BFL key');const r=await externalFetch('https://api.bfl.ai/v1/credits',{headers:{'x-key':a.key.trim()}});if(!r.ok)throw Error('BFL did not accept the key (HTTP '+r.status+').');await putKey(env,id,a.key.trim());return json({connected:true})}if(url.pathname==='/api/disconnect'){await env.BUCKET.delete(prefix(id)+'credential');return json({connected:false})}if(url.pathname==='/api/tool')return json(await execute(a.name,a.arguments||{},env,id,url.origin));return json({error:'Not found'},404)}
 if(url.pathname==='/'||url.pathname==='/connect')return new Response(HTML.replaceAll('__ORIGIN__',url.origin),{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
 return new Response('Not found',{status:404});
 }catch(e){return json({error:e.message||'Request failed'},400)}}};
