/**
 * NLA Studio → Hekima → DeepSeek gateway
 * Cloudflare Worker. Fail-closed until Turnstile is configured.
 * Required secrets: DEEPSEEK_API_KEY, TURNSTILE_SECRET_KEY
 * Optional vars: ALLOWED_ORIGIN, DEEPSEEK_MODEL
 */
const DEFAULT_ORIGIN = "https://nexaluminaalliance-oss.github.io";
const MAX_BODY_BYTES = 16 * 1024;
const MAX_BRIEF_CHARS = 12000;
const SYSTEM = `You are a model provider serving a request prepared for Hekima's creative workspace.
You are not Hekima's identity, authority, constitution, or governance layer.
Kish is the human creative director and final decision-maker.
Do not invent facts about supplied stories, people, places, or prior events.
Clearly separate supplied facts, inferences, creative suggestions, and unknowns.
Offer practical, editable creative assistance. Never claim to have edited or rendered the project.
Respect the user's brief, language, cultural context, and stated creative intent.
Return concise structured JSON with keys: supplied_facts, inferences, suggestions, unknowns, next_step.`;
function response(body, status, origin) {
  return new Response(JSON.stringify(body), { status, headers: {
    "content-type":"application/json; charset=utf-8", "cache-control":"no-store",
    "access-control-allow-origin":origin, "access-control-allow-methods":"POST, OPTIONS",
    "access-control-allow-headers":"content-type", "vary":"Origin",
    "x-content-type-options":"nosniff"
  }});
}
async function verifyTurnstile(token, secret, ip) {
  const form = new URLSearchParams({secret, response:token});
  if (ip) form.set("remoteip",ip);
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),8000);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method:"POST", body:form, signal:controller.signal
    });
    if (!r.ok) return false;
    const data = await r.json();
    return data.success === true;
  } catch { return false; }
  finally { clearTimeout(timer); }
}
export default {
 async fetch(request, env) {
  const origin=request.headers.get("Origin")||"";
  const allowed=env.ALLOWED_ORIGIN||DEFAULT_ORIGIN;
  if (origin!==allowed) return new Response("Origin not allowed",{status:403});
  if (request.method==="OPTIONS") return new Response(null,{status:204,headers:{
    "access-control-allow-origin":allowed,"access-control-allow-methods":"POST, OPTIONS",
    "access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"
  }});
  if (request.method!=="POST") return response({error:"method_not_allowed"},405,allowed);
  if (!env.DEEPSEEK_API_KEY || !env.TURNSTILE_SECRET_KEY)
    return response({error:"gateway_not_configured",message:"Server-side provider and challenge secrets are required."},503,allowed);
  const length=Number(request.headers.get("content-length")||0);
  if (length>MAX_BODY_BYTES) return response({error:"request_too_large"},413,allowed);
  let raw,input;
  try {
    raw=await request.text();
    if (new TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES) return response({error:"request_too_large"},413,allowed);
    input=JSON.parse(raw);
  } catch { return response({error:"invalid_json"},400,allowed); }
  if (!input || input.schema!=="nla-hekima-studio-request.v1" ||
      typeof input.brief!=="string" || !input.brief.trim() ||
      input.brief.length>MAX_BRIEF_CHARS ||
      !["scene_breakdown","dialogue","continuity","visual_brief"].includes(input.task) ||
      typeof input.turnstile_token!=="string" || !input.turnstile_token)
    return response({error:"invalid_request"},400,allowed);
  const ip=request.headers.get("CF-Connecting-IP")||"";
  const verified=await verifyTurnstile(input.turnstile_token,env.TURNSTILE_SECRET_KEY,ip);
  if (!verified) return response({error:"challenge_failed"},403,allowed);
  const task={
    scene_breakdown:"Break the supplied scene into practical beats and editable scene suggestions.",
    dialogue:"Suggest dialogue and narration consistent with the supplied brief. Do not invent canon.",
    continuity:"Check only the supplied details for continuity, contradictions and unknowns.",
    visual_brief:"Prepare a concise visual brief for the human animator; do not dictate animation choices."
  }[input.task];
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),25000);
  try {
    const upstream=await fetch("https://api.deepseek.com/chat/completions",{
      method:"POST",signal:controller.signal,
      headers:{"authorization":"Bearer "+env.DEEPSEEK_API_KEY,"content-type":"application/json"},
      body:JSON.stringify({model:env.DEEPSEEK_MODEL||"deepseek-chat",messages:[
        {role:"system",content:SYSTEM},
        {role:"user",content:task+"\\n\\nCREATIVE BRIEF:\\n"+input.brief+"\\n\\nSTUDIO CONTEXT:\\n"+JSON.stringify(input.context||{})+"\\n\\nCONSTRAINTS:\\n"+JSON.stringify(input.constraints||[])}
      ],response_format:{type:"json_object"},stream:false,max_tokens:1200})
    });
    if (!upstream.ok) return response({error:"provider_error",status:upstream.status},502,allowed);
    let data;
    try { data=await upstream.json(); } catch { return response({error:"provider_response_invalid"},502,allowed); }
    const content=data?.choices?.[0]?.message?.content;
    if (typeof content!=="string") return response({error:"provider_response_missing"},502,allowed);
    try { return response({ok:true,result:JSON.parse(content),usage:data.usage||null},200,allowed); }
    catch { return response({error:"provider_json_invalid"},502,allowed); }
  } catch { return response({error:"provider_timeout_or_network_failure"},502,allowed); }
  finally { clearTimeout(timer); }
 }
};