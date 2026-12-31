const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ acceptDownloads: true });
  await page.addInitScript(() => {
    window.turnstile = {
      render: () => 1,
      getResponse: () => 'test-turnstile-token',
      reset: () => {},
      remove: () => {}
    };
  });
  await page.route('https://challenges.cloudflare.com/**', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.route('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript',
      body: fs.readFileSync(require.resolve('jszip/dist/jszip.min.js'), 'utf8') }));
  let refinementContextSeen = false;
  await page.route('https://gateway.test/**', async route => {
    const request = route.request().postDataJSON();
    if (Array.isArray(request.existingFiles) && request.existingFiles.length >= 3) refinementContextSeen = true;
    await route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ ok: true, result: {
      summary: 'A working test counter.',
      files: [
        { path: 'index.html', content: '<!doctype html><html><head><title>Test Counter</title><link rel="stylesheet" href="style.css"></head><body><h1>Test Counter</h1><button id="inc">Add one</button><output id="count">0</output><script src="app.js"></script></body></html>' },
        { path: 'style.css', content: 'body{font-family:sans-serif}button{padding:12px}' },
        { path: 'app.js', content: "let n=0;document.querySelector('#inc').addEventListener('click',()=>document.querySelector('#count').textContent=String(++n));" },
        { path: 'README.md', content: '# Test Counter' }
      ]
    }})
  });
  });
  const file = path.resolve('apps-creator/index.html');
  await page.goto('file://' + file);
  await page.locator('#gateway').fill('https://gateway.test/build');
  await page.locator('#sitekey').fill('test-public-site-key');
  await page.locator('#brief').fill('Create a counter with an Add one button.');
  await page.locator('#build').click();
  await page.getByText('AI generated 4 project files. Review the preview before exporting.').waitFor();
  await page.locator('#refinement').fill('Add a subtitle to the counter.');
  await page.locator('#refine').click();
  await page.getByText('AI project refined. Review the preview before exporting.').waitFor();
  if (!refinementContextSeen) throw new Error('Refinement request did not include the current project files.');
  await page.locator('#saveProject').click();
  await page.locator('#loadProject').click();
  await page.getByText('Saved project restored.').waitFor();
  const frame = page.frameLocator('#preview');
  await frame.getByRole('heading', { name: 'Test Counter' }).waitFor();
  await frame.getByRole('button', { name: 'Add one' }).click();
  if (await frame.locator('#count').textContent() !== '1') throw new Error('Generated app interaction failed.');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download').click();
  const download = await downloadPromise;
  const zipPath = path.join('/tmp', download.suggestedFilename());
  await download.saveAs(zipPath);
  const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
  for (const name of ['index.html','style.css','app.js','README.md']) {
    if (!zip.file(name)) throw new Error('ZIP is missing ' + name);
  }
  await page.locator('#importProject').click();
  await page.locator('#projectFile').setInputFiles(zipPath);
  await page.getByText('Project imported, validated and saved.').waitFor();
  await page.frameLocator('#preview').getByRole('heading', { name: 'Test Counter' }).waitFor();
  console.log('PASS: mocked AI build and contextual refinement, local save/restore, app interaction, ZIP export/import all worked.');
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
