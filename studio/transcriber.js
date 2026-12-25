(()=> {
 const $=id=>document.getElementById(id);
 const file=$('audioFile'), button=$('transcribeBtn'), endpoint=$('transcribeEndpoint');
 let selected=null;
 file.addEventListener('change',e=>{selected=e.target.files?.[0]||null;button.disabled=!selected;});
 button.addEventListener('click',async()=>{
  if(!selected)return;
  const url=endpoint.value.trim();
  if(!url){$('transcribeStatus').textContent='Add the secure transcription gateway URL first.';return;}
  if(selected.size>20*1024*1024){$('transcribeStatus').textContent='Audio exceeds 20 MB.';return;}
  button.disabled=true;$('transcribeStatus').textContent='Transcribing… Keep this page open.';
  try{
   const form=new FormData();form.append('audio',selected,selected.name);form.append('language','kik');
   const res=await fetch(url.replace(/\/$/,'')+'/transcribe',{method:'POST',body:form});
   const data=await res.json().catch(()=>({}));
   if(!res.ok)throw new Error(data.message||data.error||'Transcription service unavailable.');
   const text=String(data.text||'').normalize('NFC').trim();
   if(!text)throw new Error('The transcription engine returned no text.');
   $('transcriptDraft').value=text;
   $('transcribeStatus').textContent='Draft ready. Listen and correct it before adding it to the timeline.';
  }catch(err){$('transcribeStatus').textContent='Transcription failed: '+err.message;}
  finally{button.disabled=!selected;}
 });
 $('applyTranscript').addEventListener('click',()=>{
  const text=$('transcriptDraft').value.normalize('NFC').trim();
  if(!text){$('transcribeStatus').textContent='There is no transcript to add.';return;}
  window.dispatchEvent(new CustomEvent('nla-transcript-apply',{detail:{text}}));
  $('transcribeStatus').textContent='Draft added as one full-track lyric cue. Split and time the lines yourself.';
 });
})();