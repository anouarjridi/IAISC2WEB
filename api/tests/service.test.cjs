'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {createService, principalFromHeaders} = require('../src/service.cjs');
const {MemoryRepository, manifest, config, headers} = require('./helpers.cjs');

function fixture(options = {}) {
  const repository = options.repository || new MemoryRepository();
  let time = Date.parse('2026-12-10T12:00:00Z');
  const service = createService({repository, manifest: options.manifest || manifest, config: options.config || config,
    clock: () => new Date(time++), sleep: async () => {}});
  const request = (method, path, body, extra = {}) => service.handle({method, path, body, headers: headers(), ...extra});
  return {service, repository, request};
}
const attempt = (answers = [1, 0], patch = {}) => ({attemptId: randomUUID(), quizId: 'lesson:1.1.1', version: 1, answers, ...patch});
const lesson = (request, id = '1.1.1', completed = true) => request('PUT', `/api/progress/lessons/${id}`, {version: 1, completed});

test('new learner has an empty versioned snapshot without stored PII', async () => {
  const {request, repository} = fixture();
  const r = await request('GET', '/api/progress');
  assert.equal(r.status, 200); assert.equal(r.jsonBody.persisted, true);
  assert.equal(r.jsonBody.revision, 0); assert.deepEqual(r.jsonBody.lessons, {});
  assert.match(r.jsonBody.user.id, /^[0-9a-f]{64}$/); assert.equal(repository.writes, 0);
  const key = principalFromHeaders(headers(), config).learnerKey;
  assert.notEqual(r.jsonBody.user.id, key);
  assert.ok(!JSON.stringify(r.jsonBody).includes(key));
});

test('completion is explicit, timestamped, idempotent and reloads in a new service', async () => {
  const f = fixture();
  const a = await lesson(f.request); const b = await lesson(f.request);
  assert.equal(a.status, 200); assert.equal(a.jsonBody.lessons['1.1.1'].completed, true);
  assert.equal(a.jsonBody.revision, b.jsonBody.revision); assert.equal(f.repository.writes, 1);
  const restored = await fixture({repository: f.repository}).request('GET', '/api/progress');
  assert.deepEqual(restored.jsonBody.lessons, a.jsonBody.lessons);
  const unmarked = await lesson(f.request, '1.1.1', false);
  assert.equal(unmarked.jsonBody.lessons['1.1.1'].completed, false);
  assert.equal(unmarked.jsonBody.lessons['1.1.1'].completedAt, null);
});

test('opening a lesson updates resume without completing it', async () => {
  const {request} = fixture();
  const r = await request('PUT', '/api/progress/resume', {topicId: '1.1.2', version: 1});
  assert.equal(r.status, 200); assert.equal(r.jsonBody.resume.topicId, '1.1.2');
  assert.deepEqual(r.jsonBody.lessons, {}); assert.equal(r.jsonBody.revision, 1);
});

test('same display name cannot merge identities; renaming does not change public identity', async () => {
  const {request, repository} = fixture();
  await lesson(request);
  const a = await request('GET', '/api/progress');
  const b = await request('GET', '/api/progress', undefined, {headers: headers('learnerB')});
  const renamed = await request('GET', '/api/progress', undefined, {headers: headers('learnerA', 'Changed name')});
  assert.equal(a.jsonBody.user.displayName, b.jsonBody.user.displayName);
  assert.notEqual(a.jsonBody.user.id, b.jsonBody.user.id); assert.deepEqual(b.jsonBody.lessons, {});
  assert.equal(a.jsonBody.user.id, renamed.jsonBody.user.id);
  assert.deepEqual(a.jsonBody.lessons, renamed.jsonBody.lessons);
  assert.ok(!JSON.stringify([...repository.partitions.values()].map(p => [...p.values()])).includes('Learner'));
});

test('tenant/site namespace separates the same platform user', async () => {
  const f = fixture(); await lesson(f.request);
  const other = fixture({repository: f.repository, config: {...config, siteId: config.siteId + '-other'}});
  const result = await other.request('GET', '/api/progress');
  assert.deepEqual(result.jsonBody.lessons, {});
  assert.notEqual(result.jsonBody.user.id, (await f.request('GET', '/api/progress')).jsonBody.user.id);
});

test('missing, malformed, wrong-provider and unauthenticated principals are rejected', async () => {
  const {request} = fixture();
  for (const raw of [null, 'not-base64!', Buffer.from('{').toString('base64'), Buffer.from('null').toString('base64'),
    Buffer.from(JSON.stringify({identityProvider: 'github', userId: 'a', userRoles: ['authenticated']})).toString('base64'),
    Buffer.from(JSON.stringify({identityProvider: 'aad', userId: 'a', userRoles: ['anonymous']})).toString('base64')]) {
    const r = await request('GET', '/api/progress', undefined, {headers: headers('learnerA', 'Learner', {'x-ms-client-principal': raw})});
    assert.equal(r.status, 401);
  }
});

test('writes reject cross-origin, missing custom header and cross-site browser requests', async () => {
  const {request, repository} = fixture();
  for (const patch of [{origin: 'https://evil.example'}, {origin: null}, {'x-course-request': null}, {'sec-fetch-site': 'cross-site'}]) {
    const r = await request('PUT', '/api/progress/lessons/1.1.1', {version: 1, completed: true}, {headers: headers('learnerA', 'Learner', patch)});
    assert.equal(r.status, 403);
  }
  assert.equal(repository.writes, 0);
});

test('identity, score, timestamp and unsupported body fields cannot be supplied by clients', async () => {
  const {request, repository} = fixture();
  for (const extra of [{userId: 'victim'}, {learnerKey: 'victim'}, {completedAt: '2020-01-01'}, {score: 100}, {constructor: 'x'}]) {
    const r = await request('PUT', '/api/progress/lessons/1.1.1', {version: 1, completed: true, ...extra});
    assert.equal(r.status, 400);
  }
  const r = await request('POST', '/api/progress/attempts', {...attempt(), score: 100});
  assert.equal(r.status, 400); assert.equal(repository.writes, 0);
});

test('planned lessons, stale versions and invalid completion values cannot create records', async () => {
  const {request, repository} = fixture();
  assert.equal((await lesson(request, '9.9.9')).status, 404);
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', {version: 2, completed: true})).status, 409);
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', {version: '1', completed: true})).status, 400);
  assert.equal((await lesson(request, '1.1.1', 'yes')).status, 400);
  assert.equal(repository.writes, 0);
});

test('JSON type, body size, invalid JSON and missing fields have explicit errors', async () => {
  const {request} = fixture();
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', '{}', {headers: headers('learnerA', 'Learner', {'content-type': 'text/plain'})})).status, 415);
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', 'x'.repeat(8193))).status, 413);
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', '{')).status, 400);
  assert.equal((await request('PUT', '/api/progress/lessons/1.1.1', {})).status, 400);
});

test('server grading returns explanations; latest, best and attempt counts survive retries', async () => {
  const {request} = fixture();
  const first = await request('POST', '/api/progress/attempts', attempt([1, 2]));
  const second = await request('POST', '/api/progress/attempts', attempt([1, 0]));
  const third = await request('POST', '/api/progress/attempts', attempt([0, 1]));
  assert.equal(first.status, 200); assert.equal(first.jsonBody.score, 1); assert.equal(first.jsonBody.percent, 50);
  assert.equal(first.jsonBody.feedback[0].correct, true); assert.equal(first.jsonBody.feedback[1].correct, false);
  assert.equal(first.jsonBody.feedback[1].optionExplanations.length, 3);
  assert.equal(second.jsonBody.score, 2); assert.equal(third.jsonBody.score, 0);
  const summary = (await request('GET', '/api/progress')).jsonBody.quizzes['lesson:1.1.1'];
  assert.equal(summary.attemptCount, 3); assert.equal(summary.latest.score, 0); assert.equal(summary.best.score, 2);
});

test('same attempt UUID and answers replay exactly; changed answers cannot overwrite it', async () => {
  const {request, repository} = fixture(); const body = attempt();
  const a = await request('POST', '/api/progress/attempts', body);
  const b = await request('POST', '/api/progress/attempts', body);
  assert.deepEqual(a.jsonBody, b.jsonBody); assert.equal(repository.writes, 1);
  const c = await request('POST', '/api/progress/attempts', {...body, answers: [0, 0]});
  assert.equal(c.status, 409); assert.equal(repository.writes, 1);
});

test('invalid attempts, answer counts, ranges and stale quiz versions never save', async () => {
  const {request, repository} = fixture();
  for (const body of [attempt([], {}), attempt([1]), attempt([1, 3]), attempt([1, 0], {attemptId: 'not-a-uuid'}),
    attempt([1, 0], {quizId: 'lesson:1.1.1 OR TRUE'}), attempt([1, 0], {version: 2})]) {
    const r = await request('POST', '/api/progress/attempts', body); assert.ok([400, 409].includes(r.status));
  }
  assert.equal(repository.writes, 0);
});

test('parallel completion updates preserve both lessons after conditional-write conflicts', async () => {
  const {request, repository} = fixture();
  const results = await Promise.all([lesson(request, '1.1.1'), lesson(request, '1.1.2')]);
  assert.ok(results.every(r => r.status === 200));
  const r = await request('GET', '/api/progress');
  assert.equal(Object.keys(r.jsonBody.lessons).length, 2); assert.equal(r.jsonBody.revision, 2); assert.equal(repository.writes, 2);
});

test('parallel unique and duplicate attempts produce no lost or double-counted results', async () => {
  const {request} = fixture(); const body = attempt([1, 0]);
  const results = await Promise.all([body, body, attempt([0, 0]), attempt([0, 1])].map(a => request('POST', '/api/progress/attempts', a)));
  assert.ok(results.every(r => r.status === 200));
  assert.deepEqual(results[0].jsonBody, results[1].jsonBody);
  const r = await request('GET', '/api/progress'); assert.equal(r.jsonBody.quizzes['lesson:1.1.1'].attemptCount, 3);
  assert.equal(r.jsonBody.recentAttempts.length, 3);
});

test('storage failure does not claim saved progress or expose provider diagnostics', async () => {
  const {request, repository} = fixture(); repository.failure = new Error('private-provider-key-do-not-emit');
  const r = await request('POST', '/api/progress/attempts', attempt());
  assert.equal(r.status, 503); assert.ok(!JSON.stringify(r).includes('private-provider-key'));
  assert.equal(repository.writes, 0);
  const state = await request('GET', '/api/progress'); assert.deepEqual(state.jsonBody.quizzes, {});
});

test('bounded conflict exhaustion asks for a retry without claiming success', async () => {
  const {request, repository} = fixture(); repository.conflicts = 20;
  const r = await lesson(request); assert.equal(r.status, 409); assert.equal(r.jsonBody.error.code, 'progress_busy');
  assert.equal(repository.writes, 0);
});

test('history is bounded and partition-scoped; filtering cannot expose another learner', async () => {
  const {request} = fixture();
  for (let i = 0; i < 4; i++) await request('POST', '/api/progress/attempts', attempt());
  const history = await request('GET', '/api/progress/attempts', undefined, {query: {quizId: 'lesson:1.1.1', limit: '2'}});
  assert.equal(history.jsonBody.attempts.length, 2); assert.equal(history.jsonBody.hasMore, true);
  assert.equal(history.jsonBody.attempts[0].answers.length, 2);
  const other = await request('GET', '/api/progress/attempts', undefined, {headers: headers('learnerB'), query: {limit: '50'}});
  assert.deepEqual(other.jsonBody.attempts, []);
  for (const query of [{limit: '51'}, {limit: '-1'}, {learnerKey: 'victim'}, {cursor: 'unsafe'}]) {
    assert.equal((await request('GET', '/api/progress/attempts', undefined, {query})).status, 400);
  }
});

test('version changes preserve earlier completion and quiz records without counting them as current', async () => {
  const first = fixture(); await lesson(first.request); const body = attempt(); await first.request('POST', '/api/progress/attempts', body);
  const nextManifest = structuredClone(manifest); nextManifest.courseVersion = '2027-01-01.1';
  nextManifest.topics['1.1.1'].version = 2; nextManifest.quizzes['lesson:1.1.1'].version = 2;
  const next = fixture({repository: first.repository, manifest: nextManifest});
  const r = await next.request('GET', '/api/progress'); assert.equal(r.jsonBody.lessons['1.1.1'].version, 1);
  assert.equal(r.jsonBody.quizzes['lesson:1.1.1'], undefined);
  const replay = await next.request('POST', '/api/progress/attempts', body); assert.equal(replay.status, 200); assert.equal(replay.jsonBody.version, 1);
  await next.request('PUT', '/api/progress/lessons/1.1.1', {version: 2, completed: true});
  const key = principalFromHeaders(headers(), config).learnerKey;
  const saved = await first.repository.readState(key);
  assert.equal(saved.value.lessonVersions['1.1.1'][1].completed, true);
  assert.equal(saved.value.lessonVersions['1.1.1'][2].completed, true);
  assert.equal(saved.value.quizVersions['lesson:1.1.1'][1].attemptCount, 1);
});

test('a quiz-only release preserves reading completion and history while starting new score summaries', async () => {
  const first = fixture();
  await lesson(first.request);
  const originalAttempt = attempt();
  const originalResult = await first.request('POST', '/api/progress/attempts', originalAttempt);
  const before = (await first.request('GET', '/api/progress')).jsonBody;
  assert.equal(originalResult.jsonBody.score, 2);

  const nextManifest = structuredClone(manifest);
  nextManifest.courseVersion = '2026-12-10.2';
  nextManifest.quizzes['lesson:1.1.1'].version = 2;
  const next = fixture({repository: first.repository, manifest: nextManifest});
  const released = (await next.request('GET', '/api/progress')).jsonBody;
  assert.deepEqual(released.lessons['1.1.1'], before.lessons['1.1.1']);
  assert.equal(released.lessons['1.1.1'].version, nextManifest.topics['1.1.1'].version);
  assert.equal(released.lessons['1.1.1'].completed, true);
  assert.equal(released.quizzes['lesson:1.1.1'], undefined);

  const replay = await next.request('POST', '/api/progress/attempts', originalAttempt);
  assert.deepEqual(replay.jsonBody, originalResult.jsonBody);
  assert.equal((await next.request('POST', '/api/progress/attempts', attempt())).status, 409);
  assert.equal((await next.request('GET', '/api/progress')).jsonBody.quizzes['lesson:1.1.1'], undefined);

  const currentResult = await next.request('POST', '/api/progress/attempts', attempt([0, 1], {version: 2}));
  assert.equal(currentResult.status, 200);
  assert.equal(currentResult.jsonBody.score, 0);
  const after = (await next.request('GET', '/api/progress')).jsonBody;
  assert.deepEqual(after.lessons['1.1.1'], before.lessons['1.1.1']);
  const summary = after.quizzes['lesson:1.1.1'];
  assert.equal(summary.version, 2);
  assert.equal(summary.attemptCount, 1);
  assert.equal(summary.latest.score, 0);
  assert.equal(summary.best.score, 0);
  const history = await next.request('GET', '/api/progress/attempts', undefined,
    {query: {quizId: 'lesson:1.1.1', limit: '20'}});
  assert.equal(history.jsonBody.attempts.length, 2);
  for (const result of [originalResult, currentResult]) {
    const {feedback, persisted, ...record} = result.jsonBody;
    assert.deepEqual(history.jsonBody.attempts.find(item => item.version === record.version), record);
  }
  const key = principalFromHeaders(headers(), config).learnerKey;
  const saved = await next.repository.readState(key);
  assert.deepEqual(Object.keys(saved.value.lessonVersions['1.1.1']), ['1']);
  assert.equal(saved.value.quizVersions['lesson:1.1.1'][1].best.score, 2);
  assert.equal(saved.value.quizVersions['lesson:1.1.1'][2].best.score, 0);
});

test('responses never include database partition metadata and disable caching', async () => {
  const {request} = fixture(); await lesson(request);
  const r = await request('GET', '/api/progress');
  for (const forbidden of ['learnerKey', 'lessonVersions', 'quizVersions', '_etag']) assert.ok(!JSON.stringify(r.jsonBody).includes(forbidden));
  assert.equal(r.headers['Cache-Control'], 'no-store');
});
