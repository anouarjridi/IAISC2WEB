'use strict';

const {createHash} = require('node:crypto');
const {ApiError, ConflictError} = require('./errors.cjs');

const MAX_BODY_BYTES = 8192;
const MAX_CONFLICT_RETRIES = 8;
const RECENT_ATTEMPTS = 20;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const topicIdPattern = /^\d+\.\d+\.\d+$/;
const quizIdPattern = /^(lesson:\d+\.\d+\.\d+|module:\d+\.\d+)$/;
const hash = value => createHash('sha256').update(value).digest('hex');
const clone = value => structuredClone(value);
const fail = (status, code, message) => { throw new ApiError(status, code, message); };
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function header(headers, name) {
  if (typeof headers?.get === 'function') return headers.get(name);
  const entry = Object.entries(headers || {}).find(([key]) => key.toLowerCase() === name);
  return entry ? entry[1] : null;
}

function principalFromHeaders(headers, config) {
  const encoded = header(headers, 'x-ms-client-principal');
  if (typeof encoded !== 'string' || encoded.length > 8192 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    fail(401, 'authentication_required', 'Sign in with your organization account.');
  }
  let principal;
  try { principal = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')); }
  catch { fail(401, 'authentication_required', 'Sign in with your organization account.'); }
  if (!principal || principal.identityProvider !== 'aad' || typeof principal.userId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,200}$/.test(principal.userId) || !Array.isArray(principal.userRoles) ||
      !principal.userRoles.includes('authenticated')) {
    fail(401, 'authentication_required', 'Sign in with your organization account.');
  }
  // This principal is authoritative ONLY because managed Functions cannot be
  // reached outside the Static Web Apps edge. The edge authenticates and injects
  // this header; a standalone server must never trust client-supplied headers.
  const learnerKey = hash(JSON.stringify([config.tenantId.toLowerCase(), config.siteId.toLowerCase(), 'aad', principal.userId]));
  const userId = hash(JSON.stringify(['course-client-user-v1', config.tenantId.toLowerCase(), config.siteId.toLowerCase(), principal.userId]));
  const displayName = typeof principal.userDetails === 'string' ? principal.userDetails.slice(0, 320) : 'Learner';
  return {learnerKey, userId, displayName};
}

function parseBody(request, allowed) {
  if (String(header(request.headers, 'content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    fail(415, 'json_required', 'Send the request as application/json.');
  }
  let body = request.body;
  try {
    if (typeof body !== 'string') body = JSON.stringify(body);
    if (typeof body !== 'string') throw new Error('Empty body');
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) fail(413, 'request_too_large', 'This request is too large.');
    body = JSON.parse(body);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    fail(400, 'invalid_json', 'The request body must be valid JSON.');
  }
  if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).some(key => !allowed.includes(key)) ||
      allowed.some(key => !own(body, key))) {
    fail(400, 'invalid_fields', 'The request contains missing or unsupported fields.');
  }
  return body;
}

function initialState(learnerKey, courseVersion) {
  return {id: 'progress', type: 'progress', learnerKey, schemaVersion: 1, courseVersion,
    revision: 0, updatedAt: null, lessonVersions: {}, quizVersions: {}, resume: null, recentAttempts: []};
}

function snapshot(state, identity, manifest) {
  const lessons = {}, quizzes = {};
  for (const [id, topic] of Object.entries(manifest.topics)) {
    const records = state.lessonVersions[id];
    if (!records) continue;
    // Previous-version completion remains visible as such, never silently
    // counted as completion of a changed lesson.
    const latestVersion = Math.max(...Object.keys(records).map(Number));
    lessons[id] = clone(records[topic.version] || records[latestVersion]);
  }
  for (const [id, quiz] of Object.entries(manifest.quizzes)) {
    const current = state.quizVersions[id]?.[quiz.version];
    if (current) quizzes[id] = clone(current);
  }
  return {user: {id: identity.userId, displayName: identity.displayName}, courseVersion: manifest.courseVersion,
    revision: state.revision, updatedAt: state.updatedAt, lessons,
    resume: state.resume && manifest.topics[state.resume.topicId] ? clone(state.resume) : null,
    quizzes, recentAttempts: clone(state.recentAttempts), persisted: true};
}

function attemptSummary(data, includeAnswers = false) {
  const keys = ['attemptId', 'quizId', 'version', 'courseVersion', 'score', 'total', 'percent', 'submittedAt', 'progressRevision'];
  const summary = Object.fromEntries(keys.map(key => [key, data[key]]));
  if (includeAnswers) summary.answers = [...data.answers];
  return summary;
}

function createService({repository, manifest, config, clock = () => new Date(), sleep = ms => new Promise(resolve => setTimeout(resolve, ms))}) {
  if (!repository || !manifest?.courseVersion || !manifest.topics || !manifest.quizzes) throw new Error('Course service configuration is incomplete.');
  if (!/^[0-9a-f-]{36}$/i.test(config?.tenantId || '') || !config?.siteId || config.siteId.length > 2048) throw new Error('Course identity configuration is incomplete.');
  const origin = new URL(config.origin);
  if (origin.protocol !== 'https:' || origin.origin !== config.origin) throw new Error('Course origin must be an exact HTTPS origin.');

  const now = () => clock().toISOString();
  const readState = async identity => (await repository.readState(identity.learnerKey));
  const stateOf = (record, identity) => record?.value || initialState(identity.learnerKey, manifest.courseVersion);
  function checkVersion(version, expected) {
    if (!Number.isInteger(version) || version < 1) fail(400, 'invalid_version', 'A positive integer version is required.');
    if (version !== expected) fail(409, 'content_changed', 'This content has changed. Reload the lesson before saving.');
  }
  function availableTopic(id) {
    if (!topicIdPattern.test(id) || !own(manifest.topics, id)) fail(404, 'lesson_unavailable', 'This lesson is not available.');
    return manifest.topics[id];
  }

  async function mutate(identity, change) {
    for (let retry = 0; retry < MAX_CONFLICT_RETRIES; retry++) {
      const record = await readState(identity), current = stateOf(record, identity), next = clone(current);
      const timestamp = now();
      if (change(next, timestamp) === false) return snapshot(current, identity, manifest);
      next.revision = current.revision + 1;
      next.updatedAt = timestamp;
      next.courseVersion = manifest.courseVersion;
      try {
        await repository.writeState(identity.learnerKey, next, record?.etag);
        return snapshot(next, identity, manifest);
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error;
        await sleep(Math.min(5 * 2 ** retry, 100));
      }
    }
    fail(409, 'progress_busy', 'Progress changed on another device. Please retry.');
  }

  async function submitAttempt(identity, body) {
    if (typeof body.attemptId !== 'string' || !uuid.test(body.attemptId)) fail(400, 'invalid_attempt_id', 'A UUID attempt identifier is required.');
    if (typeof body.quizId !== 'string' || !quizIdPattern.test(body.quizId)) fail(400, 'invalid_quiz_id', 'The quiz identifier is invalid.');
    if (!Number.isInteger(body.version) || body.version < 1 || !Array.isArray(body.answers) ||
        body.answers.length > 128 || body.answers.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 100)) {
      fail(400, 'invalid_answers', 'Provide one valid answer for each question.');
    }
    const attemptId = body.attemptId.toLowerCase();
    const fingerprint = hash(JSON.stringify([body.quizId, body.version, body.answers]));
    for (let retry = 0; retry < MAX_CONFLICT_RETRIES; retry++) {
      const previous = await repository.readAttempt(identity.learnerKey, attemptId);
      if (previous) {
        if (previous.requestFingerprint !== fingerprint) fail(409, 'attempt_conflict', 'This attempt identifier was already used for different answers.');
        return clone(previous.data);
      }
      const quiz = manifest.quizzes[body.quizId];
      if (!quiz) fail(404, 'quiz_unavailable', 'This quiz is not available.');
      checkVersion(body.version, quiz.version);
      if (body.answers.length !== quiz.questions.length || body.answers.some((answer, i) => answer >= quiz.questions[i].options.length)) {
        fail(400, 'invalid_answers', 'Provide one valid answer for each question.');
      }
      const record = await readState(identity), current = stateOf(record, identity), next = clone(current);
      const timestamp = now();
      const score = quiz.questions.filter((question, i) => question.correctIndex === body.answers[i]).length;
      const data = {attemptId, quizId: body.quizId, version: quiz.version, courseVersion: manifest.courseVersion,
        score, total: quiz.questions.length, percent: Math.round(score / quiz.questions.length * 100),
        submittedAt: timestamp, answers: [...body.answers], progressRevision: current.revision + 1,
        feedback: quiz.questions.map((question, i) => ({questionId: question.id, correct: question.correctIndex === body.answers[i],
          correctIndex: question.correctIndex, explanation: question.explanation,
          optionExplanations: [...question.optionExplanations]})), persisted: true};
      const summary = attemptSummary(data);
      const priorSummary = next.quizVersions[body.quizId]?.[quiz.version];
      next.quizVersions[body.quizId] ||= {};
      next.quizVersions[body.quizId][quiz.version] = {version: quiz.version,
        attemptCount: (priorSummary?.attemptCount || 0) + 1,
        latest: summary, best: !priorSummary || score > priorSummary.best.score ? summary : priorSummary.best};
      next.revision = current.revision + 1;
      next.updatedAt = timestamp;
      next.courseVersion = manifest.courseVersion;
      next.recentAttempts = [summary, ...next.recentAttempts].slice(0, RECENT_ATTEMPTS);
      const attempt = {id: `attempt:${attemptId}`, type: 'attempt', learnerKey: identity.learnerKey,
        quizId: body.quizId, version: quiz.version, submittedAt: timestamp,
        progressRevision: next.revision, requestFingerprint: fingerprint, data};
      try {
        await repository.commitAttempt(identity.learnerKey, next, record?.etag, attempt);
        return data;
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error;
        await sleep(Math.min(5 * 2 ** retry, 100));
      }
    }
    fail(409, 'progress_busy', 'Progress changed on another device. Retry with the same attempt identifier.');
  }

  async function dispatch(request) {
    const method = String(request.method || '').toUpperCase();
    const path = String(request.path || '').replace(/\/$/, '');
    const identity = principalFromHeaders(request.headers, config);
    if (['PUT', 'POST', 'DELETE', 'PATCH'].includes(method)) {
      if (header(request.headers, 'origin') !== config.origin || header(request.headers, 'x-course-request') !== '1') {
        fail(403, 'request_origin_rejected', 'Save progress from the course website.');
      }
      const site = header(request.headers, 'sec-fetch-site');
      if (site && site !== 'same-origin') fail(403, 'request_origin_rejected', 'Save progress from the course website.');
    }
    if (method === 'GET' && path === '/api/progress') {
      return snapshot(stateOf(await readState(identity), identity), identity, manifest);
    }
    const lessonRoute = /^\/api\/progress\/lessons\/(\d+\.\d+\.\d+)$/.exec(path);
    if (method === 'PUT' && lessonRoute) {
      const body = parseBody(request, ['version', 'completed']);
      const topic = availableTopic(lessonRoute[1]);
      checkVersion(body.version, topic.version);
      if (typeof body.completed !== 'boolean') fail(400, 'invalid_completion', 'Completed must be true or false.');
      return mutate(identity, (state, timestamp) => {
        state.lessonVersions[topic.id] ||= {};
        if (state.lessonVersions[topic.id][topic.version]?.completed === body.completed) return false;
        state.lessonVersions[topic.id][topic.version] = {version: topic.version, completed: body.completed,
          completedAt: body.completed ? timestamp : null, updatedAt: timestamp};
      });
    }
    if (method === 'PUT' && path === '/api/progress/resume') {
      const body = parseBody(request, ['topicId', 'version']);
      if (typeof body.topicId !== 'string') fail(400, 'invalid_lesson_id', 'A lesson identifier is required.');
      const topic = availableTopic(body.topicId);
      checkVersion(body.version, topic.version);
      return mutate(identity, (state, timestamp) => { state.resume = {topicId: topic.id, version: topic.version, visitedAt: timestamp}; });
    }
    if (method === 'POST' && path === '/api/progress/attempts') {
      return submitAttempt(identity, parseBody(request, ['attemptId', 'quizId', 'version', 'answers']));
    }
    if (method === 'GET' && path === '/api/progress/attempts') {
      const query = request.query instanceof URLSearchParams ? request.query : new URLSearchParams(request.query || {});
      if ([...query.keys()].some(key => !['quizId', 'limit'].includes(key)) || [...new Set(query.keys())].some(key => query.getAll(key).length !== 1)) {
        fail(400, 'invalid_query', 'Only quizId and limit are supported.');
      }
      const quizId = query.get('quizId');
      if (quizId && (!quizIdPattern.test(quizId) || !own(manifest.quizzes, quizId))) fail(404, 'quiz_unavailable', 'This quiz is not available.');
      const rawLimit = query.get('limit') || '20';
      if (!/^\d{1,2}$/.test(rawLimit) || Number(rawLimit) < 1 || Number(rawLimit) > 50) fail(400, 'invalid_limit', 'Limit must be between 1 and 50.');
      const limit = Number(rawLimit), attempts = await repository.listAttempts(identity.learnerKey, quizId, limit + 1);
      return {attempts: attempts.slice(0, limit).map(attempt => attemptSummary(attempt, true)), nextCursor: null, hasMore: attempts.length > limit};
    }
    fail(404, 'not_found', 'This progress endpoint does not exist.');
  }

  return {
    async handle(request) {
      const headers = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
      try { return {status: 200, jsonBody: await dispatch(request), headers}; }
      catch (error) {
        if (error instanceof ApiError) return {status: error.status, jsonBody: {error: {code: error.code, message: error.message}}, headers};
        // Never return database diagnostics, account keys, internal partition
        // identifiers, raw provider errors, or a false saved-success response.
        return {status: 503, jsonBody: {error: {code: 'storage_unavailable', message: 'Progress could not be saved or loaded. Please retry.'}}, headers};
      }
    },
  };
}

module.exports = {createService, principalFromHeaders, initialState, MAX_BODY_BYTES, MAX_CONFLICT_RETRIES};
