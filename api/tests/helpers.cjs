'use strict';

const {ConflictError} = require('../src/errors.cjs');

const clone = value => structuredClone(value);
class MemoryRepository {
  constructor() { this.partitions = new Map(); this.etag = 0; this.writes = 0; this.conflicts = 0; this.failure = null; }
  partition(key) {
    if (!this.partitions.has(key)) this.partitions.set(key, new Map());
    return this.partitions.get(key);
  }
  async readState(key) { return clone(this.partition(key).get('progress') || null); }
  async readAttempt(key, id) { return clone(this.partition(key).get(`attempt:${id}`)?.value || null); }
  commit(key, next, etag, attempt = null) {
    if (this.failure) throw this.failure;
    if (this.conflicts > 0) { this.conflicts--; throw new ConflictError(); }
    const partition = this.partition(key), current = partition.get('progress');
    if ((current?.etag || undefined) !== etag || (attempt && partition.has(attempt.id))) throw new ConflictError();
    const version = String(++this.etag);
    if (attempt) partition.set(attempt.id, {value: clone(attempt), etag: version});
    partition.set('progress', {value: clone(next), etag: version});
    this.writes++;
  }
  async writeState(key, next, etag) { this.commit(key, next, etag); }
  async commitAttempt(key, next, etag, attempt) { this.commit(key, next, etag, attempt); }
  async listAttempts(key, quizId, limit) {
    return [...this.partition(key).values()].map(record => record.value)
      .filter(record => record.type === 'attempt' && (!quizId || record.quizId === quizId))
      .sort((a, b) => b.progressRevision - a.progressRevision).slice(0, limit).map(record => clone(record.data));
  }
}

const question = (id, correctIndex) => ({id, prompt: 'Choose the suitable control.', options: ['A', 'B', 'C'], correctIndex,
  explanation: 'Apply the control that addresses the stated risk.', optionExplanations: ['Reason A', 'Reason B', 'Reason C']});
const manifest = {courseVersion: '2026-12-10.1', topics: {
  '1.1.1': {id: '1.1.1', title: 'First lesson', version: 1, domainId: '1', objectiveId: '1.1'},
  '1.1.2': {id: '1.1.2', title: 'Second lesson', version: 1, domainId: '1', objectiveId: '1.1'},
}, quizzes: {
  'lesson:1.1.1': {id: 'lesson:1.1.1', version: 1, questions: [question('q1', 1), question('q2', 0)]},
  'module:1.1': {id: 'module:1.1', version: 1, questions: [question('q3', 2)]},
}};
const config = {tenantId: '951ccdc4-80f8-4326-886e-678171aa9cf6', siteId: '/subscriptions/test/sites/iaisc2web', origin: 'https://course.example'};
function headers(userId = 'learnerA', userDetails = 'Learner', patch = {}) {
  return {'x-ms-client-principal': Buffer.from(JSON.stringify({identityProvider: 'aad', userId, userDetails, userRoles: ['anonymous', 'authenticated']})).toString('base64'),
    origin: config.origin, 'content-type': 'application/json', 'x-course-request': '1', 'sec-fetch-site': 'same-origin', ...patch};
}

module.exports = {MemoryRepository, manifest, config, headers};
