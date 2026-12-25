const DEFAULT_ORIGIN="https://nexaluminaalliance-oss.github.io";
const MAX_BODY_BYTES=16000;
const SYSTEM=`You assist a human creative director in a creative workspace. You are not Hekima's identity, authority, constitution or governance layer. Kish is the final decision-maker. Do not invent facts. Separate supplied facts, inferences, creative suggestions and unknowns. Offer practical editable advice; never claim to have edited or rendered the project. Respect the supplied language and cultural context. Return JSON with keys supplied_facts, inferences, suggestions, unknowns, next_step.`;
function reply(body,status,origin){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type, x-studio-access-token","vary":"Origin","x-content-type-options":"nosniff"}})}
export default{async fetch(request,env){
 const origin=request.headers.get("Origin")||"",allowed=env.ALLOWED_ORIGIN||DEFAULT_ORIGIN;
 if(origin!==allowed)return new Response("Origin not allowed",{status:403});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":allowed,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type, x-studio-access-token","access-control-max-age":"600","vary":"Origin"}});
 if(request.method!=="POST")return reply({error:"method_not_allowed"},405,allowed);
 if(!env.STUDIO_ACCESS_TOKEN)return reply({error:"gateway_not_secured"},503,allowed);
 const supplied=request.headers.get("x-studio-access-token")||"";
 const enc=new TextEncoder();
 if(supplied.length!==env.STUDIO_ACCESS_TOKEN.length)return reply({error:"unauthorized"},401,allowed);
 const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(supplied)),crypto.subtle.digest("SHA-256",enc.encode(env.STUDIO_ACCESS_TOKEN))]);
 const aa=new Uint8Array(a),bb=new Uint8Array(b);let diff=0;for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
 if(diff!==0)return reply({error:"unauthorized"},401,allowed);
 if(!env.DEEPSEEK_API_KEY)return reply({error:"provider_not_configured"},503,allowed);
 const declared=Number(request.headers.get("content-length")||0);
 if(declared>MAX_BODY_BYTES)return reply({error:"request_too_large"},413,allowed);
 let raw,input;try{raw=await request.text();if(enc.encode(raw).length>MAX_BODY_BYTES)return reply({error:"request_too_large"},413,allowed);input=JSON.parse(raw)}catch{return reply({error:"invalid_json"},400,allowed)}
 if(!input||input.schema!=="nla-hekima-studio-request.v1"||typeof input.brief!=="string"||!input.brief.trim()||input.brief.length>12000||!["scene_breakdown","dialogue","continuity","visual_brief"].includes(input.task))return reply({error:"invalid_request"},400,allowed);
 const tasks={scene_breakdown:"Break the supplied scene into practical beats and editable suggestions.",dialogue:"Suggest dialogue and narration without inventing canon.",continuity:"Check supplied details for continuity, contradictions and unknowns.",visual_brief:"Prepare a concise visual brief for the human animator."};
 try{
  const upstream=await fetch("https://api.deepseek.com/chat/completions",{method:"POST",signal:AbortSignal.timeout(25000),headers:{"authorization":"Bearer "+env.DEEPSEEK_API_KEY,"content-type":"application/json"},body:JSON.stringify({model:env.DEEPSEEK_MODEL||"deepseek-chat",messages:[{role:"system",content:SYSTEM},{role:"user",content:tasks[input.task]+"\n\nBRIEF:\n"+input.brief+"\n\nCONTEXT:\n"+JSON.stringify(input.context||{})+"\n\nCONSTRAINTS:\n"+JSON.stringify(input.constraints||[])}],response_format:{type:"json_object"},stream:false,max_tokens:1800})});
  if(!upstream.ok)return reply({error:"provider_error",status:upstream.status},502,allowed);
  const data=await upstream.json().catch(()=>null),content=data?.choices?.[0]?.message?.content;
  if(typeof content!=="string")return reply({error:"provider_response_missing"},502,allowed);
  let result;try{result=JSON.parse(content)}catch{return reply({error:"provider_json_invalid"},502,allowed)}
  return reply({ok:true,result,usage:data.usage||null},200,allowed);
 }catch(error){return reply({error:"provider_unavailable",message:error?.name==="TimeoutError"?"AI provider timed out.":"AI provider could not be reached."},502,allowed)}
}};
