/* Browser checks against an isolated, stateful test API. No Azure operations. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'content/catalog.json')));
const topics = catalog.domains.flatMap(d => d.objectives.flatMap(o => o.topics));
const available = topics.filter(t => t.lessonPath);
const quizzes = new Map();
const contentDocuments = new Map();
for (const topic of available) {
  const lesson = JSON.parse(fs.readFileSync(path.join(root, topic.lessonPath)));
  contentDocuments.set(path.join(root, topic.lessonPath), lesson);
  quizzes.set(`lesson:${topic.id}`, {version:lesson.quiz.version ?? lesson.version, questions:lesson.quiz.questions});
}
for (const domain of catalog.domains) for (const objective of domain.objectives) {
  if (objective.quizPath) {
    const quiz = JSON.parse(fs.readFileSync(path.join(root, objective.quizPath)));
    contentDocuments.set(path.join(root, objective.quizPath), quiz);
    quizzes.set(`module:${objective.id}`, quiz);
  }
}
// Serve a quiz-only release to one learner without changing repository content or other checks.
const quizRelease = {user:'quiz-release',topicId:'1.1.1',lessonVersion:1,quizVersion:1};
const requestUser = req => /(?:^|;\s*)course-test-user=([^;]+)/.exec(req.headers.cookie || '')?.[1] || 'learner-a';

const users = new Map();
const requests = [];
const submittedIds = [];
const failedLoads = new Set(['offline']);
const failAfterCommit = new Set(['learner-a']);
const browserErrors = [];
let lastTimestamp = Date.now();
const stamp = () => new Date(++lastTimestamp).toISOString();
const copy = value => JSON.parse(JSON.stringify(value));
function learner(name) {
  if (!users.has(name)) users.set(name, {
    user:{id:`test-user-${name}`,displayName:['learner-a','same-name'].includes(name) ? 'Learner A' : name === 'learner-b' ? 'Learner B' : name},
    courseVersion:catalog.courseVersion, revision:0, updatedAt:stamp(),
    lessons:{}, resume:null, quizzes:{}, recentAttempts:[], persisted:true,
    attemptRecords:new Map(),
  });
  return users.get(name);
}
function snapshot(state) {
  const result = {...state};
  delete result.attemptRecords;
  return copy(result);
}
function changed(state) {state.revision++; state.updatedAt = stamp();}
function send(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
function failure(res, status, code, message) {send(res, status, {error:{code,message}});}
function questionData(id, user) {
  assert.ok(quizzes.has(id), `Test API received unknown quiz ${id}`);
  const quiz = quizzes.get(id);
  return user === quizRelease.user && id === `lesson:${quizRelease.topicId}`
    ? {...quiz,version:quizRelease.quizVersion} : quiz;
}
function summary(attempt) {
  return {attemptId:attempt.attemptId,quizId:attempt.quizId,version:attempt.version,
    score:attempt.score,total:attempt.total,percent:attempt.percent,submittedAt:attempt.submittedAt};
}

async function api(req, res, url) {
  const user = requestUser(req);
  requests.push({user,method:req.method,path:url.pathname,query:url.search});
  if (user === 'signed-out') return failure(res,401,'unauthorized','Sign in to use your saved progress.');
  const state = learner(user);
  if (req.method === 'GET' && url.pathname === '/api/progress') {
    if (failedLoads.delete(user)) return failure(res,503,'unavailable','The progress service is temporarily unavailable.');
    return send(res,200,snapshot(state));
  }
  if (req.method === 'GET' && url.pathname === '/api/progress/attempts') {
    const quizId = url.searchParams.get('quizId');
    const limit = Number(url.searchParams.get('limit') || 20);
    assert.ok(limit > 0 && limit <= 50, 'UI must request bounded attempt history');
    const attempts = [...state.attemptRecords.values()].filter(a => a.quizId === quizId)
      .sort((a,b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0,limit).map(summary);
    return send(res,200,{attempts,nextCursor:null});
  }
  if (!['POST','PUT'].includes(req.method)) return failure(res,404,'not_found','Unknown test API route.');
  assert.equal(req.headers['x-course-request'],'1','Mutation must carry the application request header');
  assert.ok((req.headers['content-type'] || '').startsWith('application/json'));
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  assert.ok(!['userId','tenantId','score','submittedAt'].some(k => k in body),'UI supplied a server-owned field');
  if (req.method === 'PUT' && url.pathname.startsWith('/api/progress/lessons/')) {
    const topicId = decodeURIComponent(url.pathname.split('/').at(-1));
    const topic = available.find(t => t.id === topicId);
    assert.ok(topic && body.version === topic.contentVersion);
    assert.equal(typeof body.completed,'boolean');
    const previous = state.lessons[topicId];
    state.lessons[topicId] = {version:body.version,completed:body.completed,
      completedAt:body.completed ? previous?.completedAt || stamp() : null};
    changed(state);
    const saved=snapshot(state);
    if (topicId === '1.1.2') await new Promise(resolve=>setTimeout(resolve,150));
    return send(res,200,saved);
  }
  if (req.method === 'PUT' && url.pathname === '/api/progress/resume') {
    assert.ok(available.some(t => t.id === body.topicId && t.contentVersion === body.version));
    state.resume = {topicId:body.topicId,version:body.version,visitedAt:stamp()};
    changed(state);
    // Let navigation outrun one old lesson's response without replacing the new view.
    if (body.topicId === '1.1.1') await new Promise(resolve => setTimeout(resolve,80));
    return send(res,200,snapshot(state));
  }
  if (req.method === 'POST' && url.pathname === '/api/progress/attempts') {
    assert.match(body.attemptId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    submittedIds.push({user,attemptId:body.attemptId,quizId:body.quizId,version:body.version,answers:body.answers});
    const existing = state.attemptRecords.get(body.attemptId);
    if (existing) {
      assert.deepEqual(existing.answers,body.answers,'A retry changed answers under an existing attempt ID');
      assert.equal(existing.quizId,body.quizId);
      assert.equal(existing.version,body.version);
      return send(res,200,existing);
    }
    const quiz = questionData(body.quizId, user);
    assert.equal(body.version,quiz.version);
    assert.equal(body.answers.length,quiz.questions.length);
    const score = quiz.questions.filter((q,i) => q.correctIndex === body.answers[i]).length;
    const attempt = {attemptId:body.attemptId,quizId:body.quizId,version:body.version,
      score,total:quiz.questions.length,percent:Math.round(score / quiz.questions.length * 100),
      submittedAt:stamp(),answers:body.answers,persisted:true,courseVersion:state.courseVersion,
      feedback:quiz.questions.map((q,i) => ({questionId:q.id,correct:q.correctIndex === body.answers[i],
        correctIndex:q.correctIndex,explanation:q.explanation,optionExplanations:q.optionExplanations}))};
    state.attemptRecords.set(body.attemptId,attempt);
    const saved = state.quizzes[body.quizId];
    const prior = saved?.version === body.version ? saved : null;
    const brief = summary(attempt);
    state.quizzes[body.quizId] = {version:body.version,attemptCount:(prior?.attemptCount || 0)+1,
      latest:brief,best:!prior || brief.score >= prior.best.score ? brief : prior.best};
    state.recentAttempts.unshift(brief);
    state.recentAttempts = state.recentAttempts.slice(0,20);
    changed(state);
    // A real save can succeed before the response is lost. Retry must not duplicate it.
    if (failAfterCommit.delete(user)) return failure(res,503,'unavailable','The response was lost after the save.');
    return send(res,200,attempt);
  }
  return failure(res,404,'not_found','Unknown test API route.');
}

const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req,res,url);
    let filename = path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if (!filename.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
    if (fs.existsSync(filename) && fs.statSync(filename).isDirectory()) filename=path.join(filename,'index.html');
    if (!fs.existsSync(filename)) {res.writeHead(404).end();return;}
    let body=fs.readFileSync(filename);
    if (filename === path.join(root,'prototype/index.html')) {
      let html=body.toString();
      assert.ok(html.includes('name="course-runtime" content="preview"'),'Production test requires the explicit preview runtime marker');
      body=html.replace('name="course-runtime" content="preview"','name="course-runtime" content="azure"');
    } else if (/content[\/](lessons|quizzes)[\/].+\.json$/.test(filename)) {
      const data=copy(contentDocuments.get(filename)), questions=data.quiz?.questions || data.questions;
      if (requestUser(req) === quizRelease.user && data.id === quizRelease.topicId && data.quiz) {
        data.version=quizRelease.lessonVersion;
        // The initial release is legacy content without an explicit assessment version.
        if (quizRelease.quizVersion === 1) delete data.quiz.version;
        else data.quiz.version=quizRelease.quizVersion;
      }
      for (const q of questions) {delete q.correctIndex;delete q.explanation;delete q.optionExplanations;}
      body=JSON.stringify(data);
    }
    res.writeHead(200,{'Content-Type':mime[path.extname(filename)] || 'application/octet-stream','Cache-Control':'no-store'});
    res.end(body);
  } catch(error) {
    browserErrors.push(`Test fixture: ${error.message}`);
    if (!res.headersSent) failure(res,500,'fixture_error','Test fixture rejected the request.');
    else res.end();
  }
});

async function until(predicate, message) {
  const expires=Date.now()+15000;
  while (Date.now()<expires) {
    if (await predicate()) return;
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  throw new Error(message);
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,base=origin+'/prototype/';
  const executablePath=process.env.BROWSER_EXECUTABLE_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
  const contexts=[];
  async function pageFor(user) {
    const context=await browser.newContext({viewport:{width:1440,height:1000}});contexts.push(context);
    await context.addCookies([{name:'course-test-user',value:user,url:origin}]);
    const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',error=>browserErrors.push(error.message));
    return page;
  }
  async function openLesson(page,id) {
    await page.goto(`${base}#/topic/${id}`);
    await page.locator('#quiz-form').waitFor();
  }
  async function complete(page) {
    const button=page.getByRole('button',{name:'Mark as completed',exact:true});
    await button.waitFor();await until(()=>button.isEnabled(),'Completion stayed disabled');await button.click();
    await page.getByText('Completed and saved',{exact:false}).first().waitFor();
  }
  async function answerQuiz(page,id,correct) {
    const quiz=questionData(id);
    for (const [i,q] of quiz.questions.entries()) {
      const answer=correct?q.correctIndex:(q.correctIndex+1)%q.options.length;
      await page.locator(`#quiz-form input[name=q${i}][value="${answer}"]`).check();
    }
    await page.getByRole('button',{name:'Check my answers',exact:true}).click();
  }
  try {
    const page=await pageFor('learner-a');
    await openLesson(page,'1.1.1');
    await until(()=>learner('learner-a').resume?.topicId==='1.1.1','Opening a lesson did not save its resume position');
    assert.deepEqual(learner('learner-a').lessons,{},'Opening a lesson incorrectly marked it completed');
    await complete(page);
    assert.equal(learner('learner-a').lessons['1.1.1'].completed,true);
    await page.reload();
    await page.getByRole('button',{name:'Mark as not completed',exact:true}).waitFor();
    await page.getByText('Completed and saved',{exact:false}).first().waitFor();

    // The production JSON deliberately has no answer keys; only the API can score it.
    await answerQuiz(page,'lesson:1.1.1',true);
    await page.getByRole('button',{name:'Retry saving this attempt',exact:true}).waitFor();
    assert.equal(await page.locator('.quiz-score').count(),0,'An unacknowledged result was presented as saved');
    assert.equal(learner('learner-a').quizzes['lesson:1.1.1'].attemptCount,1);
    await page.getByRole('button',{name:'Retry saving this attempt',exact:true}).click();
    await page.getByText('Practice score: 4/4 · 100%',{exact:true}).waitFor();
    await page.getByText('Saved to your account',{exact:false}).first().waitFor();
    const firstIds=submittedIds.filter(r=>r.user==='learner-a');
    assert.equal(firstIds.length,2);
    assert.equal(firstIds[0].attemptId,firstIds[1].attemptId,'A retry generated a new attempt ID');
    assert.equal(learner('learner-a').quizzes['lesson:1.1.1'].attemptCount,1);
    assert.equal(await page.locator('.feedback').count(),4,'Server feedback was not shown');
    assert.ok((await page.locator('.feedback').first().innerText()).includes(questionData('lesson:1.1.1').questions[0].explanation));

    await page.getByRole('button',{name:'Try again',exact:true}).click();
    await answerQuiz(page,'lesson:1.1.1',false);
    await page.getByText('Practice score: 0/4 · 0%',{exact:true}).waitFor();
    await until(()=>learner('learner-a').quizzes['lesson:1.1.1'].attemptCount===2,'Second attempt was not saved');
    assert.equal(learner('learner-a').quizzes['lesson:1.1.1'].best.score,4);
    assert.equal(learner('learner-a').quizzes['lesson:1.1.1'].latest.score,0);
    await page.getByRole('button',{name:'View saved attempts',exact:true}).click();
    await until(()=>requests.some(r=>r.user==='learner-a'&&r.path==='/api/progress/attempts'),'History was not requested');
    const history=page.locator('[data-quiz-history="lesson:1.1.1"]');
    await until(async()=>/4\s*\/\s*4/.test(await history.innerText()) && /0\s*\/\s*4/.test(await history.innerText()),'Saved attempts were not rendered');

    const anotherDevice=await pageFor('learner-a');
    await openLesson(anotherDevice,'1.1.1');
    await anotherDevice.getByRole('button',{name:'Mark as not completed',exact:true}).waitFor();
    await anotherDevice.getByText('Latest score',{exact:false}).first().waitFor();
    await anotherDevice.getByText('Best score',{exact:false}).first().waitFor();
    const restoredSummary=await anotherDevice.locator('[data-quiz-summary="lesson:1.1.1"]').innerText();
    assert.match(restoredSummary,/Latest score[\s\S]*0\s*\/\s*4/,'Latest score did not reload on another device');
    assert.match(restoredSummary,/Best score[\s\S]*4\s*\/\s*4/,'Best score did not reload on another device');
    await anotherDevice.evaluate(()=>location.hash='#/overview');
    await anotherDevice.getByRole('heading',{name:'Your learning progress',exact:true}).waitFor();
    await anotherDevice.getByRole('link',{name:/Continue learning/}).waitFor();
    const completionCountPattern = total => new RegExp(`\\b1\\s*\\/\\s*${total}\\b|\\b1 of ${total}\\b`);
    const testedDomain = catalog.domains.find(domain => domain.id === '1');
    const testedObjective = testedDomain.objectives.find(objective => objective.id === '1.1');
    const domainAvailable = testedDomain.objectives.flatMap(objective => objective.topics).filter(topic => topic.lessonPath);
    const objectiveAvailable = testedObjective.topics.filter(topic => topic.lessonPath);
    assert.match(await anotherDevice.locator('main').innerText(),completionCountPattern(available.length),'Course denominator must be available lessons');
    assert.ok((await anotherDevice.locator('main').innerText()).includes(String(topics.length)),'Full planned outline count was hidden');
    await anotherDevice.evaluate(()=>location.hash='#/objective/1.1');
    await until(async()=>completionCountPattern(objectiveAvailable.length).test(await anotherDevice.locator('main').innerText()),'Module completion percentage missing');
    await anotherDevice.evaluate(()=>location.hash='#/domain/1');
    await until(async()=>completionCountPattern(domainAvailable.length).test(await anotherDevice.locator('main').innerText()),'Domain completion denominator is incorrect');

    const otherLearner=await pageFor('learner-b');
    await openLesson(otherLearner,'1.1.1');
    await otherLearner.getByRole('button',{name:'Mark as completed',exact:true}).waitFor();
    assert.equal(await otherLearner.getByRole('button',{name:'Mark as not completed',exact:true}).count(),0);
    assert.deepEqual(learner('learner-b').lessons,{});
    assert.deepEqual(learner('learner-b').quizzes,{});
    await complete(otherLearner);
    await otherLearner.getByRole('button',{name:'Mark as not completed',exact:true}).click();
    await until(()=>learner('learner-b').lessons['1.1.1']?.completed===false,'Unmarking completion was not persisted');
    await otherLearner.reload();
    await otherLearner.getByRole('button',{name:'Mark as completed',exact:true}).waitFor();
    assert.equal(learner('learner-a').lessons['1.1.1'].completed,true,'Another learner changed the first learner’s completion');

    // Rapid route changes must retain the new lesson and eventually the latest resume position.
    await page.evaluate(()=>location.hash='#/topic/1.1.2');
    await page.getByRole('heading',{level:1,name:topics.find(t=>t.id==='1.1.2').title,exact:true}).waitFor();
    await page.locator('#quiz-form').waitFor();
    await until(()=>learner('learner-a').resume?.topicId==='1.1.2','Resume position did not follow navigation');
    const secondComplete=page.getByRole('button',{name:'Mark as completed',exact:true});
    await until(()=>secondComplete.isEnabled(),'Second completion stayed disabled');
    await secondComplete.click();
    await page.evaluate(()=>location.hash='#/topic/1.1.3');
    await page.getByRole('heading',{level:1,name:topics.find(t=>t.id==='1.1.3').title,exact:true}).waitFor();
    await until(()=>learner('learner-a').lessons['1.1.2']?.completed===true && learner('learner-a').resume?.topicId==='1.1.3','Concurrent navigation/completion lost saved data');
    assert.equal(learner('learner-a').lessons['1.1.1'].completed,true,'A second completion erased the first');
    assert.equal(learner('learner-a').lessons['1.1.2'].completed,true);
    assert.equal(await page.locator('h1').innerText(),topics.find(t=>t.id==='1.1.3').title,'An older progress response replaced the current lesson');
    await page.evaluate(()=>location.hash='#/overview');
    await page.getByRole('link',{name:/Continue learning/}).waitFor();
    assert.equal(await page.getByRole('link',{name:/Continue learning/}).getAttribute('href'),'#/topic/1.1.3');

    await page.evaluate(()=>location.hash='#/quiz/1.1');
    await page.locator('#quiz-form').waitFor();
    await answerQuiz(page,'module:1.1',true);
    await page.getByText('Practice score: 8/8 · 100%',{exact:true}).waitFor();
    assert.equal(learner('learner-a').quizzes['module:1.1'].attemptCount,1);
    assert.equal(learner('learner-a').quizzes['lesson:1.1.1'].attemptCount,2,'Module review replaced lesson attempts');

    // Account identity is opaque and stable; matching display names must not retain old records.
    await until(async()=>(await page.locator('#progress-status').innerText()).includes('Progress connected'),'Progress did not settle before switching accounts');
    const switched=learner('same-name');
    assert.equal(switched.user.displayName,learner('learner-a').user.displayName);
    assert.notEqual(switched.user.id,learner('learner-a').user.id);
    assert.ok(switched.revision<learner('learner-a').revision,'Switch fixture must have a lower revision');
    assert.ok(await page.locator('.feedback').count()>0,'Switch fixture must begin with prior-user feedback visible');
    await page.context().addCookies([{name:'course-test-user',value:'same-name',url:origin}]);
    await Promise.all([
      page.waitForNavigation({waitUntil:'domcontentloaded',timeout:15000}),
      page.evaluate(()=>window.dispatchEvent(new Event('focus'))),
    ]);
    await page.locator('#quiz-form').waitFor();
    await page.getByText('No saved attempts for this quiz version yet.',{exact:true}).waitFor();
    assert.equal(await page.locator('.quiz-score').count(),0,'Prior-user score remained visible after account change');
    assert.equal(await page.locator('.feedback').count(),0,'Prior-user feedback remained visible after account change');
    assert.equal(await page.getByText('Latest score',{exact:false}).count(),0,'Prior-user quiz summary remained visible');
    await page.evaluate(()=>location.hash='#/topic/1.1.1');
    await page.getByRole('button',{name:'Mark as completed',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Mark as not completed',exact:true}).count(),0);
    assert.equal(await page.getByText('Completed and saved',{exact:false}).count(),0,'Prior-user completion survived an identity switch');
    assert.deepEqual(switched.lessons,{});
    assert.deepEqual(switched.quizzes,{});
    assert.equal(learner('learner-a').quizzes['module:1.1'].attemptCount,1,'Switching identity mutated the first learner’s records');

    // Updating only a quiz preserves completed reading and the old, versioned assessment history.
    const releasePage=await pageFor(quizRelease.user);
    const releaseQuizId=`lesson:${quizRelease.topicId}`;
    const releaseState=learner(quizRelease.user);
    const releaseTotal=questionData(releaseQuizId).questions.length;
    assert.equal(topics.find(t=>t.id===quizRelease.topicId).contentVersion,quizRelease.lessonVersion,
      'Quiz-only release fixture requires unchanged reading content version 1');
    await openLesson(releasePage,quizRelease.topicId);
    await complete(releasePage);
    await answerQuiz(releasePage,releaseQuizId,true);
    await releasePage.getByText(`Practice score: ${releaseTotal}/${releaseTotal} · 100%`,{exact:true}).waitFor();
    assert.equal(releaseState.quizzes[releaseQuizId].version,1,'Legacy lesson quiz did not fall back to reading version 1');
    const readingBeforeRelease=copy(releaseState.lessons[quizRelease.topicId]);
    const oldAttempt=copy([...releaseState.attemptRecords.values()][0]);
    assert.equal(oldAttempt.version,1);

    quizRelease.quizVersion=2;
    await releasePage.reload();
    await releasePage.locator('#quiz-form').waitFor();
    await releasePage.getByRole('button',{name:'Mark as not completed',exact:true}).waitFor();
    await releasePage.getByText('Completed and saved',{exact:false}).first().waitFor();
    assert.deepEqual(releaseState.lessons[quizRelease.topicId],readingBeforeRelease,
      'A quiz-only release reset the saved reading completion');
    const releaseSummary=releasePage.locator(`[data-quiz-summary="${releaseQuizId}"]`);
    await releaseSummary.getByText('No saved attempts for this quiz version yet.',{exact:true}).waitFor();
    assert.equal(await releaseSummary.getByText('Latest score',{exact:true}).count(),0,'Previous quiz score was shown as the new version latest');
    assert.equal(await releaseSummary.getByText('Best score',{exact:true}).count(),0,'Previous quiz score was shown as the new version best');
    assert.equal(await releasePage.locator('.quiz-score').count(),0,'Previous quiz result remained active after release');
    assert.equal(await releasePage.locator('.feedback').count(),0,'Previous quiz feedback remained active after release');
    await releasePage.getByRole('button',{name:'View saved attempts',exact:true}).click();
    const releaseHistory=releasePage.locator(`[data-quiz-history="${releaseQuizId}"]`);
    await releaseHistory.getByText(/Quiz version 1 · Previous version/).waitFor();
    assert.equal(await releaseHistory.locator('li').count(),1,'Previous quiz attempt disappeared after release');
    assert.match(await releaseHistory.innerText(),new RegExp(`${releaseTotal}\\s*\\/\\s*${releaseTotal}`));

    await answerQuiz(releasePage,releaseQuizId,false);
    await releasePage.getByText(`Practice score: 0/${releaseTotal} · 0%`,{exact:true}).waitFor();
    const currentQuiz=releaseState.quizzes[releaseQuizId];
    assert.equal(currentQuiz.version,2,'New quiz submission did not send its independent assessment version');
    assert.equal(currentQuiz.attemptCount,1,'Previous quiz version was counted among current-version attempts');
    assert.equal(currentQuiz.latest.score,0,'New version latest score inherited an old result');
    assert.equal(currentQuiz.best.score,0,'New version best score inherited an old result');
    assert.equal(currentQuiz.latest.version,2);
    assert.equal(currentQuiz.best.version,2);
    assert.deepEqual(submittedIds.filter(r=>r.user===quizRelease.user).map(r=>r.version),[1,2]);
    assert.deepEqual(releaseState.lessons[quizRelease.topicId],readingBeforeRelease,
      'Submitting the new quiz changed reading completion');
    assert.deepEqual(releaseState.attemptRecords.get(oldAttempt.attemptId),oldAttempt,
      'Submitting the new quiz modified the immutable previous attempt');

    await releasePage.reload();
    await releasePage.getByRole('button',{name:'Mark as not completed',exact:true}).waitFor();
    await releaseSummary.getByText('Latest score',{exact:true}).waitFor();
    const currentSummaryText=await releaseSummary.innerText();
    assert.match(currentSummaryText,new RegExp(`Latest score[\\s\\S]*0\\s*\\/\\s*${releaseTotal}`));
    assert.match(currentSummaryText,new RegExp(`Best score[\\s\\S]*0\\s*\\/\\s*${releaseTotal}`));
    assert.match(currentSummaryText,/Saved attempts\s*1/,'Current version summary includes previous attempts');
    await releasePage.getByRole('button',{name:'View saved attempts',exact:true}).click();
    await releaseHistory.getByText(/Quiz version 2 · Current version/).waitFor();
    await releaseHistory.getByText(/Quiz version 1 · Previous version/).waitFor();
    assert.equal(await releaseHistory.locator('li').count(),2,'Quiz release history did not retain both versions');

    const offline=await pageFor('offline');
    await openLesson(offline,'1.1.1');
    await offline.getByRole('button',{name:'Retry loading progress',exact:true}).waitFor();
    const unavailableButton=offline.getByRole('button',{name:'Mark as completed',exact:true});
    if (await unavailableButton.count()) assert.equal(await unavailableButton.isEnabled(),false,'Unknown progress permits mutation');
    assert.equal(await offline.getByText('Completed and saved',{exact:false}).count(),0,'Failed load invented saved completion');
    await offline.getByRole('button',{name:'Retry loading progress',exact:true}).click();
    await until(()=>offline.getByRole('button',{name:'Mark as completed',exact:true}).isEnabled(),'Progress retry did not recover');

    const signedOut=await pageFor('signed-out');
    await openLesson(signedOut,'1.1.1');
    await signedOut.getByRole('link',{name:'Sign in again',exact:true}).first().waitFor();
    assert.equal(await signedOut.getByText('Completed and saved',{exact:false}).count(),0);
    assert.equal(requests.filter(r=>r.user==='signed-out'&&r.method!=='GET').length,0,'Signed-out page attempted a mutation');

    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>location.hash='#/topic/1.1.1');
    await page.locator('#quiz-form').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Progress UI overflows mobile viewport');
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0],'Progress/token data was written to browser storage');
    assert.deepEqual(browserErrors,[]);
    fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
    await page.screenshot({path:path.join(root,'test-results/progress-mobile.png')});
    const result={passed:true,completionPersists:true,crossDevice:true,learnerIsolation:true,serverScoring:true,
      idempotentRetry:true,latestAndBest:true,quizIsolation:true,boundedHistory:true,availableDenominators:true,resume:true,
      independentQuizVersions:true,legacyQuizVersionFallback:true,previousVersionHistory:true,
      failureRecovery:true,signedOut:true,stableAccountIdentity:true,mobile:true,browserStorageUsed:false,browserErrors};
    fs.writeFileSync(path.join(root,'test-results/progress-ui-checks.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result));
  } finally {
    for (const context of contexts) await context.close();
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
