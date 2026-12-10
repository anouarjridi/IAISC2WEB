'use strict';

const main = document.querySelector('#main');
const navigation = document.querySelector('#navigation');
const menuButton = document.querySelector('.menu-toggle');
const learning = window.CourseProgress;
let domains = [];
let officialOutline = null;
let allTopics = [];
let routeVersion = 0;
const contentCache = new Map();
const quizAttempts = new Map();
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const percent = (part, total) => total ? Math.round(part / total * 1000) / 10 : 0;
const topicsOf = domain => domain.objectives.flatMap(objective => objective.topics);
const sourceCount = topics => topics.filter(topic => topic.sourceAvailable).length;
const hasLesson = topic => Boolean(topic.lessonPath) && ['draft', 'review', 'published'].includes(topic.webStatus);
const availableCount = topics => topics.filter(hasLesson).length;
const publishedCount = topics => topics.filter(topic => topic.webStatus === 'published').length;
const shortTitles = ['AI foundations', 'Governance & risk', 'Data & model security', 'Architecture & identity', 'Operations & response', 'Threats & lifecycle'];

function sourceBadge(topic) {
  if (hasLesson(topic)) return `<span class="badge ${topic.webStatus === 'published' ? 'available' : 'sample'}">${topic.webStatus === 'published' ? 'Published lesson' : 'Available for review'}</span>`;
  return topic.sourceAvailable ? '<span class="badge available">Source lesson available</span>' : '<span class="badge">Outline only</span>';
}

function breadcrumb(items) {
  return `<nav class="breadcrumb" aria-label="Breadcrumb">${[{ title: 'Overview', href: '#/overview' }, ...items].map((item, index) => `${index ? '<span aria-hidden="true">/</span>' : ''}${item.href ? `<a href="${item.href}">${escapeHTML(item.title)}</a>` : `<span aria-current="page">${escapeHTML(item.title)}</span>`}`).join('')}</nav>`;
}

function coverage(topics) {
  const available = availableCount(topics), source = sourceCount(topics);
  return `<div class="coverage"><div class="coverage-label"><span>Web lessons available</span><span>${available}/${topics.length} · ${percent(available, topics.length)}%</span></div><div class="meter" role="img" aria-label="Web lessons available: ${percent(available, topics.length)} percent"><span style="width:${percent(available, topics.length)}%"></span></div><div class="coverage-label source-coverage"><span>Source content coverage</span><span>${source}/${topics.length} · ${percent(source, topics.length)}%</span></div><div class="meter source-meter" role="img" aria-label="Source content coverage: ${percent(source, topics.length)} percent"><span style="width:${percent(source, topics.length)}%"></span></div></div>`;
}

function domainCard(domain, index) {
  const topics = topicsOf(domain);
  return `<a class="domain-card" href="#/domain/${encodeURIComponent(domain.id)}"><div class="card-top"><span class="domain-icon">${String(index + 1).padStart(2, '0')}</span><span class="badge">${availableCount(topics) ? 'Lessons available for review' : sourceCount(topics) ? 'Writing in progress' : 'Planned'}</span></div><h3>${escapeHTML(domain.title)}</h3><p>${domain.objectives.length} objectives · ${topics.length} topics</p>${learning.enabled ? `<div class="learning-card-progress" data-progress-scope="domain:${escapeHTML(domain.id)}"></div>` : ''}${coverage(topics)}<div class="card-bottom"><span>Web lessons: ${publishedCount(topics)}/${topics.length} published</span><b>Explore domain <span aria-hidden="true">→</span></b></div></a>`;
}

function overview() {
  const objectiveCount = domains.reduce((sum, domain) => sum + domain.objectives.length, 0);
  const available = availableCount(allTopics), published = publishedCount(allTopics);
  const firstLesson = allTopics.find(hasLesson);
  main.innerHTML = `<section class="hero"><div><div class="eyebrow">A structured path to AI security</div><h1>Build understanding.<br>Put it into practice.</h1><p class="lede">Explore your learning path, work through practical scenarios, and check your understanding one topic at a time.</p><a class="button" href="${firstLesson ? `#/topic/${encodeURIComponent(firstLesson.id)}` : '#/curriculum'}">${firstLesson ? 'Start learning' : 'Explore the course'} <span aria-hidden="true">→</span></a></div><aside class="hero-side"><span class="small-label">YOUR LEARNING EXPERIENCE</span><h2>One place to keep growing.</h2><p>English lessons, visual explanations, practice questions, and module reviews in a single guided course.</p><a class="text-link" href="#/curriculum">Browse the full course index →</a></aside></section>${learning.enabled ? '<section class="learning-overview" data-progress-scope="course"></section>' : ''}<section class="stats" aria-label="Course development overview"><div class="stat"><strong>${domains.length}</strong><span>Learning domains</span><small>${objectiveCount} objectives in the local outline</small></div><div class="stat"><strong>${allTopics.length}</strong><span>Topics in the course plan</span><small>English content and quizzes</small></div><div class="stat"><strong>${sourceCount(allTopics)} <span>/ ${allTopics.length}</span></strong><span>Existing source lessons</span><small>${percent(sourceCount(allTopics), allTopics.length)}% source coverage</small></div><div class="stat"><strong>${available} <span>/ ${allTopics.length}</span></strong><span>Web lessons available</span><small>${published} published · ${Math.max(0, available - published)} awaiting publication</small></div></section><div class="section-heading"><h2>Your learning domains</h2><p>Choose a domain to explore its objectives.</p></div><section class="domain-grid" aria-label="Domains">${domains.map(domainCard).join('')}</section>${learning.enabled ? '<section class="info-panel"><h3>Reading and practice, tracked separately.</h3><p>Your reading completion and quiz results are saved to your account. Course availability describes how much material has been authored; it is separate from your learning progress. Lessons can be read while they await editorial publication.</p></section>' : '<section class="info-panel"><h3>Your learning progress will belong to you.</h3><p>In the planned platform, your organization’s Microsoft Entra account will keep lesson completion, quiz attempts, and domain progress in sync across devices. This preview has no signed-in learner and records no learning progress. The percentages above describe content development, not your learning. Available lessons may still be awaiting editorial review and publication.</p></section>'}`;
}

function topicRows(topics) {
  return `<ul class="topics">${topics.map(topic => `<li class="topic-row"><a href="#/topic/${encodeURIComponent(topic.id)}"><span class="topic-title"><strong>${escapeHTML(topic.id)}</strong><span>${escapeHTML(topic.title)}</span></span>${sourceBadge(topic)}</a></li>`).join('')}</ul>`;
}

function objectiveCard(objective, shownTopics = null) {
  return `<section class="objective-card"><div class="objective-header"><span class="objective-id">${escapeHTML(objective.id)}</span><div><h3><a href="#/objective/${encodeURIComponent(objective.id)}">${escapeHTML(objective.title)}</a></h3><p>${objective.topics.length} topics · ${availableCount(objective.topics)} web lessons available · ${publishedCount(objective.topics)} published</p></div></div>${learning.enabled ? `<div class="learning-card-progress" data-progress-scope="objective:${escapeHTML(objective.id)}"></div>` : ''}${coverage(objective.topics)}${shownTopics ? topicRows(shownTopics) : ''}</section>`;
}

function curriculum() {
  main.innerHTML = `${breadcrumb([{ title: 'Course index' }])}<div class="eyebrow">The complete learning path</div><h1>Course index</h1><p class="lede">${officialOutline ? `Mapped to the ISC2 pilot outline effective ${escapeHTML(officialOutline.effectiveDate)}. This independent course uses original lessons and practice questions.` : 'Six domains. One connected learning journey. Official exam alignment has not yet been verified.'}</p><div class="search-wrap"><label for="topic-search">Find a topic by title or identifier</label><input id="topic-search" type="search" placeholder="Try: prompt injection, governance, 1.2.3…" autocomplete="off"><p id="search-count" class="search-result-count" aria-live="polite"></p></div><div id="curriculum-results" class="objective-list"></div>`;
  const renderResults = query => {
    const filter = query.trim().toLowerCase();
    const results = domains.flatMap(domain => domain.objectives.map(objective => ({ objective, matched: objective.topics.filter(topic => `${topic.id} ${topic.title} ${objective.title} ${domain.title}`.toLowerCase().includes(filter)) }))).filter(result => result.matched.length);
    const count = results.reduce((sum, result) => sum + result.matched.length, 0);
    document.querySelector('#curriculum-results').innerHTML = results.length ? results.map(result => objectiveCard(result.objective, result.matched)).join('') : '<div class="empty-state"><h2>No matching topics</h2><p>Try a different search term or a topic identifier such as 1.2.3.</p></div>';
    document.querySelector('#search-count').textContent = `${count} of ${allTopics.length} topics shown`;
    bindLearningProgress();
  };
  document.querySelector('#topic-search').addEventListener('input', event => renderResults(event.target.value));
  renderResults('');
}

function domainPage(domain) {
  main.innerHTML = `${breadcrumb([{ title: `Domain ${domain.id}` }])}<div class="eyebrow">Domain ${escapeHTML(domain.id)}</div><h1>${escapeHTML(domain.title)}</h1><p class="lede">${domain.objectives.length} objectives · ${topicsOf(domain).length} topics. Follow the objectives in order or revisit the areas you want to strengthen.</p>${domain.pilotExamWeightPercent != null ? `<p class="review-note">Pilot exam weight: <strong>${escapeHTML(domain.pilotExamWeightPercent)}%</strong> · examination emphasis, separate from the content availability below.</p>` : ''}${learning.enabled ? `<section class="learning-overview" data-progress-scope="domain:${escapeHTML(domain.id)}"></section>` : ''}<div class="info-panel"><h3>Content development, at a glance</h3>${coverage(topicsOf(domain))}<p class="coverage-note">Available web lessons can be read now; publication and learner completion are separate.${learning.enabled ? '' : ' Synchronized learner progress is not connected.'}</p></div><div class="section-heading"><h2>Learning objectives</h2><a class="text-link" href="#/curriculum">Full course index →</a></div><div class="objective-list">${domain.objectives.map(objective => objectiveCard(objective)).join('')}</div>`;
}

function objectivePage(domain, objective) {
  main.innerHTML = `${breadcrumb([{ title: `Domain ${domain.id}`, href: `#/domain/${encodeURIComponent(domain.id)}` }, { title: `Objective ${objective.id}` }])}<div class="eyebrow">Objective ${escapeHTML(objective.id)}</div><h1>${escapeHTML(objective.title)}</h1><p class="lede">${objective.topics.length} topics to develop your understanding, with practical knowledge checks as lessons become available.</p>${learning.enabled ? `<section class="learning-overview" data-progress-scope="objective:${escapeHTML(objective.id)}"></section>` : ''}<section class="objective-card">${coverage(objective.topics)}${topicRows(objective.topics)}</section><div class="info-panel"><h3>Review what you have learned</h3>${objective.quizPath ? `<p>Bring this module’s concepts together with original scenario questions. ${learning.enabled ? 'Your scores and attempts are saved separately from reading completion.' : 'Your practice score is temporary and does not update learner progress.'}</p><a class="button secondary module-quiz-link" href="#/quiz/${encodeURIComponent(objective.id)}">Take the module ${escapeHTML(objective.id)} review →</a>` : '<p>An objective-level quiz is planned. It has not been authored yet. Quiz completion and scores will be tracked separately from content coverage.</p>'}</div>`;
}

async function loadContent(path) {
  if (!/^content\/(lessons|quizzes)\/[\w.-]+\.json$/.test(path || '')) throw new Error('Invalid content path');
  if (contentCache.has(path)) return contentCache.get(path);
  const response = await fetch(`../${path}`);
  if (!response.ok) throw new Error(`Content request returned ${response.status}`);
  const content = await response.json();
  contentCache.set(path, content);
  return content;
}

function validateQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length || questions.some(question => !question.prompt || !Array.isArray(question.options) || question.options.length < 2 || (!learning.enabled && (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex >= question.options.length)))) throw new Error('Invalid question data');
}

function quizMarkup(questions, attempt) {
  const submitted = Array.isArray(attempt);
  const correct = submitted ? questions.filter((question, index) => attempt[index] === question.correctIndex).length : 0;
  return `<p>${questions.length} original practice questions. Your score is temporary; it is not saved or synchronized.</p>${submitted ? `<div class="quiz-score" role="status" tabindex="-1"><strong>Practice score: ${correct}/${questions.length} · ${Math.round(correct / questions.length * 100)}%</strong><p>Review the explanations, then try again. This score does not update any learner progress.</p></div>` : ''}<form id="quiz-form">${questions.map((question, index) => `<fieldset${submitted ? ' disabled' : ''}><legend>${index + 1}. ${escapeHTML(question.prompt)}</legend>${question.options.map((option, optionIndex) => `<label class="answer"><input type="radio" name="q${index}" value="${optionIndex}" required${submitted && attempt[index] === optionIndex ? ' checked' : ''}><span>${escapeHTML(option)}</span></label>`).join('')}${submitted ? `<div class="feedback${attempt[index] === question.correctIndex ? '' : ' incorrect'}"><strong>${attempt[index] === question.correctIndex ? 'Correct.' : 'Not quite.'}</strong> ${escapeHTML(question.explanation)}<p><strong>Correct answer:</strong> ${escapeHTML(question.options[question.correctIndex])}</p>${Array.isArray(question.optionExplanations) ? `<details><summary>Why each option is correct or incorrect</summary><ul>${question.options.map((option, optionIndex) => `<li><strong>${escapeHTML(option)}</strong>${optionIndex === question.correctIndex ? ' — correct' : ''}: ${escapeHTML(question.optionExplanations[optionIndex] || '')}</li>`).join('')}</ul></details>` : ''}</div>` : ''}</fieldset>`).join('')}<div class="quiz-actions">${submitted ? '<button class="button secondary" type="button" id="retry-quiz">Try again</button>' : '<button class="button" type="submit">Check my answers <span aria-hidden="true">→</span></button>'}<span>Practice only · no official exam pass threshold</span></div></form>`;
}

function mountQuiz(container, questions, key) {
  validateQuestions(questions);
  if (learning.enabled) return learning.mountQuiz(container, questions, key);
  const draw = () => {
    container.innerHTML = `<div class="eyebrow">Put your understanding into practice</div><h2>Check your understanding</h2>${quizMarkup(questions, quizAttempts.get(key))}`;
    container.querySelector('#quiz-form').addEventListener('submit', event => {
      event.preventDefault();
      if (!event.currentTarget.reportValidity()) return;
      const data = new FormData(event.currentTarget);
      const answers = questions.map((_, index) => Number(data.get(`q${index}`)));
      if (answers.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.length)) return;
      quizAttempts.set(key, answers);
      draw();
      container.querySelector('.quiz-score').focus();
    });
    container.querySelector('#retry-quiz')?.addEventListener('click', () => {
      quizAttempts.delete(key);
      draw();
      container.querySelector('input').focus();
    });
  };
  draw();
}

function topicNavigation(topic, objective) {
  const index = allTopics.findIndex(item => item.id === topic.id), previous = allTopics[index - 1], next = allTopics[index + 1];
  const lastInModule = objective.topics.at(-1)?.id === topic.id;
  return `${lastInModule && objective.quizPath ? `<section class="info-panel"><h3>Bring this module together</h3><p>Practice applying the concepts across the lessons you have just explored.</p><a class="button secondary module-quiz-link" href="#/quiz/${encodeURIComponent(objective.id)}">Take the module ${escapeHTML(objective.id)} review →</a></section>` : ''}<nav class="topic-pager" aria-label="Topic navigation">${previous ? `<a href="#/topic/${encodeURIComponent(previous.id)}"><small>← Previous topic</small>${escapeHTML(previous.id)} · ${escapeHTML(previous.title)}</a>` : '<span></span>'}${next ? `<a href="#/topic/${encodeURIComponent(next.id)}"><small>Next topic →</small>${escapeHTML(next.id)} · ${escapeHTML(next.title)}</a>` : ''}</nav>`;
}

function lessonMarkup(lesson) {
  if (!Array.isArray(lesson.sections) || !lesson.sections.length || lesson.sections.some(section => !section.id || !section.title || typeof section.html !== 'string')) throw new Error('Invalid lesson sections');
  validateQuestions(lesson.quiz?.questions);
  const sections = lesson.sections.map((section, index) => ({ ...section, anchor: `lesson-section-${index}` }));
  return `<div class="lesson-layout"><div class="lesson-body"><article class="lesson" aria-label="Lesson content"><section aria-labelledby="lesson-goal"><h2 id="lesson-goal">What you will learn</h2><ul>${(lesson.objectives || []).map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul></section>${lesson.prerequisites?.length ? `<section class="prerequisites" aria-labelledby="lesson-prerequisites"><h2 id="lesson-prerequisites">Before you begin</h2><ul>${lesson.prerequisites.map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul></section>` : ''}${sections.map(section => `<section class="lesson-section" aria-labelledby="${section.anchor}"><h2 id="${section.anchor}">${escapeHTML(section.title)}</h2>${section.html}</section>`).join('')}<section class="lesson-summary" aria-labelledby="lesson-summary"><h2 id="lesson-summary">Revision summary</h2><ul>${(lesson.summary || []).map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul></section></article>${learning.enabled ? `<section class="lesson-completion" id="lesson-completion" data-lesson-completion="${escapeHTML(lesson.id)}"></section><div id="resume-save-status"></div>` : ''}<section id="knowledge-check" class="quiz" aria-label="Lesson knowledge check"></section></div><aside class="lesson-side"><details class="lesson-toc" open><summary>In this lesson</summary><nav aria-label="In this lesson"><a href="#lesson-goal" data-scroll="lesson-goal">Learning objectives</a>${lesson.prerequisites?.length ? '<a href="#lesson-prerequisites" data-scroll="lesson-prerequisites">Before you begin</a>' : ''}${sections.map(section => `<a href="#${section.anchor}" data-scroll="${section.anchor}">${escapeHTML(section.title)}</a>`).join('')}<a href="#lesson-summary" data-scroll="lesson-summary">Revision summary</a><a href="#knowledge-check" data-scroll="knowledge-check">Knowledge check</a></nav></details><p>Original practice content. These are not official ISC2 exam questions.</p></aside></div>`;
}

function enhanceLesson() {
  main.querySelectorAll('.lesson table').forEach(table => {
    if (table.parentElement.classList.contains('table-scroll')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', table.querySelector('caption')?.textContent || 'Scrollable lesson table');
    table.before(wrapper);
    wrapper.append(table);
  });
  main.querySelectorAll('.lesson img').forEach(image => {
    image.loading = 'lazy';
    const figure = image.closest('figure');
    if (!figure) return;
    const link = document.createElement('a');
    link.className = 'figure-open';
    link.href = image.getAttribute('src');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open figure full size (new tab)';
    link.setAttribute('aria-label', `Open figure full size in a new tab: ${image.alt || 'Lesson figure'}`);
    figure.append(link);
  });
  if (matchMedia('(max-width: 1100px)').matches) main.querySelector('.lesson-toc')?.removeAttribute('open');
}

function loadFailure(container, type) {
  container.innerHTML = `<section class="error" role="alert"><h2>This ${type} could not load.</h2><p>The course index is still available. You can try this page again or return to its module.</p><button class="button secondary" type="button" id="retry-content">Try loading again</button></section>`;
  container.querySelector('#retry-content').addEventListener('click', () => renderRoute({ focus: false }));
}

async function topicPage(domain, objective, topic, version) {
  main.innerHTML = `${breadcrumb([{ title: `Domain ${domain.id}`, href: `#/domain/${encodeURIComponent(domain.id)}` }, { title: `Objective ${objective.id}`, href: `#/objective/${encodeURIComponent(objective.id)}` }, { title: topic.id }])}<div class="eyebrow">Topic ${escapeHTML(topic.id)}</div><h1>${escapeHTML(topic.title)}</h1><div class="lesson-meta">${sourceBadge(topic)}<span>${hasLesson(topic) ? 'English lesson · original figures and practice questions' : 'Web lesson not yet available'}</span></div><div id="topic-content">${hasLesson(topic) ? '<p class="loading" role="status">Loading the lesson…</p>' : `<section class="empty-state"><div class="eyebrow">On the learning roadmap</div><h2>This lesson is planned.</h2><p>${topic.sourceAvailable ? 'An English lesson already exists in the source book. It still needs web adaptation, review, and its own knowledge check before publication.' : 'The course outline includes this topic. Its lesson and knowledge check have not yet been authored.'}</p><div class="outline-steps"><span>Learning objectives</span><span>Core concepts</span><span>Security scenario</span><span>Recall checklist</span><span>Knowledge check</span></div><a class="button secondary" href="#/objective/${encodeURIComponent(objective.id)}">View this module →</a></section>`}</div>${topicNavigation(topic, objective)}`;
  if (!hasLesson(topic)) return;
  const container = document.querySelector('#topic-content');
  try {
    const lesson = await loadContent(topic.lessonPath);
    if (version !== routeVersion) return;
    if (String(lesson.id) !== topic.id) throw new Error('Lesson identity mismatch');
    container.innerHTML = lessonMarkup(lesson);
    enhanceLesson();
    if (learning.enabled) {
      learning.mountCompletion(container.querySelector('#lesson-completion'), topic, lesson.version);
      learning.visit(topic, lesson.version);
    }
    mountQuiz(container.querySelector('#knowledge-check'), lesson.quiz.questions, `lesson:${lesson.id}@${lesson.quiz.version ?? lesson.version}`);
  } catch {
    contentCache.delete(topic.lessonPath);
    if (version === routeVersion) loadFailure(container, 'lesson');
  }
}

async function moduleQuizPage(domain, objective, version) {
  main.innerHTML = `${breadcrumb([{ title: `Domain ${domain.id}`, href: `#/domain/${encodeURIComponent(domain.id)}` }, { title: `Objective ${objective.id}`, href: `#/objective/${encodeURIComponent(objective.id)}` }, { title: 'Module review' }])}<div class="eyebrow">Module ${escapeHTML(objective.id)} review</div><h1>Apply what you have learned</h1><p class="lede">${escapeHTML(objective.title)}</p><p class="review-note">This is an original practice assessment, not an official ISC2 exam. ${learning.enabled ? 'Scores and attempts are saved to your account. Reading completion is tracked separately.' : 'No saved learner progress is applied.'} No official examination pass threshold is applied.</p><div id="module-quiz-content"><p class="loading" role="status">Loading the module review…</p></div><a class="text-link" href="#/objective/${encodeURIComponent(objective.id)}">← Return to module ${escapeHTML(objective.id)}</a>`;
  const container = document.querySelector('#module-quiz-content');
  try {
    const quiz = await loadContent(objective.quizPath);
    if (version !== routeVersion) return;
    if (String(quiz.id) !== objective.id) throw new Error('Quiz identity mismatch');
    container.innerHTML = '<section class="quiz module-quiz" aria-label="Module review quiz"></section>';
    mountQuiz(container.querySelector('.quiz'), quiz.questions, `module:${quiz.id}@${quiz.version}`);
  } catch {
    contentCache.delete(objective.quizPath);
    if (version === routeVersion) loadFailure(container, 'module review');
  }
}

function bindLearningProgress() {
  if (!learning.enabled) return;
  main.querySelectorAll('[data-progress-scope]').forEach(node => {
    const [scope,id] = node.dataset.progressScope.split(':');
    if (scope === 'course') learning.mountOverview(node, allTopics);
    else if (scope === 'domain') {
      const domain = domains.find(item => item.id === id);
      if (domain) learning.mountSummary(node, topicsOf(domain));
    } else if (scope === 'objective') {
      const objective = domains.flatMap(item => item.objectives).find(item => item.id === id);
      if (objective) learning.mountSummary(node, objective.topics);
    }
  });
}

function renderRoute({ focus = true } = {}) {
  const version = ++routeVersion;
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const view = parts[0] || 'overview';
  let id;
  try { id = decodeURIComponent(parts[1] || ''); } catch { id = ''; }
  let activeDomain = null;
  if (view === 'overview') overview();
  else if (view === 'curriculum') curriculum();
  else {
    const objectiveView = view === 'objective' || view === 'quiz';
    const domain = domains.find(item => view === 'domain' ? item.id === id : item.objectives.some(objective => objectiveView ? objective.id === id : objective.topics.some(topic => topic.id === id)));
    const objective = domain?.objectives.find(item => objectiveView ? item.id === id : item.topics.some(topic => topic.id === id));
    const topic = objective?.topics.find(item => item.id === id);
    if (view === 'domain' && domain) domainPage(domain);
    else if (view === 'objective' && objective) objectivePage(domain, objective);
    else if (view === 'topic' && topic) void topicPage(domain, objective, topic, version);
    else if (view === 'quiz' && objective?.quizPath) void moduleQuizPage(domain, objective, version);
    else main.innerHTML = `${breadcrumb([{ title: 'Page not found' }])}<div class="empty-state"><h1>Page not found</h1><p>This topic or route is not in the course index.</p><a class="button" href="#/curriculum">Return to the course index</a></div>`;
    activeDomain = domain?.id;
  }
  bindLearningProgress();
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === view || link.dataset.nav === `domain-${activeDomain}`;
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  document.title = `${main.querySelector('h1')?.textContent || 'Course'} · AI Security Learning`;
  navigation.classList.remove('is-open');
  menuButton.setAttribute('aria-expanded', 'false');
  window.scrollTo(0, 0);
  if (focus) main.focus({ preventScroll: true });
}

main.addEventListener('click', event => {
  const link = event.target.closest('[data-scroll]');
  if (!link) return;
  event.preventDefault();
  const target = document.getElementById(link.dataset.scroll);
  if (target) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
});
menuButton.addEventListener('click', () => {
  const open = navigation.classList.toggle('is-open');
  menuButton.setAttribute('aria-expanded', String(open));
});
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});

async function initialize() {
  try {
    const response = await fetch('../content/catalog.json');
    if (!response.ok) throw new Error(`Catalog request returned ${response.status}`);
    const catalog = await response.json();
    officialOutline = catalog.officialAlignment === 'pilot-outline-mapped' ? catalog.officialOutline : null;
    domains = catalog.domains.map(domain => ({ ...domain, id: String(domain.id), objectives: domain.objectives.map(objective => ({ ...objective, id: String(objective.id), topics: objective.topics.map(topic => ({ ...topic, id: String(topic.id) })) })) }));
    allTopics = domains.flatMap(topicsOf);
    document.querySelector('#topic-count').textContent = allTopics.length;
    document.querySelector('#domain-navigation').innerHTML = domains.map((domain, index) => `<a class="domain-link" data-nav="domain-${escapeHTML(domain.id)}" href="#/domain/${encodeURIComponent(domain.id)}"><span class="domain-number">${String(index + 1).padStart(2, '0')}</span><span>${escapeHTML(shortTitles[index] || domain.title)}</span></a>`).join('');
    window.addEventListener('hashchange', () => renderRoute());
    renderRoute({ focus: false });
    void learning.initialize(allTopics);
  } catch {
    main.innerHTML = '<div class="error" role="alert"><h1>The course index could not load.</h1><p>Serve the repository root over HTTP, then open the /prototype/ route. The content/catalog.json file must be available.</p><button class="button secondary" id="retry-catalog" type="button">Try again</button></div>';
    document.querySelector('#retry-catalog').addEventListener('click', initialize);
  }
}
initialize();
