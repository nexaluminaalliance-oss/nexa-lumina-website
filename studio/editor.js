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
 const bin=document.createElement('aside');bin.className='nla-bin';bin.setAttribute('aria-label','Media and scenes');
 const right=document.createElement('aside');right.className='nla-inspector';right.setAttribute('aria-label','Inspector and project actions');
 const timeline=document.createElement('section');timeline.className='nla-timeline';timeline.setAttribute('aria-label','Timeline overview');
 const timelineHead=document.createElement('div');timelineHead.className='nla-timeline-head';
 const heading=document.createElement('h2');heading.textContent='Timeline';
 const readout=document.createElement('small');readout.id='nlaTimelineReadout';readout.textContent='Select a clip or move the playhead';
 timelineHead.append(heading,readout);
 const tracks=document.createElement('div');tracks.id='nlaTimelineTracks';
 timeline.append(timelineHead,tracks);
 preview.append(head,stage,transport);if(note)preview.append(note);if(audio)preview.append(audio);
 bin.append(visual,scene);if(lyrics)bin.append(lyrics);if(transcriber)bin.append(transcriber);right.append(inspector);if(finish)right.append(finish);if(assistant)creative.append(assistant);
 main.replaceChildren(creative,bin,preview,right,timeline);main.classList.add('nla-editor-shell');document.body.classList.add('nla-editor-mode');
 function time(){return Math.max(.001,Number(document.getElementById('scrub')?.max)||5)}
 function makeTrack(label,entries,kind){const row=document.createElement('div');row.className='nla-track';const name=document.createElement('span');name.className='nla-track-label';name.textContent=label;const area=document.createElement('div');area.className='nla-track-items';for(const item of entries){const clip=document.createElement('button');clip.type='button';clip.className='nla-clip'+(kind==='lyric'?' lyric':'');const start=Math.max(0,Number(item.start)||0),end=Math.max(start+.02,Number(item.end)||time());clip.style.left=(start/time()*100)+'%';clip.style.width=Math.max(.5,(end-start)/time()*100)+'%';clip.textContent=item.name||item.text||'Layer';clip.title=(item.name||item.text||'Clip')+' · '+start.toFixed(2)+'–'+end.toFixed(2)+'s';clip.addEventListener('click',()=>{const input=document.getElementById('scrub');if(input){input.value=start;input.dispatchEvent(new Event('input',{bubbles:true}))}if(item.id){const layer=document.querySelector('#layers .layer');const candidates=[...document.querySelectorAll('#layers .layer')];const match=candidates.find(x=>x.textContent.trim().endsWith(item.name));if(match)match.click()}});area.append(clip)}const playhead=document.createElement('span');playhead.className='nla-playhead';playhead.dataset.playhead='1';const range=document.createElement('input');range.className='nla-timeline-range';range.type='range';range.min='0';range.max=String(time());range.step='.01';range.value=document.getElementById('scrub')?.value||0;range.setAttribute('aria-label','Timeline playhead');range.addEventListener('input',()=>{const scrub=document.getElementById('scrub');if(scrub){scrub.value=range.value;scrub.dispatchEvent(new Event('input',{bubbles:true}))}});row.append(name,area,playhead,range);return row}
 function render(){tracks.replaceChildren();const layers=[...document.querySelectorAll('#layers .layer')];const layerData=layers.map((el,i)=>{const wrap=el.parentElement;const fields=wrap.querySelectorAll('input');return{name:el.textContent.trim(),start:Number(fields[0]?.value)||0,end:Number(fields[1]?.value)||time()}});tracks.append(makeTrack('VISUALS',layerData,'visual'));const lyricRows=[...document.querySelectorAll('#lyricList .lyric-row')];const lyricData=lyricRows.map(row=>{const fields=row.querySelectorAll('input');return{text:fields[0]?.value||'Lyric',start:Number(fields[1]?.value)||0,end:Number(fields[2]?.value)||time()}});tracks.append(makeTrack('LYRICS',lyricData,'lyric'));sync()}
 function sync(){const scrub=document.getElementById('scrub'),value=Number(scrub?.value)||0,d=time();timeline.querySelectorAll('.nla-playhead').forEach(p=>p.style.left=(value/d*100)+'%');timeline.querySelectorAll('.nla-timeline-range').forEach(r=>r.value=value);readout.textContent=value.toFixed(2)+'s / '+d.toFixed(2)+'s'}
 const scrub=document.getElementById('scrub');scrub?.addEventListener('input',sync);
 const observer=new MutationObserver(()=>render());observer.observe(document.getElementById('layers'),{childList:true,subtree:true,characterData:true});observer.observe(document.getElementById('lyricList'),{childList:true,subtree:true,characterData:true});
 render();window.addEventListener('resize',()=>document.body.classList.toggle('nla-editor-mode',window.matchMedia('(min-width:760px) and (orientation:landscape)').matches));
})();