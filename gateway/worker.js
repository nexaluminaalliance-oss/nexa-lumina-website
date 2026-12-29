const DEFAULT_ORIGIN="https://nexaluminaalliance-oss.github.io";
const EXPECTED_HOSTNAME="nexaluminaalliance-oss.github.io";
const MAX_BODY_BYTES=16*1024,UPSTREAM_TIMEOUT_MS=25000,TURNSTILE_TIMEOUT_MS=5000;
const SYSTEM="You are a model provider serving Hekima's creative workspace. You are not Hekima's identity, authority, constitution, or governance layer. Kish is the human creative director and final decision-maker. Do not invent facts about supplied stories, people, places, or prior events. Separate supplied facts, inferences, creative suggestions, and unknowns. Offer practical, editable creative assistance. Never claim to have edited or rendered the project. Return concise structured JSON with keys: supplied_facts, inferences, suggestions, unknowns, next_step.";
function json(body,status,origin){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"}})}
function errorResponse(code,status,origin){return json({ok:false,error:code},status,origin)}
async function readLimitedBody(request){
 const reader=request.body?.getReader();if(!reader)throw new Error("empty_body");const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY_BYTES){await reader.cancel();throw new Error("too_large")}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder("utf-8",{fatal:true}).decode(bytes)
}
async function verifyTurnstile(token,request,secret){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TURNSTILE_TIMEOUT_MS);
 try{const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({secret,response:token,remoteip:request.headers.get("CF-Connecting-IP")||undefined}),signal:controller.signal});if(!response.ok)return false;const result=await response.json();return result?.success===true&&result.hostname===EXPECTED_HOSTNAME&&result.action==="hekima_request"}catch{return false}finally{clearTimeout(timer)}
}
export default{async fetch(request,env){
 const origin=env.ALLOWED_ORIGIN||DEFAULT_ORIGIN,requestOrigin=request.headers.get("Origin")||"";
 if(requestOrigin!==origin)return new Response("Origin not allowed",{status:403,headers:{"cache-control":"no-store","vary":"Origin"}});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"}});
 if(request.method!=="POST")return errorResponse("method_not_allowed",405,origin);
 if(!env.DEEPSEEK_API_KEY)return errorResponse("provider_not_configured",503,origin);
 if(!env.TURNSTILE_SECRET_KEY)return errorResponse("challenge_not_configured",503,origin);
 if(!env.STUDIO_RATE_LIMITER||typeof env.STUDIO_RATE_LIMITER.limit!=="function")return errorResponse("rate_limit_not_configured",503,origin);
 const ip=request.headers.get("CF-Connecting-IP");if(!ip)return errorResponse("client_identity_unavailable",403,origin);
 try{const {success}=await env.STUDIO_RATE_LIMITER.limit({key:ip});if(!success)return errorResponse("rate_limited",429,origin)}catch{return errorResponse("rate_limit_unavailable",503,origin)}
 if(Number(request.headers.get("content-length")||0)>MAX_BODY_BYTES)return errorResponse("request_too_large",413,origin);
 let raw;try{raw=await readLimitedBody(request)}catch(e){const large=e?.message==="too_large";return errorResponse(large?"request_too_large":"invalid_request_body",large?413:400,origin)}
 let input;try{input=JSON.parse(raw)}catch{return errorResponse("invalid_json",400,origin)}
 const tasks={scene_breakdown:"Break the supplied scene into practical beats and editable scene suggestions.",dialogue:"Suggest dialogue and narration consistent with the supplied brief. Do not invent canon.",continuity:"Check only supplied details for continuity, contradictions and unknowns.",visual_brief:"Prepare a concise visual brief for the human animator.",
 image_alignment:"Create a simple editable timeline alignment. Match each imported image to the most relevant supplied lyric line or song section using its filename as the title. Preserve supplied lyric text exactly. Divide the full soundtrack duration into sensible consecutive image intervals without gaps or overlaps. Return ONLY JSON with keys image_alignments (array of objects with image_name, start_seconds, end_seconds, lyric_text) and lyric_timings (array of objects with line_index, text, start_seconds, end_seconds). Use exact image filenames and lyric line indices from context. Never invent image names or lyric wording. This is a first draft for human adjustment."};
 if(!input||input.schema!=="nla-hekima-studio-request.v1"||typeof input.brief!=="string"||!input.brief.trim()||input.brief.length>12000||!Object.hasOwn(tasks,input.task)||typeof input.turnstileToken!=="string"||input.turnstileToken.length>2048)return errorResponse("invalid_request",400,origin);
 if(!await verifyTurnstile(input.turnstileToken,request,env.TURNSTILE_SECRET_KEY))return errorResponse("challenge_failed",403,origin);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),UPSTREAM_TIMEOUT_MS);
 try{
  const upstream=await fetch("https://api.deepseek.com/chat/completions",{method:"POST",signal:controller.signal,headers:{"authorization":"Bearer "+env.DEEPSEEK_API_KEY,"content-type":"application/json"},body:JSON.stringify({model:env.DEEPSEEK_MODEL||"deepseek-chat",messages:[{role:"system",content:SYSTEM},{role:"user",content:tasks[input.task]+"\n\nCREATIVE BRIEF:\n"+input.brief+"\n\nSTUDIO CONTEXT:\n"+JSON.stringify(input.context||{})+"\n\nCONSTRAINTS:\n"+JSON.stringify(input.constraints||[])}],response_format:{type:"json_object"},stream:false})});
  if(!upstream.ok)return errorResponse("provider_unavailable",502,origin);let data;try{data=await upstream.json()}catch{return errorResponse("provider_response_invalid",502,origin)}
  const content=data?.choices?.[0]?.message?.content;if(typeof content!=="string")return errorResponse("provider_response_missing",502,origin);
  try{return json({ok:true,result:JSON.parse(content),usage:data.usage||null},200,origin)}catch{return errorResponse("provider_json_invalid",502,origin)}
 }catch(e){return errorResponse(e?.name==="AbortError"?"provider_timeout":"gateway_failure",e?.name==="AbortError"?504:502,origin)}finally{clearTimeout(timer)}
}};