/* Functional course checks. Starts an isolated local static server; no Azure access. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'content/catalog.json')));
const topics = catalog.domains.flatMap(d => d.objectives.flatMap(o => o.topics));
const ready = topics.filter(t => t.lessonPath);
const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png'};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let filename = path.resolve(root, '.' + pathname);
  if (!filename.startsWith(root + path.sep)) {res.writeHead(403).end();return;}
  if (fs.existsSync(filename) && fs.statSync(filename).isDirectory()) filename = path.join(filename, 'index.html');
  if (!fs.existsSync(filename)) {res.writeHead(404).end();return;}
  res.writeHead(200, {'Content-Type':mime[path.extname(filename)] || 'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(filename).pipe(res);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/prototype/`;
  const executablePath = process.env.BROWSER_EXECUTABLE_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser = await chromium.launch({executablePath, headless:true,args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {if(r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)});
    fs.mkdirSync(path.join(root, 'test-results/figures'), {recursive:true});
    await page.goto(base);
    await page.getByRole('heading', {name:'Build understanding. Put it into practice.'}).waitFor();
    assert.equal(await page.locator('.domain-grid > a').count(), catalog.domains.length);
    assert.match(await page.locator('.stats').innerText(), new RegExp(`${ready.length} / ${topics.length}`));
    let routes = 0, questions = 0, figures = 0;
    for (const domain of catalog.domains) {
      await page.goto(`${base}#/domain/${domain.id}`);
      await page.getByRole('heading',{name:domain.title,exact:true,level:1}).waitFor(); routes++;
      for (const objective of domain.objectives) {
        await page.goto(`${base}#/objective/${objective.id}`);
        await page.getByRole('heading',{name:objective.title,exact:true,level:1}).waitFor(); routes++;
        for (const topic of objective.topics) {
          await page.goto(`${base}#/topic/${topic.id}`);
          await page.getByRole('heading',{name:topic.title,exact:true,level:1}).waitFor(); routes++;
          if (topic.lessonPath) await page.locator('#quiz-form').waitFor();
          else await page.getByRole('heading',{name:'This lesson is planned.'}).waitFor();
        }
      }
    }
    async function checkQuiz(data) {
      const qs = data.questions;
      await page.locator('#quiz-form').waitFor();
      assert.equal(await page.locator('#quiz-form fieldset').count(),qs.length);
      await page.getByRole('button',{name:'Check my answers'}).click();
      assert.equal(await page.locator('.quiz-score').count(),0, 'Unanswered quiz was scored');
      for (const [i,q] of qs.entries()) await page.locator(`input[name=q${i}][value="${q.correctIndex}"]`).check();
      await page.getByRole('button',{name:'Check my answers'}).click();
      await page.getByText(`Practice score: ${qs.length}/${qs.length} · 100%`,{exact:true}).waitFor();
      assert.equal(await page.locator('.feedback').count(),qs.length);
      for (const [i,q] of qs.entries()) assert.ok((await page.locator('.feedback').nth(i).innerText()).includes(q.explanation));
      await page.getByRole('button',{name:'Try again'}).click();
      assert.equal(await page.locator('#quiz-form input:checked').count(),0);
      for (const [i,q] of qs.entries()) await page.locator(`input[name=q${i}][value="${(q.correctIndex + 1) % q.options.length}"]`).check();
      await page.getByRole('button',{name:'Check my answers'}).click();
      await page.getByText(`Practice score: 0/${qs.length} · 0%`,{exact:true}).waitFor();
      questions += qs.length;
    }
    for (const topic of ready) {
      const lesson = JSON.parse(fs.readFileSync(path.join(root,topic.lessonPath)));
      await page.goto(`${base}#/topic/${topic.id}`);
      await page.locator('.lesson').waitFor();
      assert.equal(await page.locator('.lesson-section').count(),lesson.sections.length);
      await page.locator('.lesson figure').first().scrollIntoViewIfNeeded();
      for (const [i, figure] of (await page.locator('.lesson figure').all()).entries()) {
        await figure.scrollIntoViewIfNeeded();
        await figure.locator('img').evaluate(img => img.decode());
        assert.ok(await figure.locator('img').getAttribute('alt'));
        assert.ok(await figure.locator('figcaption').innerText());
        assert.equal(await figure.locator('a.figure-open').count(),1);
        await figure.screenshot({path:path.join(root,`test-results/figures/${topic.id}-${i+1}.png`)});
        figures++;
      }
      await checkQuiz(lesson.quiz);
      await page.setViewportSize({width:390,height:844});
      await page.evaluate(() => window.scrollTo(0,0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Mobile overflow ${topic.id}`);
      await page.screenshot({path:path.join(root,`test-results/lesson-${topic.id}-mobile.png`)});
      await page.setViewportSize({width:1440,height:1000});
    }
    const modules = catalog.domains.flatMap(d => d.objectives).filter(o => o.quizPath);
    const moduleQuizzes = modules.map(o => ({...o, data:JSON.parse(fs.readFileSync(path.join(root,o.quizPath)))}));
    for (const [i, module] of moduleQuizzes.entries()) {
      if (i === 0) await page.goto(`${base}#/quiz/${module.id}`);
      else await page.evaluate(id => {location.hash = `#/quiz/${id}`;}, module.id);
      await checkQuiz(module.data); routes++;
    }
    // Each review keeps its own attempt while navigating within the same page.
    if (moduleQuizzes.length > 1) {
      const first = moduleQuizzes[0], last = moduleQuizzes.at(-1);
      await page.evaluate(id => {location.hash = `#/quiz/${id}`;}, first.id);
      await page.getByText(`Practice score: 0/${first.data.questions.length} · 0%`,{exact:true}).waitFor();
      await page.getByRole('button',{name:'Try again'}).click();
      assert.equal(await page.locator('.quiz-score').count(),0);
      await page.evaluate(id => {location.hash = `#/quiz/${id}`;}, last.id);
      await page.getByText(`Practice score: 0/${last.data.questions.length} · 0%`,{exact:true}).waitFor();
    }
    await page.reload();
    await page.locator('#quiz-form').waitFor();
    assert.equal(await page.locator('.quiz-score').count(),0,'Reload must clear temporary attempts');
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Menu',exact:true}).click();
    await page.getByRole('link',{name:/Course index/}).click();
    await page.locator('#topic-search').fill('1.2.3');
    await page.getByText(`1 of ${topics.length} topics shown`,{exact:true}).waitFor();
    await page.locator('#topic-search').fill('no-match-xyz');
    await page.getByRole('heading',{name:'No matching topics'}).waitFor();
    await page.goto(`${base}#/topic/missing`);
    await page.getByRole('heading',{name:'Page not found'}).waitFor();
    assert.deepEqual(errors, [], 'Browser/network errors during normal navigation');

    // A delayed response must not replace the next selected lesson.
    const race = await browser.newPage();
    let release, arrived;
    const waitForRelease = new Promise(r=>release=r), waitForArrival = new Promise(r=>arrived=r);
    await race.route('**/content/lessons/1.1.1.json', async route => {arrived();await waitForRelease;await route.continue();});
    await race.goto(`${base}#/topic/1.1.1`);
    await waitForArrival;
    await race.evaluate(()=>location.hash='#/topic/1.1.2');
    await race.locator('#quiz-form').waitFor();
    release();
    await race.waitForResponse('**/content/lessons/1.1.1.json');
    assert.equal(await race.locator('h1').innerText(), ready.find(t=>t.id==='1.1.2').title);
    assert.ok((await race.locator('.lesson').innerText()).includes('Supervised'));

    // A missing lesson must retain navigation and allow a successful retry.
    const failure = await browser.newPage();
    await failure.route('**/content/lessons/1.1.1.json', route => route.fulfill({status:404,body:'Missing'}));
    await failure.goto(`${base}#/topic/1.1.1`);
    await failure.getByRole('heading',{name:'This lesson could not load.'}).waitFor();
    await failure.unroute('**/content/lessons/1.1.1.json');
    await failure.getByRole('button',{name:'Try loading again'}).click();
    await failure.locator('#quiz-form').waitFor();
    await failure.setViewportSize({width:1440,height:1000});
    await failure.screenshot({path:path.join(root,'docs/module-1.1-desktop.png')});
    const result={passed:true,routes,lessons:ready.length,figures,questions,moduleReviews:moduleQuizzes.length,quizIsolation:moduleQuizzes.length>1,mobile:true,search:true,asyncRace:true,missingLessonRetry:true,browserErrors:errors};
    fs.writeFileSync(path.join(root,'test-results/course-checks.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
