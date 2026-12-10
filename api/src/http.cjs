'use strict';

const {ApiError} = require('./errors.cjs');
const {MAX_BODY_BYTES} = require('./service.cjs');

async function boundedBody(request) {
  const declared = request.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_BODY_BYTES)) {
    throw new ApiError(413, 'request_too_large', 'This request is too large.');
  }
  if (!request.body) return '';
  const reader = request.body.getReader(), chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ApiError(413, 'request_too_large', 'This request is too large.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString('utf8');
}

function createHandler(resolveService) {
  return async request => {
    const headers = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'};
    try {
      const method = request.method.toUpperCase();
      const body = ['PUT', 'POST', 'PATCH', 'DELETE'].includes(method) ? await boundedBody(request) : undefined;
      return await resolveService().handle({method, path: new URL(request.url).pathname, headers: request.headers, body, query: request.query});
    } catch (error) {
      if (error instanceof ApiError) return {status: error.status, jsonBody: {error: {code: error.code, message: error.message}}, headers};
      return {status: 503, jsonBody: {error: {code: 'storage_unavailable', message: 'Progress is temporarily unavailable. Please retry.'}}, headers};
    }
  };
}

module.exports = {createHandler, boundedBody};
