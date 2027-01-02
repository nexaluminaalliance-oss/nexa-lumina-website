(()=> {
 const main=document.querySelector('main');
 if(!main)return;
 const tabs=[['edit','Edit','Panels and layers'],['media','Media','Import and organise'],['text','Text','Transcription and titles'],['audio','Audio','Sound and controls'],['presenter','Presenter','Creative assistance'],['project','Project','Save and open']];
 const nav=document.createElement('nav');
 nav.className='workspace-nav';
 nav.setAttribute('aria-label','Production workspaces');
 nav.innerHTML='<div class="workspace-nav-label"><span>PRODUCTION DESK</span><small>Choose a workspace</small></div><div class="workspace-tab-list" role="tablist" aria-label="Production tools">'+tabs.map(([id,label,desc],i)=>'<button type="button" class="workspace-tab'+(i===0?' active':'')+'" role="tab" aria-selected="'+(i===0)+'" aria-controls="workspace-'+id+'" data-workspace-tab="'+id+'"><span>'+label+'</span><small>'+desc+'</small></button>').join('')+'</div>';
 main.parentNode.insertBefore(nav,main);
 const sections=[...main.querySelectorAll('.sect')];
 const keyFor=section=>{
  const eyebrow=(section.querySelector('.eyebrow')?.textContent||'').trim().toLowerCase();
  if(eyebrow==='build'||eyebrow==='layers'||eyebrow==='inspector')return 'edit';
  if(eyebrow==='audio')return 'audio';
  if(eyebrow.includes('transcriber')||eyebrow==='lyrics')return 'text';
  if(eyebrow.includes('hekima'))return 'presenter';
  if(eyebrow==='project')return 'project';
  return 'media';
 };
 sections.forEach((section,i)=>{const key=keyFor(section);section.dataset.workspace=key;section.id='workspace-'+key+'-'+i;});
 function activate(key){
  nav.querySelectorAll('[data-workspace-tab]').forEach(button=>{
   const active=button.dataset.workspaceTab===key;
   button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));
  });
  sections.forEach(section=>{section.hidden=section.dataset.workspace!==key;});
  try{localStorage.setItem('nla-active-workspace',key)}catch{}
 }
 nav.addEventListener('click',event=>{
  const button=event.target.closest('[data-workspace-tab]');
  if(button)activate(button.dataset.workspaceTab);
 });
 let initial='edit';
 try{const saved=localStorage.getItem('nla-active-workspace');if(tabs.some(tab=>tab[0]===saved))initial=saved}catch{}
 activate(initial);
 const style=document.createElement('style');
 style.textContent=`
 .workspace-nav{max-width:1200px;margin:0 auto;padding:14px 20px 0}
 .workspace-nav-label{display:flex;align-items:baseline;justify-content:space-between;margin:0 2px 9px;color:var(--g);font-size:9px;font-weight:800;letter-spacing:.18em}
 .workspace-nav-label small{font-size:9px;letter-spacing:0;color:var(--m);font-weight:500}
 .workspace-tab-list{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;padding:7px;background:rgba(23,35,31,.88);border:1px solid var(--l);border-radius:13px}
 .workspace-tab{min-width:0;display:grid;gap:4px;text-align:left;padding:11px 10px;border:1px solid transparent;border-radius:8px;background:transparent;color:#e9eee9;cursor:pointer}
 .workspace-tab span{font-size:12px;font-weight:750}.workspace-tab small{font-size:9px;color:var(--m);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .workspace-tab.active{background:linear-gradient(145deg,#314a3b,#203128);border-color:#a98d54;box-shadow:inset 0 0 0 1px rgba(217,191,127,.12)}
 .workspace-tab.active span{color:var(--g)}.workspace-tab:focus-visible{outline:2px solid var(--g);outline-offset:2px}
 .workspace-nav+main{padding-top:13px}
 .sect[hidden]{display:none!important}
 @media(max-width:700px){.workspace-nav{padding:10px 12px 0}.workspace-tab-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.workspace-tab{padding:10px 8px}.workspace-tab small{font-size:8px}}
 @media(max-width:380px){.workspace-tab-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
 `;
 document.head.append(style);
})();