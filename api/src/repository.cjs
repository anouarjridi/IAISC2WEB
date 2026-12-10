'use strict';

const {CosmosClient} = require('@azure/cosmos');
const {ConflictError} = require('./errors.cjs');

function status(error) {
  // The SDK may wrap an HTTP failure in Error.cause without copying its code.
  const seen = new Set();
  for (let depth = 0; error && depth < 8 && !seen.has(error); depth++, error = error.cause) {
    seen.add(error);
    const code = Number(error.code || error.statusCode);
    if (Number.isInteger(code) && code >= 100 && code <= 599) return code;
  }
  return undefined;
}
const clean = resource => Object.fromEntries(Object.entries(resource).filter(([key]) => !key.startsWith('_')));

class CosmosRepository {
  constructor({endpoint, key, database, container, client}) {
    if (!database || !container || (!client && (!endpoint || !key))) throw new Error('Cosmos configuration is incomplete.');
    this.client = client || new CosmosClient({endpoint, key});
    this.container = this.client.database(database).container(container);
  }

  async _read(id, learnerKey) {
    try {
      const {resource, etag} = await this.container.item(id, learnerKey).read();
      return resource ? {value: clean(resource), etag: etag || resource._etag} : null;
    } catch (error) {
      if (status(error) === 404) return null;
      throw error;
    }
  }

  readState(learnerKey) { return this._read('progress', learnerKey); }

  async readAttempt(learnerKey, attemptId) {
    const record = await this._read(`attempt:${attemptId}`, learnerKey);
    return record?.value || null;
  }

  async _batch(operations, learnerKey) {
    try {
      // items.batch is transactional within one partition. Per-operation
      // ifMatch is supported by @azure/cosmos 4.10.3's ReplaceOperationInput.
      const result = await this.container.items.batch(operations, learnerKey);
      const codes = [result.code, ...(result.result || []).map(item => item.statusCode)].filter(Boolean);
      if (codes.some(code => code === 409 || code === 412)) throw new ConflictError();
      if (!result.result || result.result.length !== operations.length || codes.some(code => code < 200 || code >= 300)) {
        throw new Error('Database transaction did not commit.');
      }
    } catch (error) {
      if (error instanceof ConflictError || [409, 412].includes(status(error))) throw new ConflictError();
      throw error;
    }
  }

  _stateOperation(value, etag) {
    return etag ? {operationType: 'Replace', id: 'progress', ifMatch: etag, resourceBody: value}
      : {operationType: 'Create', resourceBody: value};
  }

  writeState(learnerKey, value, etag) {
    return this._batch([this._stateOperation(value, etag)], learnerKey);
  }

  commitAttempt(learnerKey, value, etag, attempt) {
    return this._batch([
      {operationType: 'Create', resourceBody: attempt},
      this._stateOperation(value, etag),
    ], learnerKey);
  }

  async listAttempts(learnerKey, quizId, limit) {
    const parameters = [{name: '@key', value: learnerKey}, {name: '@limit', value: limit}];
    if (quizId) parameters.push({name: '@quizId', value: quizId});
    const query = {
      query: `SELECT TOP @limit c.data FROM c WHERE c.type = 'attempt' AND c.learnerKey = @key${quizId ? ' AND c.quizId = @quizId' : ''} ORDER BY c.progressRevision DESC`,
      parameters,
    };
    const {resources} = await this.container.items.query(query, {partitionKey: learnerKey, maxItemCount: limit}).fetchAll();
    return resources.map(row => row.data);
  }
}

module.exports = {CosmosRepository};
