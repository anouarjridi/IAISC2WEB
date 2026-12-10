'use strict';

const {app} = require('@azure/functions');
const {CosmosRepository} = require('./repository.cjs');
const {createService} = require('./service.cjs');
const {createHandler} = require('./http.cjs');
const manifest = require('../content-manifest.json');

let service;
function getService() {
  if (service) return service;
  const required = ['COSMOS_ENDPOINT', 'COSMOS_KEY', 'COSMOS_DATABASE', 'COSMOS_CONTAINER',
    'COURSE_TENANT_ID', 'COURSE_SITE_ID', 'COURSE_ORIGIN'];
  if (required.some(key => !process.env[key])) throw new Error('Progress API configuration is incomplete.');
  service = createService({
    repository: new CosmosRepository({endpoint: process.env.COSMOS_ENDPOINT, key: process.env.COSMOS_KEY,
      database: process.env.COSMOS_DATABASE, container: process.env.COSMOS_CONTAINER}),
    manifest,
    config: {tenantId: process.env.COURSE_TENANT_ID, siteId: process.env.COURSE_SITE_ID, origin: process.env.COURSE_ORIGIN},
  });
  return service;
}

const handler = createHandler(getService);

// Anonymous trigger auth is safe only behind SWA's authenticated /api/* routes.
// A separately linked Function App must additionally enforce Easy Auth v2 with
// its exclusive Azure Static Web Apps provider before this code is deployed.
app.http('learnerProgress', {route: 'progress', methods: ['GET'], authLevel: 'anonymous', handler});
app.http('learnerProgressOperations', {route: 'progress/{*path}', methods: ['GET', 'PUT', 'POST'], authLevel: 'anonymous', handler});

module.exports = {handler};
