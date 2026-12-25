/**
 * NLA Studio → Hekima → DeepSeek gateway
 * Cloudflare Worker template. Deploy separately; never put provider secrets in the browser.
 * Required Worker secret: DEEPSEEK_API_KEY
 * Optional variable: ALLOWED_ORIGIN (defaults to the public Studio origin).
 */
const DEFAULT_ORIGIN = "https://nexaluminaalliance-oss.github.io";
const SYSTEM = `You are a model provider serving a request prepared for Hekima's creative workspace.
You are not Hekima's identity, authority, constitution, or governance layer.
Kish is the human creative director and final decision-maker.
Do not invent facts about supplied stories, people, places, or prior events.
Clearly separate supplied facts, inferences, creative suggestions, and unknowns.
Offer practical, editable creative assistance. Never claim to have edited or rendered the project.
Respect the user's brief, language, cultural context, and stated creative intent.
Return concise structured JSON with keys: supplied_facts, inferences, suggestions, unknowns, next_step.`;
function response(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status, headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "Origin"
    }
  });
}
export default {
 async fetch(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
  if (origin !== allowed) return new Response("Origin not allowed", {status:403});
  if (request.method === "OPTIONS") return new Response(null,{status:204,headers:{
    "access-control-allow-origin":allowed,"access-control-allow-methods":"POST, OPTIONS",
    "access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"
  }});
  if (request.method !== "POST") return response({error:"method_not_allowed"},405,allowed);
  if (!env.DEEPSEEK_API_KEY) return response({error:"provider_not_configured",message:"DeepSeek key has not been configured on the server."},503,allowed);
  let input;
  try { input = await request.json(); } catch { return response({error:"invalid_json"},400,allowed); }
  if (!input || input.schema !== "nla-hekima-studio-request.v1" ||
      typeof input.brief !== "string" || !input.brief.trim() ||
      input.brief.length > 12000 ||
      !["scene_breakdown","dialogue","continuity","visual_brief"].includes(input.task)) {
    return response({error:"invalid_request"},400,allowed);
  }
  const task = {
    scene_breakdown:"Break the supplied scene into practical beats and editable scene suggestions.",
    dialogue:"Suggest dialogue and narration consistent with the supplied brief. Do not invent canon.",
    continuity:"Check only the supplied details for continuity, contradictions and unknowns.",
    visual_brief:"Prepare a concise visual brief for the human animator; do not dictate animation choices."
  }[input.task];
  const upstream = await fetch("https://api.deepseek.com/chat/completions", {
    method:"POST",
    headers:{"authorization":"Bearer "+env.DEEPSEEK_API_KEY,"content-type":"application/json"},
    body:JSON.stringify({
      model:env.DEEPSEEK_MODEL || "deepseek-chat",
      messages:[
        {role:"system",content:SYSTEM},
        {role:"user",content:task+"\n\nCREATIVE BRIEF:\n"+input.brief+"\n\nSTUDIO CONTEXT:\n"+JSON.stringify(input.context||{})+"\n\nCONSTRAINTS:\n"+JSON.stringify(input.constraints||[])}
      ],
      response_format:{type:"json_object"},
      stream:false
    })
  });
  const raw = await upstream.text();
  if (!upstream.ok) return response({error:"provider_error",status:upstream.status},502,allowed);
  let data;
  try { data=JSON.parse(raw); } catch { return response({error:"provider_response_invalid"},502,allowed); }
  const content=data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") return response({error:"provider_response_missing"},502,allowed);
  try { return response({ok:true,result:JSON.parse(content),usage:data.usage||null},200,allowed); }
  catch { return response({error:"provider_json_invalid"},502,allowed); }
 }
};