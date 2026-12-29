const DEFAULT_ORIGIN="https://nexaluminaalliance-oss.github.io";
const EXPECTED_HOSTNAME="nexaluminaalliance-oss.github.io";
const PREVIEW_HOSTNAME="nla-studio-landscape-preview.pages.dev";
function isAllowedHostname(hostname){
 return hostname===EXPECTED_HOSTNAME||hostname===PREVIEW_HOSTNAME||hostname.endsWith("."+PREVIEW_HOSTNAME);
}
function isAllowedOrigin(origin,env){
 if(!origin)return false;
 try{
  const url=new URL(origin);
  if(url.protocol!=="https:"||url.origin!==origin)return false;
  const configured=[env.ALLOWED_ORIGIN,...String(env.ALLOWED_ORIGINS||"").split(",")].filter(Boolean);
  return configured.includes(origin)||isAllowedHostname(url.hostname);
 }catch{return false}
}
const MAX_BODY_BYTES=16*1024,UPSTREAM_TIMEOUT_MS=25000,TURNSTILE_TIMEOUT_MS=5000;
const SYSTEM="You are the story-development engine inside NLA Studio Creative Desk. You are not Hekima's identity, authority, constitution, or governance layer. Kish is the human creative director and final decision-maker. Never invent facts about supplied stories, people, places, or prior events. Clearly separate supplied_facts, inferences, creative_suggestions, unknowns, and next_step. For scene_breakdown, return a storyboard array of 3-8 ordered beats. For first_cut, return a storyboard array of 3-20 ordered editable scenes spanning the complete supplied soundtrack duration. Each scene must include scene_number, title, purpose, action, visual_description, camera, motion, lyric_or_dialogue, duration_seconds, start_seconds, end_seconds, asset_name (an exact filename from supplied image_assets), assets_needed, start_transform and end_transform. Each transform must contain numeric x, y, scale, rotation and opacity values for a 960x540 canvas. Use only supplied asset filenames; do not invent assets. Cover the full duration without gaps, preserve the supplied lyric order, and choose scenes that follow the supplied narrative. If timing cannot be inferred from supplied material, distribute scenes sensibly across the duration. Each beat must have: scene_number, title, purpose, action, visual_description, camera, motion, lyric_or_dialogue, duration_seconds, assets_needed, and keyframe_notes. Keep suggestions practical for a 16:9 landscape canvas and a human editor. Do not claim to have edited, rendered, or changed the project. Return valid JSON only with keys: supplied_facts, inferences, storyboard, creative_suggestions, suggestions, unknowns, next_step. If a field is not applicable, return an empty array or string.";
function json(body,status,origin){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"}})}
function errorResponse(code,status,origin){return json({ok:false,error:code},status,origin)}
async function readLimitedBody(request){
 const reader=request.body?.getReader();if(!reader)throw new Error("empty_body");const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY_BYTES){await reader.cancel();throw new Error("too_large")}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder("utf-8",{fatal:true}).decode(bytes)
}
async function verifyTurnstile(token,request,secret){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TURNSTILE_TIMEOUT_MS);
 try{const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({secret,response:token,remoteip:request.headers.get("CF-Connecting-IP")||undefined}),signal:controller.signal});if(!response.ok)return false;const result=await response.json();return result?.success===true&&isAllowedHostname(result.hostname)&&result.action==="hekima_request"}catch{return false}finally{clearTimeout(timer)}
}

const SESSION_TTL_SECONDS=6*60*60;
function toBase64Url(bytes){let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"")}
function fromBase64Url(value){const binary=atob(value.replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(binary,c=>c.charCodeAt(0))}
async function sessionKey(secret){const material=new TextEncoder().encode("NLA Studio session signing v1:"+secret);const digest=await crypto.subtle.digest("SHA-256",material);return crypto.subtle.importKey("raw",digest,{name:"HMAC",hash:"SHA-256"},false,["sign","verify"])}
async function issueSession(origin,secret){const payload=toBase64Url(new TextEncoder().encode(JSON.stringify({origin,exp:Math.floor(Date.now()/1000)+SESSION_TTL_SECONDS})));const key=await sessionKey(secret);const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload));return payload+"."+toBase64Url(new Uint8Array(signature))}
async function verifySession(token,origin,secret){try{if(typeof token!=="string"||token.length>1024)return false;const parts=token.split(".");if(parts.length!==2)return false;const key=await sessionKey(secret);const valid=await crypto.subtle.verify("HMAC",key,fromBase64Url(parts[1]),new TextEncoder().encode(parts[0]));if(!valid)return false;const payload=JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));return payload.origin===origin&&Number.isInteger(payload.exp)&&payload.exp>Math.floor(Date.now()/1000)&&payload.exp<=Math.floor(Date.now()/1000)+SESSION_TTL_SECONDS+60}catch{return false}}
export default{async fetch(request,env){
 const requestOrigin=request.headers.get("Origin")||"";
 if(!isAllowedOrigin(requestOrigin,env))return new Response("Origin not allowed",{status:403,headers:{"cache-control":"no-store","vary":"Origin"}});
 const origin=requestOrigin;
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"}});
 const url=new URL(request.url);
 if(request.method==="GET"&&url.pathname==="/health"){
  const checks={
   provider_configured:!!env.DEEPSEEK_API_KEY,
   challenge_configured:!!env.TURNSTILE_SECRET_KEY,
   rate_limit_configured:!!env.STUDIO_RATE_LIMITER&&typeof env.STUDIO_RATE_LIMITER.limit==="function"
  };
  return json({ok:true,service:"nla-hekima-gateway",reachable:true,ready:Object.values(checks).every(Boolean),checks},200,origin);
 }
 if(request.method!=="POST")return errorResponse("method_not_allowed",405,origin);
 if(!env.DEEPSEEK_API_KEY)return errorResponse("provider_not_configured",503,origin);
 if(!env.TURNSTILE_SECRET_KEY)return errorResponse("challenge_not_configured",503,origin);
 if(!env.STUDIO_RATE_LIMITER||typeof env.STUDIO_RATE_LIMITER.limit!=="function")return errorResponse("rate_limit_not_configured",503,origin);
 const ip=request.headers.get("CF-Connecting-IP");if(!ip)return errorResponse("client_identity_unavailable",403,origin);
 try{const {success}=await env.STUDIO_RATE_LIMITER.limit({key:ip});if(!success)return errorResponse("rate_limited",429,origin)}catch{return errorResponse("rate_limit_unavailable",503,origin)}
 if(Number(request.headers.get("content-length")||0)>MAX_BODY_BYTES)return errorResponse("request_too_large",413,origin);
 let raw;try{raw=await readLimitedBody(request)}catch(e){const large=e?.message==="too_large";return errorResponse(large?"request_too_large":"invalid_request_body",large?413:400,origin)}
 let input;try{input=JSON.parse(raw)}catch{return errorResponse("invalid_json",400,origin)}
 const tasks={first_cut:"Create a complete editable first-cut timeline plan from the supplied soundtrack duration, lyrics, story direction and exact available image assets.",scene_breakdown:"Break the supplied scene into practical beats and editable scene suggestions.",dialogue:"Suggest dialogue and narration consistent with the supplied brief. Do not invent canon.",continuity:"Check only supplied details for continuity, contradictions and unknowns.",visual_brief:"Prepare a concise visual brief for the human animator."};
 if(!input||typeof input!=="object"||Array.isArray(input))return errorResponse("invalid_request_object",400,origin);
 if(input.schema!=="nla-hekima-studio-request.v1")return errorResponse("invalid_schema",400,origin);
 if(typeof input.brief!=="string"||!input.brief.trim())return errorResponse("missing_brief",400,origin);
 if(input.brief.length>12000)return errorResponse("brief_too_long",413,origin);
 if(typeof input.task!=="string"||!Object.hasOwn(tasks,input.task))return errorResponse("unsupported_task",400,origin);
 let sessionToken=null;const hasSession=await verifySession(input.sessionToken,origin,env.TURNSTILE_SECRET_KEY);
 if(!hasSession){if(typeof input.turnstileToken!=="string"||input.turnstileToken.length>2048)return errorResponse("session_or_challenge_required",403,origin);if(!await verifyTurnstile(input.turnstileToken,request,env.TURNSTILE_SECRET_KEY))return errorResponse("challenge_failed",403,origin);try{sessionToken=await issueSession(origin,env.TURNSTILE_SECRET_KEY)}catch{return errorResponse("session_issue_failed",500,origin)}}else{try{sessionToken=await issueSession(origin,env.TURNSTILE_SECRET_KEY)}catch{return errorResponse("session_issue_failed",500,origin)}}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),UPSTREAM_TIMEOUT_MS);
 try{
  const upstream=await fetch("https://api.deepseek.com/chat/completions",{method:"POST",signal:controller.signal,headers:{"authorization":"Bearer "+env.DEEPSEEK_API_KEY,"content-type":"application/json"},body:JSON.stringify({model:env.DEEPSEEK_MODEL||"deepseek-chat",messages:[{role:"system",content:SYSTEM},{role:"user",content:tasks[input.task]+"\n\nCREATIVE BRIEF:\n"+input.brief+"\n\nSTUDIO CONTEXT:\n"+JSON.stringify(input.context||{})+"\n\nCONSTRAINTS:\n"+JSON.stringify(input.constraints||[])}],response_format:{type:"json_object"},stream:false})});
  if(!upstream.ok)return errorResponse("provider_unavailable",502,origin);let data;try{data=await upstream.json()}catch{return errorResponse("provider_response_invalid",502,origin)}
  const content=data?.choices?.[0]?.message?.content;if(typeof content!=="string")return errorResponse("provider_response_missing",502,origin);
  try{return json({ok:true,result:JSON.parse(content),usage:data.usage||null,session_token:sessionToken},200,origin)}catch{return errorResponse("provider_json_invalid",502,origin)}
 }catch(e){return errorResponse(e?.name==="AbortError"?"provider_timeout":"gateway_failure",e?.name==="AbortError"?504:502,origin)}finally{clearTimeout(timer)}
}};