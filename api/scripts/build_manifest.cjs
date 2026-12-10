#!/usr/bin/env node
'use strict';

// Build the authoritative API scoring manifest from reviewed repository content.
// No lesson HTML, learner records, or deployment credentials belong in this file.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const REPO_ROOT = path.resolve(__dirname, '../..');
const STATES = new Set(['planned', 'draft', 'review', 'published']);
const AVAILABLE_STATES = new Set(['draft', 'review', 'published']);
const DEFAULT_COURSE_VERSION = '2026-12-10.1';

function requireValue(condition, message) {
  if (!condition) throw new Error(`Invalid course manifest source: ${message}`);
}

function text(value, label) {
  requireValue(typeof value === 'string' && value.trim().length > 0, `${label} must be a nonempty string`);
  return value;
}

function positiveVersion(value, label) {
  requireValue(Number.isSafeInteger(value) && value > 0, `${label} must be a positive integer`);
  return value;
}

function checkPath(root, relative, category) {
  requireValue(typeof relative === 'string' && !path.isAbsolute(relative), 'content path must be relative');
  requireValue(!relative.includes('\\'), 'content paths must use forward slashes');
  const segments = relative.split('/');
  requireValue(segments.every(segment => segment && segment !== '.' && segment !== '..'), 'content path cannot traverse directories');
  requireValue(segments[0] === 'content' && segments[1] === category && segments.length >= 3,
    `path must be inside content/${category}`);
  requireValue(relative.endsWith('.json'), 'content asset must be JSON');
  const filename = path.resolve(root, relative);
  const expected = path.join(root, 'content', category) + path.sep;
  requireValue(filename.startsWith(expected), `path escapes content/${category}`);
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    requireValue(!fs.lstatSync(current).isSymbolicLink(), `symbolic links are not allowed: ${relative}`);
  }
  const stat = fs.statSync(filename);
  requireValue(stat.isFile() && stat.size <= 5 * 1024 * 1024, `invalid or oversized JSON asset: ${relative}`);
  return filename;
}

function readContent(root, relative, category) {
  return JSON.parse(fs.readFileSync(checkPath(root, relative, category), 'utf8'));
}

function questions(source, label, allQuestionIds) {
  requireValue(Array.isArray(source) && source.length > 0 && source.length <= 128,
    `${label} must contain 1–128 questions`);
  return source.map((question, index) => {
    requireValue(question && typeof question === 'object' && !Array.isArray(question), `${label} question ${index} must be an object`);
    const id = text(question.id, `${label} question ID`);
    requireValue(/^[A-Za-z0-9._:-]{1,120}$/.test(id), `${label} question ID has unsupported characters`);
    requireValue(!allQuestionIds.has(id), `duplicate question ID ${id}`);
    allQuestionIds.add(id);
    requireValue(Array.isArray(question.options) && question.options.length >= 2 && question.options.length <= 20,
      `${id} must have 2–20 options`);
    const options = question.options.map(option => text(option, `${id} option`));
    requireValue(new Set(options).size === options.length, `${id} contains duplicate options`);
    requireValue(Number.isSafeInteger(question.correctIndex) && question.correctIndex >= 0 &&
      question.correctIndex < options.length, `${id} answer index is invalid`);
    requireValue(Array.isArray(question.optionExplanations) && question.optionExplanations.length === options.length,
      `${id} needs one rationale per option`);
    return {
      id,
      prompt: text(question.prompt, `${id} prompt`),
      options,
      correctIndex: question.correctIndex,
      explanation: text(question.explanation, `${id} explanation`),
      optionExplanations: question.optionExplanations.map(value => text(value, `${id} option rationale`)),
    };
  });
}

function buildManifest(root = REPO_ROOT) {
  root = path.resolve(root);
  requireValue(fs.statSync(root).isDirectory() && !fs.lstatSync(root).isSymbolicLink(), 'repository root must be a real directory');
  const catalogPath = path.join(root, 'content/catalog.json');
  requireValue(!fs.lstatSync(path.join(root, 'content')).isSymbolicLink() &&
    !fs.lstatSync(catalogPath).isSymbolicLink(), 'catalog path cannot use symbolic links');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  requireValue(catalog.schemaVersion === 1, 'unsupported catalog schemaVersion');
  const courseVersion = catalog.courseVersion === undefined ? DEFAULT_COURSE_VERSION : catalog.courseVersion;
  requireValue(typeof courseVersion === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(courseVersion), 'invalid courseVersion');
  requireValue(Array.isArray(catalog.domains) && catalog.domains.length > 0, 'catalog needs domains');
  const manifest = {courseVersion, topics: {}, quizzes: {}};
  const domainIds = new Set(), objectiveIds = new Set(), topicIds = new Set(), questionIds = new Set();
  for (const domain of catalog.domains) {
    requireValue(domain && typeof domain.id === 'string' && /^[1-9]\d*$/.test(domain.id), 'invalid domain ID');
    requireValue(!domainIds.has(domain.id), `duplicate domain ID ${domain.id}`);
    domainIds.add(domain.id);
    text(domain.title, `${domain.id} title`);
    requireValue(Array.isArray(domain.objectives), `${domain.id} objectives must be an array`);
    for (const objective of domain.objectives) {
      requireValue(objective && typeof objective.id === 'string' &&
        new RegExp(`^${domain.id}\\.[1-9]\\d*$`).test(objective.id), 'invalid objective ID or parent');
      requireValue(!objectiveIds.has(objective.id), `duplicate objective ID ${objective.id}`);
      objectiveIds.add(objective.id);
      text(objective.title, `${objective.id} title`);
      requireValue(Array.isArray(objective.topics), `${objective.id} topics must be an array`);
      for (const topic of objective.topics) {
        requireValue(topic && typeof topic.id === 'string' && /^\d+\.\d+\.[1-9]\d*$/.test(topic.id) &&
          topic.id.startsWith(objective.id + '.'), 'invalid topic ID or parent');
        requireValue(!topicIds.has(topic.id), `duplicate topic ID ${topic.id}`);
        topicIds.add(topic.id);
        text(topic.title, `${topic.id} title`);
        positiveVersion(topic.contentVersion, `${topic.id} contentVersion`);
        requireValue(STATES.has(topic.webStatus) && STATES.has(topic.quizStatus), `${topic.id} has an invalid editorial state`);
        if (!topic.lessonPath) {
          requireValue(topic.webStatus === 'planned' && topic.quizStatus === 'planned', `${topic.id} is marked available without content`);
          continue;
        }
        requireValue(AVAILABLE_STATES.has(topic.webStatus) && AVAILABLE_STATES.has(topic.quizStatus),
          `${topic.id} has a lesson path but is not available`);
        const lesson = readContent(root, topic.lessonPath, 'lessons');
        requireValue(lesson.id === topic.id && lesson.title === topic.title, `${topic.id} lesson identity/title does not match the catalog`);
        const version = positiveVersion(lesson.version, `${topic.id} lesson version`);
        requireValue(version === topic.contentVersion, `${topic.id} lesson/catalog version mismatch`);
        manifest.topics[topic.id] = {id: topic.id, title: topic.title, version, domainId: domain.id, objectiveId: objective.id};
        const quizId = 'lesson:' + topic.id;
        requireValue(!Object.hasOwn(manifest.quizzes, quizId), `duplicate quiz ID ${quizId}`);
        const quizVersion = positiveVersion(lesson.quiz?.version ?? version, `${topic.id} lesson quiz version`);
        manifest.quizzes[quizId] = {id: quizId, version: quizVersion, topicId: topic.id, objectiveId: objective.id,
          questions: questions(lesson.quiz?.questions, quizId, questionIds)};
      }
      if (objective.quizPath) {
        requireValue(AVAILABLE_STATES.has(objective.quizStatus), `${objective.id} module quiz is not available`);
        const quiz = readContent(root, objective.quizPath, 'quizzes');
        requireValue(quiz.id === objective.id, `${objective.id} module quiz identity mismatch`);
        text(quiz.title, `${objective.id} module quiz title`);
        const quizId = 'module:' + objective.id;
        requireValue(!Object.hasOwn(manifest.quizzes, quizId), `duplicate quiz ID ${quizId}`);
        manifest.quizzes[quizId] = {id: quizId, version: positiveVersion(quiz.version, `${objective.id} module quiz version`),
          objectiveId: objective.id, questions: questions(quiz.questions, quizId, questionIds)};
      } else {
        requireValue(objective.quizStatus === undefined || objective.quizStatus === 'planned',
          `${objective.id} module quiz is marked available without content`);
      }
    }
  }
  return manifest;
}

if (require.main === module) {
  const manifest = buildManifest();
  const output = path.join(REPO_ROOT, 'api/content-manifest.json');
  fs.mkdirSync(path.dirname(output), {recursive: true});
  fs.writeFileSync(output, JSON.stringify(manifest, null, 2) + '\n');
  const quizzes = Object.values(manifest.quizzes);
  assert.ok(quizzes.every(quiz => quiz.questions.length > 0));
  console.log(JSON.stringify({courseVersion: manifest.courseVersion, topics: Object.keys(manifest.topics).length,
    quizzes: quizzes.length, questions: quizzes.reduce((sum, quiz) => sum + quiz.questions.length, 0)}));
}

module.exports = {buildManifest};
