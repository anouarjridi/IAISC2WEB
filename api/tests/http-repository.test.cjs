'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHandler, boundedBody} = require('../src/http.cjs');
const {CosmosRepository} = require('../src/repository.cjs');
const {ConflictError} = require('../src/errors.cjs');

test('HTTP adapter limits chunked bodies without Content-Length and cancels reading', async () => {
  let cancelled = false;
  const body = new ReadableStream({pull(controller) { controller.enqueue(new Uint8Array(4096)); }, cancel() { cancelled = true; }});
  await assert.rejects(() => boundedBody({headers: new Headers(), body}), error => error.status === 413);
  assert.equal(cancelled, true);
});

test('HTTP adapter preserves method/path/query and bounded UTF-8 body', async () => {
  const request = new Request('https://course.example/api/progress/lessons/1.1.1', {
    method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({version: 1, completed: true}),
  });
  let seen;
  const handler = createHandler(() => ({handle: async value => { seen = value; return {status: 200, jsonBody: {saved: true}}; }}));
  const response = await handler(request);
  assert.equal(response.status, 200); assert.equal(seen.path, '/api/progress/lessons/1.1.1');
  assert.deepEqual(JSON.parse(seen.body), {version: 1, completed: true});
});

test('HTTP adapter rejects oversized declared bodies before touching the stream', async () => {
  let calls = 0;
  const handler = createHandler(() => { calls++; throw new Error('not reached'); });
  const response = await handler({method: 'POST', headers: new Headers({'Content-Length': '99999'})});
  assert.equal(response.status, 413); assert.equal(calls, 0);
});

function repositoryWithBatch(batch) {
  return new CosmosRepository({database: 'course', container: 'progress', client: {
    database: () => ({container: () => ({items: {batch}})}),
  }});
}

test('Cosmos transaction uses conditional Replace and atomic attempt Create', async () => {
  let seen;
  const repository = repositoryWithBatch(async (operations, key) => { seen = {operations, key}; return {code: 200, result: [{statusCode: 201}, {statusCode: 200}]}; });
  await repository.commitAttempt('partition-a', {id: 'progress', learnerKey: 'partition-a'}, 'etag-1', {id: 'attempt:1', learnerKey: 'partition-a'});
  assert.equal(seen.key, 'partition-a'); assert.equal(seen.operations[0].operationType, 'Create');
  assert.equal(seen.operations[1].operationType, 'Replace'); assert.equal(seen.operations[1].ifMatch, 'etag-1');
});

test('Cosmos per-operation rollback and wrapped HTTP conflicts are retriable', async () => {
  for (const batch of [
    async () => ({code: 207, result: [{statusCode: 424}, {statusCode: 412}]}),
    async () => { throw new Error('SDK wrapper', {cause: {code: 409}}); },
    async () => { throw new Error('SDK wrapper', {cause: new Error('nested', {cause: {statusCode: 412}})}); },
  ]) {
    const repository = repositoryWithBatch(batch);
    await assert.rejects(() => repository.writeState('a', {id: 'progress', learnerKey: 'a'}, 'etag'), ConflictError);
  }
});

test('Cosmos non-conflict failures and incomplete batch responses never count as a commit', async () => {
  for (const batch of [async () => ({code: 200}), async () => ({code: 403, result: [{statusCode: 403}]}),
    async () => { throw new Error('network failed'); }]) {
    await assert.rejects(() => repositoryWithBatch(batch).writeState('a', {id: 'progress', learnerKey: 'a'}));
  }
});
