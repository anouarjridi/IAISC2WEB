/* Live storage verification with isolated synthetic learner partitions.
 * Calls the service directly; it does not bypass or test Azure browser sign-in.
 * Credentials are supplied only in the process environment. All test rows are
 * removed from the two generated partitions in finally, including on failure.
 */
'use strict';
const assert = require('node:assert/strict');
const {randomUUID, createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {createService} = require('../api/src/service.cjs');
const {CosmosRepository} = require('../api/src/repository.cjs');
const manifest = require('../api/content-manifest.json');

(async () => {
  const required = ['COSMOS_ENDPOINT','COSMOS_KEY','COSMOS_DATABASE','COSMOS_CONTAINER','COURSE_TENANT_ID','COURSE_SITE_ID','COURSE_ORIGIN'];
  assert.ok(required.every(key => process.env[key]), 'Live storage test configuration is incomplete');
  const config = {tenantId:process.env.COURSE_TENANT_ID,
    siteId:process.env.COURSE_SITE_ID + '/validation/' + randomUUID(), origin:process.env.COURSE_ORIGIN};
  const options = {endpoint:process.env.COSMOS_ENDPOINT,key:process.env.COSMOS_KEY,
    database:process.env.COSMOS_DATABASE,container:process.env.COSMOS_CONTAINER};
  const repository = new CosmosRepository(options);
  const makeService = () => createService({repository:new CosmosRepository(options),manifest,config});
  const service = createService({repository,manifest,config});
  const users = [randomUUID(),randomUUID()];
  const keys = users.map(user => createHash('sha256').update(JSON.stringify([
    config.tenantId.toLowerCase(),config.siteId.toLowerCase(),'aad',user,
  ])).digest('hex'));
  const headers = user => ({'x-ms-client-principal':Buffer.from(JSON.stringify({identityProvider:'aad',userId:user,
    userDetails:'Same synthetic learner name',userRoles:['authenticated']})).toString('base64'),
    'origin':config.origin,'content-type':'application/json','x-course-request':'1'});
  const call = (target,user,method,url,body) => target.handle({method,path:url,headers:headers(user),body});
  const ok = response => {assert.equal(response.status,200,JSON.stringify(response.jsonBody));return response.jsonBody;};
  const topicIds = Object.keys(manifest.topics).slice(0,2);
  const quizId = 'lesson:' + topicIds[0], quiz = manifest.quizzes[quizId];
  let result;
  try {
    const emptyA = ok(await call(service,users[0],'GET','/api/progress'));
    const emptyB = ok(await call(service,users[1],'GET','/api/progress'));
    assert.deepEqual(emptyA.lessons,{});assert.deepEqual(emptyB.lessons,{});
    assert.notEqual(emptyA.user.id,emptyB.user.id,'Equal display names must not alias identities');
    const completed = await Promise.all(topicIds.map(id => call(service,users[0],'PUT','/api/progress/lessons/'+id,
      {version:manifest.topics[id].version,completed:true})));
    completed.forEach(ok);
    const first = ok(await call(service,users[0],'GET','/api/progress'));
    for (const id of topicIds) assert.equal(first.lessons[id].completed,true);
    const again = ok(await call(service,users[0],'PUT','/api/progress/lessons/'+topicIds[0],
      {version:manifest.topics[topicIds[0]].version,completed:true}));
    assert.equal(again.lessons[topicIds[0]].completedAt,first.lessons[topicIds[0]].completedAt);
    assert.equal(again.revision,first.revision,'Repeated completion should not create another write');
    const attempt = {attemptId:randomUUID(),quizId,version:quiz.version,
      answers:quiz.questions.map(q=>q.correctIndex)};
    const duplicates = await Promise.all(Array.from({length:3},()=>call(service,users[0],'POST','/api/progress/attempts',attempt)));
    const grade = ok(duplicates[0]);duplicates.forEach(r=>assert.deepEqual(ok(r),grade));
    assert.equal(grade.score,quiz.questions.length);
    const changed = {...attempt,answers:attempt.answers.map((answer,i)=>(answer+1)%quiz.questions[i].options.length)};
    assert.equal((await call(service,users[0],'POST','/api/progress/attempts',changed)).status,409);
    const nextAttempt = {...changed,attemptId:randomUUID()};
    assert.equal(ok(await call(service,users[0],'POST','/api/progress/attempts',nextAttempt)).score,0);
    ok(await call(service,users[0],'PUT','/api/progress/resume',{topicId:topicIds[1],version:manifest.topics[topicIds[1]].version}));
    const newProcessService = makeService();
    const restored = ok(await call(newProcessService,users[0],'GET','/api/progress'));
    assert.equal(restored.quizzes[quizId].attemptCount,2);
    assert.equal(restored.quizzes[quizId].latest.score,0);
    assert.equal(restored.quizzes[quizId].best.score,quiz.questions.length);
    assert.equal(restored.resume.topicId,topicIds[1]);
    for (const id of topicIds) assert.equal(restored.lessons[id].completed,true);
    const history = ok(await newProcessService.handle({method:'GET',path:'/api/progress/attempts',
      headers:headers(users[0]),query:{quizId,limit:'20'}}));
    assert.equal(history.attempts.length,2);
    const isolated = ok(await call(newProcessService,users[1],'GET','/api/progress'));
    assert.deepEqual(isolated.lessons,{});assert.deepEqual(isolated.quizzes,{});assert.equal(isolated.resume,null);
    assert.equal((await call(service,users[0],'PUT','/api/progress/lessons/'+topicIds[0],
      {version:1,completed:true,userId:users[1]})).status,400);
    const records = await repository.container.items.query({query:'SELECT c.id FROM c WHERE c.learnerKey = @key',
      parameters:[{name:'@key',value:keys[0]}]}, {partitionKey:keys[0]}).fetchAll();
    assert.equal(records.resources.length,3,'Expected one state and two immutable attempts');
    result = {passed:true,storage:'Live Cosmos DB serverless',syntheticLearners:2,
      concurrentCompletion:true,idempotentAttempts:true,serverScoring:true,latestAndBest:true,
      history:true,independentClientRestore:true,identityIsolation:true};
  } finally {
    for (const key of keys) {
      const {resources} = await repository.container.items.query({query:'SELECT c.id FROM c WHERE c.learnerKey = @key',
        parameters:[{name:'@key',value:key}]},{partitionKey:key}).fetchAll();
      for (const row of resources) await repository.container.item(row.id,key).delete();
      const check = await repository.container.items.query({query:'SELECT VALUE COUNT(1) FROM c WHERE c.learnerKey = @key',
        parameters:[{name:'@key',value:key}]},{partitionKey:key}).fetchAll();
      assert.equal(check.resources[0],0,'Synthetic records were not fully removed');
    }
  }
  result.syntheticRecordsRemoved = true;
  const output = path.join(__dirname,'../test-results/cosmos-live-checks.json');
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
})().catch(error=>{
  const message = String(error.message || 'Live storage test failed');
  console.error(JSON.stringify({passed:false,name:error.name,code:error.code,
    message:process.env.COSMOS_KEY ? message.replaceAll(process.env.COSMOS_KEY,'[REDACTED]') : message}));
  process.exitCode=1;
});
