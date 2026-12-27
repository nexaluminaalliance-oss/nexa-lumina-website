(()=> {
 const $=id=>document.getElementById(id);
 const file=$('audioFile'),button=$('transcribeBtn'),status=$('transcribeStatus'),endpoint=$('transcribeEndpoint');
 const endpointKey='nla_transcribe_gateway_url';
 const DEFAULT_ENDPOINT='https://nla-sunbird-transcriber.asaphwangai.workers.dev';
 const savedEndpoint=(()=>{try{return localStorage.getItem(endpointKey)||sessionStorage.getItem('nla-transcribe-endpoint')||DEFAULT_ENDPOINT}catch{return DEFAULT_ENDPOINT}})();
 if(endpoint)endpoint.value=savedEndpoint;
 endpoint?.addEventListener('change',()=>{try{localStorage.setItem(endpointKey,endpoint.value.trim().replace(/\\/$/,''))}catch{}});
 endpoint?.addEventListener('blur',()=>{try{localStorage.setItem(endpointKey,endpoint.value.trim().replace(/\\/$/,''))}catch{}});
 let selected=null,segments=[];
 file.addEventListener('change',e=>{selected=e.target.files?.[0]||null;button.disabled=!selected;});
 function render(){
  const root=$('transcriptReview');root.replaceChildren();
  segments.forEach((seg,i)=>{
   const row=document.createElement('div');row.className='lyric-row';
   const text=document.createElement('textarea');text.value=seg.text;text.setAttribute('aria-label','Review transcript line');text.style.gridColumn='1/-1';text.style.minHeight='55px';text.oninput=()=>seg.text=text.value.normalize('NFC');
   const start=document.createElement('input');start.type='number';start.step='.01';start.min='0';start.value=seg.start;start.setAttribute('aria-label','Segment start seconds');start.onchange=()=>seg.start=Math.max(0,Number(start.value)||0);
   const end=document.createElement('input');end.type='number';end.step='.01';end.min='0';end.value=seg.end;end.setAttribute('aria-label','Segment end seconds');end.onchange=()=>seg.end=Math.max(seg.start+.05,Number(end.value)||seg.start+.05);
   const remove=document.createElement('button');remove.className='btn';remove.textContent='Remove';remove.onclick=()=>{segments.splice(i,1);render()};
   row.append(text,start,end,remove);root.append(row);
  });
  $('applyTranscript').disabled=!segments.length;
 }
 button.addEventListener('click',async()=>{
  if(!selected)return;
  const url=(endpoint?.value||'').trim();
  if(!url){status.textContent='Enter the secure gateway URL first.';return;}
  if(selected.size>20*1024*1024){status.textContent='Audio exceeds the 20 MB service limit.';return;}
  button.disabled=true;status.textContent='Sending audio to Sunbird AI for Gĩkũyũ transcription…';
  try{
   const form=new FormData();form.append('audio',selected,selected.name);form.append('language','kik');form.append('timestamps','true');
   const response=await fetch(url.replace(/\/$/,'')+'/transcribe',{method:'POST',body:form});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.message||result.error||'Transcription service unavailable.');
   const raw=Array.isArray(result.segments)?result.segments:[];
   if(raw.length)segments=raw.map(s=>({text:String(s.text||'').normalize('NFC'),start:Number(s.start),end:Number(s.end)})).filter(s=>s.text.trim()&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end>s.start);
   else {
    const full=String(result.audio_transcription||'').normalize('NFC').trim();
    if(!full)throw new Error('The service returned no transcript.');
    const duration=Number(result.duration_seconds)||Number($('audio').duration)||1;
    segments=[{text:full,start:0,end:Math.max(0.1,Math.min(duration,Number($('audio').duration)||duration))}];
   }
   render();status.textContent='Draft ready: '+segments.length+' segments. Correct every line and timing before adding it to the video.';
  }catch(error){status.textContent='Transcription failed: '+String(error.message||'Unknown error').slice(0,220);}
  finally{button.disabled=!selected;}
 });
 $('applyTranscript').addEventListener('click',()=>{
  const approved=segments.map(s=>({text:String(s.text).normalize('NFC').trim(),start:Number(s.start),end:Number(s.end)})).filter(s=>s.text&&s.end>s.start);
  if(!approved.length){status.textContent='No valid reviewed lines to add.';return;}
  window.dispatchEvent(new CustomEvent('nla-transcript-apply',{detail:{segments:approved}}));
  status.textContent='Reviewed draft added to the lyric timeline. Please play it back and make your final corrections.';
  segments=[];render();
 });
})();