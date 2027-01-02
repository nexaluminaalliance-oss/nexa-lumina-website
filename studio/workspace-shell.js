(()=> {
 const main=document.querySelector('main');
 if(!main)return;
 const tabs=[
  ['edit','Edit','Build and refine'],
  ['media','Media','Import and organise'],
  ['text','Text','Titles and transcript'],
  ['audio','Audio','Sound and timing'],
  ['presenter','Presenter','Creative assistance'],
  ['project','Project','Save and manage']
 ];
 const nav=document.createElement('nav');
 nav.className='workspace-nav';
 nav.setAttribute('aria-label','Production workspaces');
 nav.innerHTML='<div class="workspace-nav-label"><span>PRODUCTION DESK</span><small>Choose a workspace</small></div><div class="workspace-tab-list" role="tablist" aria-label="Production tools">'+tabs.map(([id,label,desc],i)=>'<button type="button" class="workspace-tab'+(i===0?' active':'')+'" role="tab" aria-selected="'+(i===0)+'" aria-controls="workspace-view-'+id+'" data-workspace-tab="'+id+'"><span>'+label+'</span><small>'+desc+'</small></button>').join('')+'</div>';
 main.parentNode.insertBefore(nav,main);

 const allSections=[...main.querySelectorAll('.sect')];
 const byEyebrow=(name)=>allSections.find(s=>(s.querySelector('.eyebrow')?.textContent||'').trim().toLowerCase()===name.toLowerCase());
 const build=byEyebrow('BUILD');
 const layers=byEyebrow('LAYERS');
 const inspector=byEyebrow('INSPECTOR');
 const audio=byEyebrow('AUDIO');
 const transcriber=allSections.find(s=>(s.querySelector('.eyebrow')?.textContent||'').toLowerCase().includes('transcriber'));
 const lyrics=byEyebrow('LYRICS');
 const presenter=allSections.find(s=>(s.querySelector('.eyebrow')?.textContent||'').toLowerCase().includes('hekima'));
 const project=byEyebrow('PROJECT');
 const imageBtn=document.getElementById('imageBtn');
 const imageFile=document.getElementById('imageFile');
 const textBtn=document.getElementById('textBtn');

 const dock=document.createElement('section');
 dock.className='workspace-dock';
 dock.setAttribute('aria-label','Selected production workspace');
 dock.innerHTML='<header class="workspace-dock-head"><div><p class="eyebrow" id="workspaceEyebrow">EDIT WORKSPACE</p><h2 id="workspaceTitle">Build your scene</h2><p id="workspaceDescription">Arrange visual elements and refine the selected scene.</p></div><span class="workspace-live"><i></i> LOCAL EDITING</span></header><div class="workspace-views"></div>';
 const views=dock.querySelector('.workspace-views');
 const descriptions={
  edit:['EDIT WORKSPACE','Build your scene','Arrange visual elements and refine the selected scene.'],
  media:['MEDIA WORKSPACE','Your production library','Bring in images and organise the visual material for this project.'],
  text:['TEXT WORKSPACE','Words, titles and lyrics','Create text layers, review transcription and place timed lines.'],
  audio:['AUDIO WORKSPACE','Sound and soundtrack','Load the soundtrack and review its place in the production.'],
  presenter:['PRESENTER WORKSPACE','Creative direction','Ask Hekima for ideas and review its suggestions before using them.'],
  project:['PROJECT WORKSPACE','Your production files','Save a portable project backup or open an existing project.']
 };
 for(const [id] of tabs){
  const view=document.createElement('div');
  view.className='workspace-view';
  view.id='workspace-view-'+id;
  view.dataset.workspaceView=id;
  view.hidden=id!=='edit';
  views.append(view);
 }
 const viewFor=id=>views.querySelector('[data-workspace-view="'+id+'"]');
 const move=(node,id)=>{if(node)viewFor(id).append(node)};
 if(layers)move(layers,'edit');
 if(inspector)move(inspector,'edit');
 if(audio)move(audio,'audio');
 if(transcriber)move(transcriber,'text');
 if(lyrics)move(lyrics,'text');
 if(presenter)move(presenter,'presenter');
 if(project)move(project,'project');

 if(build){
  build.remove();
  const mediaCard=document.createElement('section');
  mediaCard.className='sect workspace-card';
  mediaCard.innerHTML='<p class="eyebrow">IMPORT MEDIA</p><h2>Add to this production</h2><p class="help">Import an image to use in the visual preview. Your media stays in this project on this device.</p>';
  if(imageBtn)mediaCard.append(imageBtn);
  if(imageFile)mediaCard.append(imageFile);
  const library=document.createElement('div');
  library.className='workspace-library';
  library.innerHTML='<div class="workspace-library-head"><b>Project media</b><span id="workspaceMediaCount">0 items</span></div><div id="workspaceMediaItems" class="workspace-media-items"><span class="help">Imported media will appear here.</span></div>';
  mediaCard.append(library);
  viewFor('media').append(mediaCard);
 }
 if(textBtn){
  const textCard=document.createElement('section');
  textCard.className='sect workspace-card';
  textCard.innerHTML='<p class="eyebrow">TEXT ELEMENT</p><h2>Add a title or caption</h2><p class="help">Create a text layer on the preview, then position and animate it in Edit.</p>';
  textCard.append(textBtn);
  viewFor('text').prepend(textCard);
 }
 const timeline=main.querySelector('.timeline-panel');
 if(timeline)timeline.insertAdjacentElement('afterend',dock);
 const aside=main.querySelector('aside.panel');
 if(aside)aside.remove();

 function refreshLibrary(){
  const list=document.getElementById('layers');
  const target=document.getElementById('workspaceMediaItems');
  const count=document.getElementById('workspaceMediaCount');
  if(!list||!target)return;
  const names=[...list.querySelectorAll('.layer')].map(el=>el.textContent.trim()).filter(Boolean);
  target.innerHTML='';
  if(!names.length){target.innerHTML='<span class="help">No visual media yet. Import an image to get started.</span>'}
  else names.forEach(name=>{const item=document.createElement('div');item.className='workspace-media-item';item.innerHTML='<span class="workspace-media-icon">▧</span><span></span><small>Visual layer</small>';item.children[1].textContent=name;target.append(item)});
  if(count)count.textContent=names.length+' item'+(names.length===1?'':'s');
 }
 const layerList=document.getElementById('layers');
 if(layerList)new MutationObserver(refreshLibrary).observe(layerList,{childList:true,subtree:true,characterData:true});
 refreshLibrary();

 const projectCard=document.createElement('section');
 projectCard.className='sect workspace-card project-library-card';
 projectCard.innerHTML='<p class="eyebrow">PROJECT LIBRARY</p><h2>Manage productions</h2><p class="help">Create separate projects for podcasts, music, stories and other work. Each production keeps its own project record and media.</p><div class="project-library-form"><label>Production title<input id="libraryProjectTitle" maxlength="80" placeholder="e.g. Divine Camouflage"></label><label>Production type<select id="libraryProjectType"><option value="podcast">Podcast</option><option value="music">Music / lyrics video</option><option value="story">Story</option><option value="education">Education</option><option value="business">Business media</option><option value="general">General</option></select></label><button type="button" class="btn primary" id="createProductionProject">＋ Create new production</button></div><div class="project-library-divider"></div><label class="project-library-open-label" for="libraryProjectSelect">Saved productions</label><select id="libraryProjectSelect" class="project-library-select"><option value="">Loading productions…</option></select><div class="project-library-actions"><button type="button" class="btn" id="openProductionProject">Open selected</button><button type="button" class="btn" id="saveProductionDetails">Save details</button><button type="button" class="btn" id="refreshProductionProjects">Refresh list</button></div><p class="help" id="projectLibraryStatus" role="status">Projects are stored locally on this device.</p>';
 viewFor('project').prepend(projectCard);
 const projectTitleInput=projectCard.querySelector('#libraryProjectTitle');
 const projectTypeInput=projectCard.querySelector('#libraryProjectType');
 const projectSelect=projectCard.querySelector('#libraryProjectSelect');
 const projectStatus=projectCard.querySelector('#projectLibraryStatus');
 async function refreshProjects(){
  const api=window.NLAStudioProjectAPI;
  if(!api)return;
  try{
   const current=api.getCurrent();
   const projects=await api.listProjects();
   projects.sort((a,b)=>String(b.metadata?.updatedAt||'').localeCompare(String(a.metadata?.updatedAt||'')));
   projectSelect.innerHTML='';
   if(!projects.length){const option=document.createElement('option');option.value='';option.textContent='No saved productions yet';projectSelect.append(option)}
   projects.forEach(project=>{
    const option=document.createElement('option');
    option.value=project.id;
    option.textContent=(project.metadata?.title||'Untitled production')+' · '+(project.metadata?.productionType||'general');
    projectSelect.append(option);
   });
   if(current){
    projectSelect.value=api.getCurrentId();
    projectTitleInput.value=current.metadata?.title||'Untitled production';
    projectTypeInput.value=current.metadata?.productionType||'general';
   }
   projectStatus.textContent=projects.length+' saved production'+(projects.length===1?'':'s')+' on this device.';
  }catch(error){projectStatus.textContent='Could not read the local project library: '+error.message}
 }
 projectCard.querySelector('#createProductionProject').addEventListener('click',async event=>{
  event.preventDefault();
  const button=event.currentTarget;
  button.disabled=true;
  projectStatus.textContent='Creating production…';
  try{
   const project=await window.NLAStudioProjectAPI.createProject(projectTitleInput.value,projectTypeInput.value);
   await refreshProjects();
   projectSelect.value=project.id;
   projectStatus.textContent='Created “'+project.metadata.title+'”.';
  }catch(error){projectStatus.textContent='Could not create production: '+error.message}
  finally{button.disabled=false}
 });
 projectCard.querySelector('#openProductionProject').addEventListener('click',async()=>{
  try{
   const project=await window.NLAStudioProjectAPI.openProject(projectSelect.value);
   if(project){projectTitleInput.value=project.metadata.title||'';projectTypeInput.value=project.metadata.productionType||'general'}
   await refreshProjects();
   projectSelect.value=window.NLAStudioProjectAPI.getCurrentId();
   projectStatus.textContent='Opened “'+(project?.metadata?.title||'production')+'”.';
  }catch(error){projectStatus.textContent='Could not open production: '+error.message}
 });
 projectCard.querySelector('#saveProductionDetails').addEventListener('click',async()=>{
  try{
   await window.NLAStudioProjectAPI.updateCurrent(projectTitleInput.value,projectTypeInput.value);
   await refreshProjects();
   projectStatus.textContent='Production details saved.';
  }catch(error){projectStatus.textContent=error.message}
 });
 projectCard.querySelector('#refreshProductionProjects').addEventListener('click',refreshProjects);
 window.addEventListener('nla-project-library-change',refreshProjects);
 refreshProjects();
 function activate(key){
  const details=descriptions[key]||descriptions.edit;
  nav.querySelectorAll('[data-workspace-tab]').forEach(button=>{
   const active=button.dataset.workspaceTab===key;
   button.classList.toggle('active',active);
   button.setAttribute('aria-selected',String(active));
  });
  views.querySelectorAll('[data-workspace-view]').forEach(view=>{view.hidden=view.dataset.workspaceView!==key});
  dock.querySelector('#workspaceEyebrow').textContent=details[0];
  dock.querySelector('#workspaceTitle').textContent=details[1];
  dock.querySelector('#workspaceDescription').textContent=details[2];
  try{localStorage.setItem('nla-active-workspace',key)}catch{}
  refreshLibrary();
 }
 nav.addEventListener('click',event=>{
  const button=event.target.closest('[data-workspace-tab]');
  if(button){activate(button.dataset.workspaceTab);dock.scrollIntoView({behavior:'smooth',block:'start'});}
 });
 let initial='edit';
 try{const saved=localStorage.getItem('nla-active-workspace');if(tabs.some(tab=>tab[0]===saved))initial=saved}catch{}
 activate(initial);

 const style=document.createElement('style');
 style.textContent=`
 .project-library-card{grid-column:1/-1}
 .project-library-form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:9px;align-items:end}
 .project-library-form label,.project-library-open-label{display:grid;gap:5px;color:var(--m);font-size:9px}
 .project-library-form input,.project-library-form select,.project-library-select{width:100%;min-width:0;background:#0f1913;border:1px solid var(--l);border-radius:7px;color:#f1f2ed;padding:10px;font:12px system-ui}
 .project-library-form #createProductionProject{grid-column:1/-1}
 .project-library-divider{height:1px;background:var(--l);margin:16px 0}
 .project-library-select{margin-top:7px}
 .project-library-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}
 .project-library-actions .btn{flex:1 1 120px}
 @media(max-width:520px){.project-library-form{grid-template-columns:1fr}.project-library-form #createProductionProject{grid-column:auto}.project-library-actions .btn{flex:1 1 100%}}
 .workspace-nav{max-width:1200px;margin:0 auto;padding:14px 20px 0}
 .workspace-nav-label{display:flex;align-items:baseline;justify-content:space-between;margin:0 2px 9px;color:var(--g);font-size:9px;font-weight:800;letter-spacing:.18em}
 .workspace-nav-label small{font-size:9px;letter-spacing:0;color:var(--m);font-weight:500}
 .workspace-tab-list{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;padding:7px;background:rgba(23,35,31,.88);border:1px solid var(--l);border-radius:13px}
 .workspace-tab{min-width:0;display:grid;gap:4px;text-align:left;padding:11px 10px;border:1px solid transparent;border-radius:8px;background:transparent;color:#e9eee9;cursor:pointer}
 .workspace-tab span{font-size:12px;font-weight:750}.workspace-tab small{font-size:9px;color:var(--m);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .workspace-tab.active{background:linear-gradient(145deg,#314a3b,#203128);border-color:#a98d54;box-shadow:inset 0 0 0 1px rgba(217,191,127,.12)}
 .workspace-tab.active span{color:var(--g)}.workspace-tab:focus-visible{outline:2px solid var(--g);outline-offset:2px}
 .workspace-nav+main{padding-top:13px}
 .workspace-dock{grid-column:1/-1;min-width:0;background:linear-gradient(145deg,rgba(26,42,33,.98),rgba(17,27,22,.98));border:1px solid var(--l);border-radius:15px;overflow:hidden;margin-top:4px}
 .workspace-dock-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 18px;border-bottom:1px solid var(--l);background:linear-gradient(110deg,rgba(217,191,127,.07),transparent 65%)}
 .workspace-dock-head .eyebrow{margin-bottom:5px}.workspace-dock-head h2{font:500 23px Georgia;margin:0 0 4px}.workspace-dock-head p:last-child{font-size:10px;color:var(--m);margin:0;line-height:1.45}
 .workspace-live{display:flex;align-items:center;gap:7px;white-space:nowrap;font-size:8px;letter-spacing:.12em;color:var(--m);border:1px solid var(--l);border-radius:20px;padding:7px 9px}.workspace-live i{width:6px;height:6px;border-radius:50%;background:#9bc18d;box-shadow:0 0 8px #9bc18d}
 .workspace-views{padding:12px;display:grid;gap:10px}.workspace-view{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start}.workspace-view[hidden]{display:none!important}
 .workspace-view .sect,.workspace-card{min-width:0;background:rgba(29,44,36,.76);border:1px solid var(--l);border-radius:11px;padding:14px;margin:0}
 .workspace-view .sect:last-child{border:1px solid var(--l)}
 .workspace-view .sect h2,.workspace-card h2{font:17px Georgia;margin:0 0 10px}
 .workspace-view .assistant{grid-column:1/-1}
 .workspace-view .stack{max-width:420px}
 .workspace-view .tools{max-width:420px}
 .workspace-library{margin-top:16px;padding-top:12px;border-top:1px solid var(--l)}
 .workspace-library-head{display:flex;justify-content:space-between;align-items:center;font-size:10px;margin-bottom:8px}.workspace-library-head span{color:var(--m);font-size:9px}
 .workspace-media-items{display:grid;gap:6px}.workspace-media-item{display:grid;grid-template-columns:30px minmax(0,1fr) auto;align-items:center;gap:8px;background:#0f1913;border:1px solid #2c4034;border-radius:7px;padding:7px 9px;font-size:10px}.workspace-media-item small{font-size:8px;color:var(--m)}.workspace-media-icon{display:grid;place-items:center;width:27px;height:27px;border-radius:6px;background:#2a3d31;color:var(--g);font-size:15px}
 .workspace-view .tool{display:inline-flex;align-items:center;gap:9px;max-width:100%}.workspace-view .tool span{font-size:18px}.workspace-view .tool small{display:none}
 .workspace-view .lyric-row{margin-top:8px}
 .workspace-view .sect[hidden]{display:none!important}
 @media(max-width:700px){.workspace-nav{padding:10px 12px 0}.workspace-tab-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.workspace-tab{padding:10px 8px}.workspace-tab small{font-size:8px}.workspace-view{grid-template-columns:1fr}.workspace-view .assistant{grid-column:auto}.workspace-dock-head{padding:14px}.workspace-dock-head h2{font-size:21px}.workspace-live{font-size:7px;padding:6px}}
 @media(max-width:380px){.workspace-tab-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
 `;
 document.head.append(style);
})();