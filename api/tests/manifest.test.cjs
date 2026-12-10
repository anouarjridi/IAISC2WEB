'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {buildManifest} = require('../scripts/build_manifest.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'course-quiz-version-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.mkdirSync(path.join(root, 'content/lessons'), {recursive: true});
  fs.mkdirSync(path.join(root, 'content/quizzes'), {recursive: true});
  const write = (file, value) => fs.writeFileSync(path.join(root, file), JSON.stringify(value));
  const question = id => ({id, prompt: 'Which control best addresses the stated risk?', options: ['First control', 'Second control'],
    correctIndex: 1, explanation: 'The second control addresses the stated risk.', optionExplanations: ['Does not address this risk.', 'Addresses this risk.']});
  const lesson = {id: '1.1.1', title: 'Security foundations', version: 1, quiz: {questions: [question('lesson-1')]}};
  const moduleQuiz = {id: '1.1', title: 'Module assessment', version: 2, questions: [question('module-1')]};
  write('content/catalog.json', {schemaVersion: 1, courseVersion: '2026-12-10.2', domains: [
    {id: '1', title: 'Domain one', objectives: [{id: '1.1', title: 'Objective one', quizStatus: 'review',
      quizPath: 'content/quizzes/1.1.json', topics: [{id: lesson.id, title: lesson.title, contentVersion: 1,
        webStatus: 'review', quizStatus: 'review', lessonPath: 'content/lessons/1.1.1.json'}]}]},
  ]});
  write('content/quizzes/1.1.json', moduleQuiz);
  const build = () => { write('content/lessons/1.1.1.json', lesson); return buildManifest(root); };
  return {lesson, moduleQuiz, write, build};
}

test('legacy lessons inherit the reading version until a quiz version is supplied', t => {
  const {lesson, build} = fixture(t);
  const legacy = build();
  assert.equal(legacy.topics['1.1.1'].version, 1);
  assert.equal(legacy.quizzes['lesson:1.1.1'].version, 1);
  lesson.quiz.version = null;
  assert.equal(build().quizzes['lesson:1.1.1'].version, 1);

  lesson.quiz.version = 2;
  const released = build();
  assert.deepEqual(released.topics, legacy.topics);
  assert.equal(released.quizzes['lesson:1.1.1'].version, 2);
  assert.equal(released.quizzes['module:1.1'].version, 2);
  assert.deepEqual(released.quizzes['lesson:1.1.1'].questions, legacy.quizzes['lesson:1.1.1'].questions);
});

test('invalid independent quiz versions are rejected without falling back to the lesson version', t => {
  const {lesson, moduleQuiz, write, build} = fixture(t);
  for (const version of [0, -1, 1.5, '2', true, Number.MAX_SAFE_INTEGER + 1]) {
    lesson.quiz.version = version;
    assert.throws(build, /lesson quiz version must be a positive integer/);
  }
  lesson.quiz.version = 2;
  moduleQuiz.version = 0;
  write('content/quizzes/1.1.json', moduleQuiz);
  assert.throws(build, /module quiz version must be a positive integer/);
  moduleQuiz.version = 2;
  write('content/quizzes/1.1.json', moduleQuiz);
  lesson.version = 2;
  assert.throws(build, /lesson\/catalog version mismatch/);
});
