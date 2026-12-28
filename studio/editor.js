(()=> {
 const main=document.querySelector('main'), source=main?.querySelector(':scope > section'), aside=main?.querySelector(':scope > aside');
 if(!main||!source||!aside)return;
 const head=source.querySelector('.head'),stage=source.querySelector('.stage'),transport=source.querySelector('.transport'),note=source.querySelector(':scope > .note');
 const audio=source.querySelector(':scope > #audioPanel')||source.querySelector(':scope > .media:not(#transcriberPanel)');
 const visual=aside.querySelector(':scope > .sect:first-child'),scene=aside.querySelector(':scope > .sect:nth-child(2)'),inspector=aside.querySelector(':scope > .sect:nth-child(3)');
 const assistant=aside.querySelector('.assistant'),finish=aside.querySelector(':scope > .sect:last-child');
 const transcriber=source.querySelector('#transcriberPanel'),lyrics=source.querySelector('#lyricText')?.closest('.media');
 if(!head||!stage||!transport||!visual||!scene||!inspector)return;
 const creative=document.createElement('section');creative.className='nla-creative-desk';creative.setAttribute('aria-label','Creative Desk');
 const preview=document.createElement('section');preview.className='nla-preview';
 const bin=document.createElement('aside');bin.className='nla-bin';bin.setAttribute('aria-label','Media library');
 const right=document.createElement('aside');right.className='nla-inspector';right.setAttribute('aria-label','Inspector');
 const timeline=document.createElement('section');timeline.className='nla-timeline';timeline.setAttribute('aria-label','Timeline overview');
 const timelineHead=document.createElement('div');timelineHead.className='nla-timeline-head';
 const heading=document.createElement('h2');heading.textContent='Timeline';
 const readout=document.createElement('small');readout.id='nlaTimelineReadout';readout.textContent='Select a clip or move the playhead';
 timelineHead.append(heading,readout);
 const tracks=document.createElement('div');tracks.id='nlaTimelineTracks';timeline.append(timelineHead,tracks);
 const tabs=document.createElement('nav');tabs.className='nla-tabs';tabs.setAttribute('aria-label','Studio workspaces');
 const workspace=document.createElement('div');workspace.className='nla-workspace';
 const panels={creative:document.createElement('section'),studio:document.createElement('section'),media:document.createElement('section'),lyrics:document.createElement('section'),production:document.createElement('section')};
 Object.entries(panels).forEach(([key,p])=>{p.className='nla-tab-panel';p.dataset.panel=key;p.id='nla-panel-'+key});
 const tabInfo=[['creative','✦','Creative Desk','Ideas & storyboards'],['studio','▣','Studio','Canvas & inspector'],['media','▧','Media Library','Images & soundtrack'],['lyrics','♫','Lyrics','Transcribe & time'],['production','▶','Production','Timeline & export']];
 function activate(key,save=true){
   if(!panels[key])return;
   Object.entries(panels).forEach(([name,p])=>{const active=name===key;p.hidden=!active;p.classList.toggle('active',active)});
   tabs.querySelectorAll('[role=tab]').forEach(b=>{const active=b.dataset.tab===key;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1});
   if(save)try{localStorage.setItem('nla_studio_active_tab',key)}catch{}
 }
 tabInfo.forEach(([key,symbol,label,sub])=>{
   const b=document.createElement('button');b.type='button';b.className='nla-tab';b.dataset.tab=key;b.setAttribute('role','tab');b.setAttribute('aria-controls',panels[key].id);b.innerHTML='<span class="nla-tab-icon" aria-hidden="true">'+symbol+'</span><span class="nla-tab-copy"><strong>'+label+'</strong><small>'+sub+'</small></span>';b.addEventListener('click',()=>activate(key));tabs.append(b);
   panels[key].setAttribute('role','tabpanel');panels[key].setAttribute('aria-labelledby','nla-tab-'+key);b.id='nla-tab-'+key;
 });
 preview.append(head,stage,transport);if(note)preview.append(note);
 bin.append(visual,scene);if(audio)bin.append(audio);
 right.append(inspector);
 const production=document.createElement('div');production.className='nla-production-layout';production.append(timeline);if(finish)production.append(finish);
 if(assistant)creative.append(assistant);
 panels.creative.append(creative);
 panels.studio.append(preview,right);
 panels.media.append(bin);
 const lyricWorkspace=document.createElement('div');lyricWorkspace.className='nla-lyrics-layout';if(transcriber)lyricWorkspace.append(transcriber);if(lyrics)lyricWorkspace.append(lyrics);
 panels.lyrics.append(lyricWorkspace);
 panels.production.append(production);
 workspace.append(...Object.values(panels));
 main.replaceChildren(tabs,workspace);main.classList.add('nla-editor-shell');document.body.classList.add('nla-editor-mode');
 let initial='creative';try{const saved=localStorage.getItem('nla_studio_active_tab');if(panels[saved])initial=saved}catch{}activate(initial,false);
 tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const buttons=[...tabs.querySelectorAll('[role=tab]')],i=buttons.indexOf(document.activeElement);const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].focus();buttons[next].click()});
 function time(){return Math.max(.1,Number(document.getElementById('scrub')?.max)||5)}
 let zoom=1,snap=false,dragState=null,waveformReady=false;
 const controls=document.createElement('div');controls.className='nla-timeline-controls';
 controls.innerHTML='<label class="nla-snap"><input id="nlaSnap" type="checkbox"> Snap to 0.1s</label><label class="nla-zoom">Zoom <input id="nlaZoom" type="range" min="1" max="8" step="0.5" value="1"><span id="nlaZoomValue">1×</span></label><span class="nla-timeline-help">Drag a clip to move it · drag its edges to trim</span>';
 timelineHead.append(controls);
 const scroll=document.createElement('div');scroll.className='nla-timeline-scroll';tracks.replaceWith(scroll);scroll.append(tracks);
 const audioTrack=document.createElement('div');audioTrack.className='nla-track nla-audio-track';audioTrack.innerHTML='<span class="nla-track-label">AUDIO</span><div class="nla-track-items"><div class="nla-waveform" aria-label="Audio waveform preview"></div></div>';scroll.insertBefore(audioTrack,tracks);
 const ruler=document.createElement('div');ruler.className='nla-time-ruler';scroll.insertBefore(ruler,audioTrack);
 function setPlayhead(value){const input=document.getElementById('scrub');if(!input)return;input.value=Math.max(0,Math.min(time(),value));input.dispatchEvent(new Event('input',{bubbles:true}))}
 function setField(row,index,value){const fields=row?.querySelectorAll('input');if(!fields||!fields[index])return;fields[index].value=String(Math.max(0,value));fields[index].dispatchEvent(new Event('change',{bubbles:true}))}
 function snapTime(v){return snap?Math.round(v*10)/10:v}
 function durationFromFields(row,kind){const f=row.querySelectorAll('input');return kind==='lyric'?{start:Number(f[1]?.value)||0,end:Number(f[2]?.value)||time()}:{start:Number(f[0]?.value)||0,end:Number(f[1]?.value)||time()}}
 function timelineClip(label,start,end,kind,row,index){
  const clip=document.createElement('div');clip.className='nla-clip'+(kind==='lyric'?' lyric':'');clip.tabIndex=0;clip.setAttribute('role','group');clip.setAttribute('aria-label',label+', '+start.toFixed(1)+' to '+end.toFixed(1)+' seconds');
  clip.style.left=(start/time()*100)+'%';clip.style.width=Math.max(.6,(end-start)/time()*100)+'%';clip.textContent=label;clip.title=label+' · '+start.toFixed(2)+'–'+end.toFixed(2)+'s';
  const left=document.createElement('span'),right=document.createElement('span');left.className='nla-trim nla-trim-left';right.className='nla-trim nla-trim-right';left.setAttribute('aria-label','Trim start');right.setAttribute('aria-label','Trim end');clip.append(left,right);
  clip.addEventListener('pointerdown',ev=>{
   if(ev.target!==clip&&ev.target!==left&&ev.target!==right)return;
   ev.preventDefault();const area=clip.parentElement,rect=area.getBoundingClientRect();const current=durationFromFields(row,kind);
   dragState={clip,row,kind,mode:ev.target===left?'left':ev.target===right?'right':'move',x:ev.clientX,scale:rect.width/(time()*zoom),start:current.start,end:current.end,changed:false};
   clip.setPointerCapture(ev.pointerId);
  });
  clip.addEventListener('pointermove',ev=>{
   if(!dragState||dragState.clip!==clip)return;
   const d=(ev.clientX-dragState.x)/Math.max(1,dragState.scale),min=.1;let a=dragState.start,b=dragState.end;
   if(dragState.mode==='move'){const len=b-a;a=Math.max(0,Math.min(time()-len,snapTime(a+d)));b=a+len}
   if(dragState.mode==='left')a=Math.max(0,Math.min(b-min,snapTime(a+d)));
   if(dragState.mode==='right')b=Math.min(time(),Math.max(a+min,snapTime(b+d)));
   if(kind==='lyric'){setField(row,1,a);setField(row,2,b)}else{setField(row,0,a);setField(row,1,b)}
   dragState.changed=true;
  });
  const finish=()=>{if(dragState?.clip===clip){dragState=null;render()}};
  clip.addEventListener('pointerup',finish);clip.addEventListener('pointercancel',finish);
  clip.addEventListener('click',()=>setPlayhead(start));
  clip.addEventListener('keydown',ev=>{if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;ev.preventDefault();const step=ev.shiftKey?1:.1,d=ev.key==='ArrowRight'?step:-step,a=durationFromFields(row,kind);if(kind==='lyric'){setField(row,1,Math.max(0,a.start+d));setField(row,2,Math.max(.1,a.end+d))}else{setField(row,0,Math.max(0,a.start+d));setField(row,1,Math.max(.1,a.end+d))}});
  return clip;
 }
 function makeTrack(label,rows,kind){const row=document.createElement('div');row.className='nla-track';const name=document.createElement('span');name.className='nla-track-label';name.textContent=label;const area=document.createElement('div');area.className='nla-track-items';area.style.width=(zoom*100)+'%';rows.forEach((el,i)=>{const f=el.querySelectorAll('input'),start=Number(f[kind==='lyric'?1:0]?.value)||0,end=Number(f[kind==='lyric'?2:1]?.value)||time();const labelText=kind==='lyric'?(f[0]?.value||'Lyric'):(el.querySelector('.layer')?.textContent.trim()||'Visual');area.append(timelineClip(labelText,start,end,kind,el,i))});const playhead=document.createElement('span');playhead.className='nla-playhead';const range=document.createElement('input');range.className='nla-timeline-range';range.type='range';range.min='0';range.max=String(time());range.step='.01';range.value=document.getElementById('scrub')?.value||0;range.setAttribute('aria-label','Timeline playhead');range.style.width=(zoom*100)+'%';range.addEventListener('input',()=>setPlayhead(Number(range.value)));row.append(name,area,playhead,range);return row}
 function renderRuler(){ruler.replaceChildren();ruler.style.width=(zoom*100)+'%';const d=time(),step=d<=15?1:d<=60?5:10;for(let s=0;s<=d;s+=step){const mark=document.createElement('span');mark.style.left=(s/d*100)+'%';mark.textContent=s+'s';ruler.append(mark)}}
 function render(){tracks.replaceChildren();const layers=[...document.querySelectorAll('#layers > div')].filter(x=>x.querySelector('.layer'));const lyricRows=[...document.querySelectorAll('#lyricList .lyric-row')];tracks.append(makeTrack('VISUALS',layers,'visual'));tracks.append(makeTrack('LYRICS',lyricRows,'lyric'));renderRuler();sync()}
 function sync(){const scrub=document.getElementById('scrub'),value=Number(scrub?.value)||0,d=time();timeline.querySelectorAll('.nla-playhead').forEach(p=>p.style.left=(value/d*100)+'%');timeline.querySelectorAll('.nla-timeline-range').forEach(r=>r.value=value);readout.textContent=value.toFixed(2)+'s / '+d.toFixed(2)+'s'}
 function drawWaveform(){const host=audioTrack.querySelector('.nla-waveform');host.replaceChildren();const audio=document.getElementById('audio');if(!audio?.src){host.textContent='Load soundtrack to view waveform';return}host.textContent='Waveform preview unavailable until audio is decoded';try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;fetch(audio.src).then(r=>r.arrayBuffer()).then(buf=>{const ctx=new AC();return ctx.decodeAudioData(buf).finally(()=>ctx.close())}).then(data=>{const channel=data.getChannelData(0),bars=180,step=Math.max(1,Math.floor(channel.length/bars)),values=[];for(let i=0;i<bars;i++){let peak=0;for(let j=0;j<step&&i*step+j<channel.length;j++)peak=Math.max(peak,Math.abs(channel[i*step+j]));values.push(peak)}host.replaceChildren();values.forEach(v=>{const bar=document.createElement('i');bar.style.height=Math.max(3,Math.round(v*34))+'px';host.append(bar)});waveformReady=true}).catch(()=>{host.textContent='Waveform preview unavailable'})}catch{host.textContent='Waveform preview unavailable'}}
 const zoomInput=controls.querySelector('#nlaZoom');zoomInput.addEventListener('input',()=>{zoom=Number(zoomInput.value)||1;controls.querySelector('#nlaZoomValue').textContent=zoom+'×';render()});
 controls.querySelector('#nlaSnap').addEventListener('change',e=>{snap=e.target.checked});
 const scrub=document.getElementById('scrub');scrub?.addEventListener('input',sync);
 const layersRoot=document.getElementById('layers'),lyricsRoot=document.getElementById('lyricList');
 if(layersRoot)new MutationObserver(()=>render()).observe(layersRoot,{childList:true,subtree:true,characterData:true});
 if(lyricsRoot)new MutationObserver(()=>render()).observe(lyricsRoot,{childList:true,subtree:true,characterData:true});
 const audioEl=document.getElementById('audio');audioEl?.addEventListener('loadedmetadata',()=>{render();drawWaveform()});audioEl?.addEventListener('loadstart',()=>{if(audioEl.src)drawWaveform()});
 render();drawWaveform();window.addEventListener('resize',sync);
})();