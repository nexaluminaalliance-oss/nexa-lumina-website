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
 function time(){return Math.max(.001,Number(document.getElementById('scrub')?.max)||5)}
 function makeTrack(label,entries,kind){const row=document.createElement('div');row.className='nla-track';const name=document.createElement('span');name.className='nla-track-label';name.textContent=label;const area=document.createElement('div');area.className='nla-track-items';for(const item of entries){const clip=document.createElement('button');clip.type='button';clip.className='nla-clip'+(kind==='lyric'?' lyric':'');const start=Math.max(0,Number(item.start)||0),end=Math.max(start+.02,Number(item.end)||time());clip.style.left=(start/time()*100)+'%';clip.style.width=Math.max(.5,(end-start)/time()*100)+'%';clip.textContent=item.name||item.text||'Layer';clip.title=(item.name||item.text||'Clip')+' · '+start.toFixed(2)+'–'+end.toFixed(2)+'s';clip.addEventListener('click',()=>{const input=document.getElementById('scrub');if(input){input.value=start;input.dispatchEvent(new Event('input',{bubbles:true}))}if(item.id){const layer=document.querySelector('#layers .layer');const candidates=[...document.querySelectorAll('#layers .layer')];const match=candidates.find(x=>x.textContent.trim().endsWith(item.name));if(match)match.click()}});area.append(clip)}const playhead=document.createElement('span');playhead.className='nla-playhead';playhead.dataset.playhead='1';const range=document.createElement('input');range.className='nla-timeline-range';range.type='range';range.min='0';range.max=String(time());range.step='.01';range.value=document.getElementById('scrub')?.value||0;range.setAttribute('aria-label','Timeline playhead');range.addEventListener('input',()=>{const scrub=document.getElementById('scrub');if(scrub){scrub.value=range.value;scrub.dispatchEvent(new Event('input',{bubbles:true}))}});row.append(name,area,playhead,range);return row}
 function render(){tracks.replaceChildren();const layers=[...document.querySelectorAll('#layers .layer')];const layerData=layers.map((el,i)=>{const wrap=el.parentElement;const fields=wrap.querySelectorAll('input');return{name:el.textContent.trim(),start:Number(fields[0]?.value)||0,end:Number(fields[1]?.value)||time()}});tracks.append(makeTrack('VISUALS',layerData,'visual'));const lyricRows=[...document.querySelectorAll('#lyricList .lyric-row')];const lyricData=lyricRows.map(row=>{const fields=row.querySelectorAll('input');return{text:fields[0]?.value||'Lyric',start:Number(fields[1]?.value)||0,end:Number(fields[2]?.value)||time()}});tracks.append(makeTrack('LYRICS',lyricData,'lyric'));sync()}
 function sync(){const scrub=document.getElementById('scrub'),value=Number(scrub?.value)||0,d=time();timeline.querySelectorAll('.nla-playhead').forEach(p=>p.style.left=(value/d*100)+'%');timeline.querySelectorAll('.nla-timeline-range').forEach(r=>r.value=value);readout.textContent=value.toFixed(2)+'s / '+d.toFixed(2)+'s'}
 const scrub=document.getElementById('scrub');scrub?.addEventListener('input',sync);
 const observer=new MutationObserver(()=>render());observer.observe(document.getElementById('layers'),{childList:true,subtree:true,characterData:true});observer.observe(document.getElementById('lyricList'),{childList:true,subtree:true,characterData:true});
 render();window.addEventListener('resize',()=>document.body.classList.toggle('nla-editor-mode',window.matchMedia('(min-width:760px) and (orientation:landscape)').matches));
})();