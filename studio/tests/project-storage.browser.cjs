'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
function wavFile() {
  const rate = 8000, samples = rate, data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 5000), i * 2);
  const head = Buffer.alloc(44);
  head.write('RIFF',0); head.writeUInt32LE(36 + data.length,4); head.write('WAVE',8);
  head.write('fmt ',12); head.writeUInt32LE(16,16); head.writeUInt16LE(1,20);
  head.writeUInt16LE(1,22); head.writeUInt32LE(rate,24); head.writeUInt32LE(rate*2,28);
  head.writeUInt16LE(2,32); head.writeUInt16LE(16,34); head.write('data',36); head.writeUInt32LE(data.length,40);
  return Buffer.concat([head,data]);
}
test('Android-sized Chromium saves and restores project metadata and media Blobs separately', async t => {
  const server = http.createServer((req,res) => {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) && file !== path.join(root,'index.html')) { res.writeHead(403).end(); return; }
    fs.readFile(file,(err,bytes) => {
      if(err){res.writeHead(404).end();return;}
      res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'}).end(bytes);
    });
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => server.close());
  const browser = await chromium.launch({headless:true});
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
  const page = await context.newPage();
  await page.route('https://challenges.cloudflare.com/**', route => route.fulfill({status:200,contentType:'application/javascript',body:'/* Turnstile stub for local persistence test */'}));
  const errors=[];
  const diagnostics=[];
  page.on('pageerror',e=>errors.push({message:e.message,stack:e.stack}));
  page.on('console',message=>{if(message.type()==='warning'||message.type()==='error')diagnostics.push(message.text())});
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  await page.waitForFunction(() => window.NLAProjectStore && window.NLAProjectModel);
  try {
    await page.waitForFunction(() => {
      const status = document.querySelector('#status')?.textContent || '';
      return status === 'Production desk ready' || status === 'Production restored from local library' || status === 'Previous project recovered · upgrading storage' || status === 'Recovery needs attention';
    }, null, { timeout: 10000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      status: document.querySelector('#status')?.textContent || '',
      storeReady: !!window.NLAProjectStore,
      modelReady: !!window.NLAProjectModel,
      databaseNames: indexedDB.databases ? null : 'unavailable'
    }));
    throw new Error('Studio recovery did not reach a terminal state: ' + JSON.stringify(state) + ' pageErrors=' + JSON.stringify(errors) + ' console=' + JSON.stringify(diagnostics) + ' cause=' + error.message);
  }
  const recoveryStatus = await page.locator('#status').textContent();
  assert.notEqual(recoveryStatus, 'Recovery needs attention', 'Studio recovery failed before persistence test: ' + JSON.stringify({ recoveryStatus, errors, diagnostics }));
  await page.evaluate(() => {
    window.__storageEvents=[];
    for(const method of ['saveAsset','saveProject','getProject']){
      const original=window.NLAProjectStore[method].bind(window.NLAProjectStore);
      window.NLAProjectStore[method]=async(...args)=>{
        const id=method==='saveProject'?args[0]?.id:args[0];
        window.__storageEvents.push({phase:'start',method,id,assets:method==='saveProject'?args[0]?.assets?.map(a=>a.id):undefined});
        try{const result=await original(...args);window.__storageEvents.push({phase:'done',method,id,assets:method==='saveProject'?result?.assets?.map(a=>a.id):undefined});return result}
        catch(error){window.__storageEvents.push({phase:'error',method,id,message:error.message});throw error}
      };
    }
  });
  await page.locator('#imageFile').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/F7sAAAAASUVORK5CYII=','base64')});
  await page.waitForFunction(() => document.querySelectorAll('#layers .layer').length===1);
  await page.locator('#audioFile').setInputFiles({name:'test.wav',mimeType:'audio/wav',buffer:wavFile()});
  await page.waitForFunction(() => document.querySelector('#audioInfo').textContent.includes('test.wav'));
  await page.waitForFunction(async () => {
    const p=await window.NLAProjectStore.getProject('studio-current-project');
    return !!p && p.assets.length===2;
  },null,{timeout:10000});
  const stored=await page.evaluate(async()=>{
    let p;
    for(let attempt=0;attempt<10;attempt++){
      p=await NLAProjectStore.getProject('studio-current-project');
      if(p?.assets?.length===2)break;
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    if(!p?.assets){const all=await NLAProjectStore.listProjects();throw new Error('Project metadata was not available after the save signal. events='+JSON.stringify(window.__storageEvents)+' records='+JSON.stringify(all.map(x=>({id:x.id,assets:x.assets?.map(a=>a.id)}))));}
    const records=await Promise.all(p.assets.map(a=>NLAProjectStore.getAsset(a.storageKey)));
    return {project:p,records:records.map(r=>({id:r?.id,blob:r?.blob instanceof Blob,size:r?.blob?.size}))};
  });
  assert.equal(stored.project.format,'nla-production-project');
  assert.equal(stored.project.assets.length,2);
  assert.ok(stored.records.every(r=>r.blob&&r.size>0),'each media asset must be stored as a Blob');
  assert.equal(JSON.stringify(stored.project).includes('data:audio/'),false,'project metadata must not embed the audio data URL');
  await page.reload();
  await page.waitForTimeout(1500);
  const restoreState=await page.evaluate(()=>({status:document.querySelector('#status').textContent,audioInfo:document.querySelector('#audioInfo').textContent,toast:document.querySelector('#toast')?.textContent||'',layers:document.querySelectorAll('#layers .layer').length}));
  assert.match(restoreState.audioInfo,/restored automatically/, 'Restore did not complete: '+JSON.stringify(restoreState)+' diagnostics='+JSON.stringify(diagnostics));
  await page.waitForFunction(() => document.querySelectorAll('#layers .layer').length===1);
  const restored=await page.evaluate(()=>({audio:document.querySelector('#audio').src.startsWith('data:audio/'),image:document.querySelector('#layers .layer')?.textContent||''}));
  assert.equal(restored.audio,true);
  assert.match(restored.image,/test\.png/);
  await page.locator('[data-workspace-tab="project"]').click();
  await page.waitForSelector('#createProductionProject');
  await page.locator('#libraryProjectTitle').fill('Second production');
  await page.locator('#libraryProjectType').selectOption('music');
  await page.locator('#createProductionProject').click();
  await page.waitForFunction(async () => {
    const id = window.NLAStudioProjectAPI.getCurrentId();
    return id !== 'studio-current-project' && !!await NLAProjectStore.getProject(id);
  }, null, { timeout: 10000 });
  const libraryState = await page.evaluate(async () => {
    const projects = await NLAProjectStore.listProjects();
    return {
      ids: projects.map(project => project.id),
      second: projects.find(project => project.metadata.title === 'Second production'),
      first: await NLAProjectStore.getProject('studio-current-project'),
      currentId: window.NLAStudioProjectAPI.getCurrentId(),
      status: document.querySelector('#projectLibraryStatus')?.textContent || '',
      storageEvents: window.__storageEvents || []
    };
  });
  assert.equal(new Set(libraryState.ids).size, 2, 'each production must have a separate stable ID: '+JSON.stringify(libraryState));
  assert.equal(libraryState.second.metadata.productionType, 'music');
  assert.equal(libraryState.first.metadata.productionType, 'general');
  assert.ok(libraryState.first.assets.length > 0, 'creating another project must not overwrite the first project media');
  await page.locator('#libraryProjectSelect').selectOption('studio-current-project');
  await page.locator('#openProductionProject').click();
  await page.waitForFunction(() => document.querySelector('#audioInfo').textContent.includes('restored automatically'));
  assert.deepEqual(errors,[]);
  await context.close();
});
