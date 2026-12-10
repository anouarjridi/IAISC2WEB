'use strict';

/* Azure mode uses only the authenticated same-origin API. Preview mode is offline. */
window.CourseProgress = (() => {
  const enabled = document.querySelector('meta[name="course-runtime"]')?.content === 'azure';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const listeners = new Set(), completionStates = new Map(), quizStates = new Map();
  const signIn = '/.auth/login/aad?post_login_redirect_uri=/prototype/';
  let snapshot = null, status = 'idle', loadError = null, loadPromise = null;
  let availableTopics = [], mutationTail = Promise.resolve(), resumeTarget = null, resumeQueued = false;
  let accountChanged = false;

  function notify() {
    for (const listener of listeners) {
      if (!listener.node.isConnected) listeners.delete(listener);
      else listener.render();
    }
    renderStatus();
  }

  function watch(node, render) {
    if (!enabled || !node) return;
    for (const listener of listeners) if (!listener.node.isConnected || listener.node === node) listeners.delete(listener);
    listeners.add({node, render});
    render();
  }

  function apiError(message, code = 0) {
    const error = new Error(message);
    error.status = code;
    return error;
  }

  async function request(path, {method = 'GET', body} = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(path, {
        method, credentials: 'same-origin', cache: 'no-store', redirect: 'manual', signal: controller.signal,
        headers: body === undefined ? {'Accept':'application/json'} : {'Accept':'application/json','Content-Type':'application/json','X-Course-Request':'1'},
        ...(body === undefined ? {} : {body:JSON.stringify(body)}),
      });
      if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 302) {
        throw apiError('Your sign-in has expired. Sign in again to load and save your progress.', 401);
      }
      const json = await response.json().catch(() => null);
      if (!response.ok) throw apiError(json?.error?.message || 'The progress service could not complete this request.', response.status);
      if (!json || typeof json !== 'object') throw apiError('The progress service returned an unexpected response.');
      return json;
    } catch (error) {
      if (error.status) throw error;
      throw apiError(error.name === 'AbortError' ? 'The progress service took too long to respond. Please retry.' : 'The progress service is unavailable. Check your connection and retry.');
    } finally {clearTimeout(timer);}
  }

  function accept(value) {
    if (accountChanged) return;
    const next = value?.progress || value;
    if (next?.persisted !== true || !next.lessons || !next.quizzes || !Number.isInteger(next.revision)
        || typeof next.user?.id !== 'string' || !next.user.id.trim() || next.user.id.length > 256) {
      throw apiError('Saved progress could not be verified. Please reload your progress.');
    }
    if (snapshot && snapshot.user.id !== next.user.id) {
      accountChanged = true;
      snapshot = null;status = 'loading';loadError = null;resumeTarget = null;
      quizStates.clear();completionStates.clear();
      document.querySelector('#main').textContent = 'Reloading your learning account…';
      renderStatus();
      location.reload();
      return;
    }
    if (!snapshot || next.revision >= snapshot.revision) snapshot = next;
    status = 'ready';
    loadError = null;
    notify();
  }

  function queue(task) {
    const operation = mutationTail.then(() => {
      if (accountChanged) throw apiError('Your learning account changed. Reload the course before saving.', 401);
      return task();
    });
    mutationTail = operation.catch(() => {});
    return operation;
  }

  async function refresh() {
    if (!enabled) return;
    if (loadPromise) return loadPromise;
    status = 'loading';
    loadError = null;
    notify();
    loadPromise = (async () => {
      try {
        accept(await request('/api/progress'));
      } catch (error) {
        status = 'error';
        loadError = error;
        notify();
      } finally {loadPromise = null;}
      if (status === 'ready') void saveResume();
    })();
    return loadPromise;
  }

  function renderStatus() {
    const node = document.querySelector('#progress-status');
    if (!enabled || !node) return;
    node.hidden = false;
    node.className = `progress-status ${status === 'error' ? 'progress-status-error' : ''}`;
    if (status === 'ready') {
      node.innerHTML = `<span>Progress connected${snapshot.user?.displayName ? ` · ${escape(snapshot.user.displayName)}` : ''}</span><a href="/.auth/logout?post_logout_redirect_uri=/prototype/">Sign out</a>`;
    } else if (status === 'error') {
      node.innerHTML = `<span>${escape(loadError?.message || 'Your progress could not load.')}${snapshot ? ' Displaying your last loaded records.' : ' No progress totals are shown until your records load.'}</span>${loadError?.status === 401 ? `<a class="text-link" href="${signIn}">Sign in again</a>` : '<button type="button" class="button secondary" data-progress-retry>Retry loading progress</button>'}`;
      node.querySelector('[data-progress-retry]')?.addEventListener('click', () => void refresh());
    } else node.innerHTML = '<span>Loading your saved progress…</span>';
  }

  function completed(topic) {
    const record = snapshot?.lessons?.[topic.id];
    return Boolean(record?.completed && record.version === topic.contentVersion);
  }

  function summaryMarkup(topics) {
    if (!snapshot) return `<p class="learning-unavailable">${status === 'error' ? 'Your learning progress is unavailable.' : 'Loading your learning progress…'}</p>`;
    const available = topics.filter(topic => topic.lessonPath && ['draft','review','published'].includes(topic.webStatus));
    const count = available.filter(completed).length;
    const percentage = available.length ? Math.round(count / available.length * 1000) / 10 : 0;
    return `<div class="learning-progress-label"><strong>Your reading progress</strong><span>${available.length ? `${percentage}%` : 'Not yet available'}</span></div>${available.length ? `<div class="meter learning-meter" role="img" aria-label="Your reading progress: ${percentage} percent"><span style="width:${percentage}%"></span></div><p class="learning-progress-count">${count} of ${available.length} available lessons completed</p>` : '<p class="learning-progress-count">This part of the course has no available lessons yet.</p>'}<p class="learning-outline-count">${topics.length} topics in the full outline${status === 'error' ? ' · Last loaded records' : ''}</p>`;
  }

  function mountSummary(node, topics) {
    watch(node, () => {node.innerHTML = summaryMarkup(topics);});
  }

  function resumeLesson() {
    const target = snapshot?.resume;
    return availableTopics.find(topic => topic.id === target?.topicId && topic.contentVersion === target?.version)
      || availableTopics.find(topic => !completed(topic)) || availableTopics[0];
  }

  function mountOverview(node, topics) {
    watch(node, () => {
      const next = snapshot ? resumeLesson() : null;
      node.innerHTML = `<div class="section-heading"><h2>Your learning progress</h2>${snapshot ? '<span class="badge available">Saved to your account</span>' : ''}</div>${summaryMarkup(topics)}<p class="learning-explanation">Mark each lesson complete when you finish reading. Quiz scores are recorded separately.</p>${next ? `<a class="button" href="#/topic/${encodeURIComponent(next.id)}">Continue learning <span aria-hidden="true">→</span></a><p class="resume-label">${escape(next.id)} · ${escape(next.title)}</p>` : ''}`;
    });
  }

  function errorMarkup(error, retryLabel) {
    if (!error) return '';
    return `<div class="save-error" role="alert"><p>${escape(error.message)}</p>${error.status === 401 ? `<a class="text-link" href="${signIn}">Sign in again</a>` : error.status === 409 ? '<button class="button secondary" type="button" data-reload-course>Reload the course</button>' : retryLabel ? `<button class="button secondary" type="button" data-save-retry>${escape(retryLabel)}</button>` : ''}</div>`;
  }

  function handleAuthFailure(error) {
    if (error.status === 401) {status = 'error';loadError = error;notify();}
  }

  function mountCompletion(node, topic, version) {
    if (!enabled) return;
    const key = `${topic.id}@${version}`;
    if (!completionStates.has(key)) completionStates.set(key, {busy:false,error:null,desired:null});
    const operation = completionStates.get(key);
    async function save(desired) {
      if (operation.busy || status !== 'ready') return;
      operation.busy = true;operation.error = null;operation.desired = desired;notify();
      try {
        await queue(async () => accept(await request(`/api/progress/lessons/${encodeURIComponent(topic.id)}`, {method:'PUT',body:{version,completed:desired}})));
        operation.desired = null;
      } catch (error) {operation.error = error;handleAuthFailure(error);}
      finally {operation.busy = false;notify();}
    }
    watch(node, () => {
      const isComplete = completed(topic);
      node.innerHTML = `<h2>Finish this lesson</h2><p>${isComplete ? 'Completed and saved. You can return to this lesson at any time.' : 'When you finish reading, mark this lesson complete to update your progress.'}</p><button class="button${isComplete ? ' secondary' : ''}" type="button" data-completion-toggle ${operation.busy || status !== 'ready' ? 'disabled' : ''}>${operation.busy ? 'Saving completion…' : isComplete ? 'Mark as not completed' : 'Mark as completed'}</button>${operation.error ? errorMarkup(operation.error, operation.desired === null ? '' : 'Retry saving completion') : ''}`;
      node.querySelector('[data-completion-toggle]')?.addEventListener('click', () => void save(!isComplete));
      node.querySelector('[data-save-retry]')?.addEventListener('click', () => void save(operation.desired));
      node.querySelector('[data-reload-course]')?.addEventListener('click', () => location.reload());
    });
  }

  async function saveResume() {
    if (!enabled || status !== 'ready' || !resumeTarget || resumeQueued) return;
    resumeQueued = true;
    let target;
    try {
      await queue(async () => {
        target = resumeTarget;
        if (!target || (snapshot?.resume?.topicId === target.topicId && snapshot.resume.version === target.version)) return;
        accept(await request('/api/progress/resume', {method:'PUT',body:target}));
      });
      if (resumeTarget === target) resumeTarget = null;
    } catch (error) {
      handleAuthFailure(error);
      const node = document.querySelector('#resume-save-status');
      if (node) {
        node.innerHTML = errorMarkup(apiError('Your place in the course has not been saved. ' + error.message, error.status), 'Retry saving your place');
        node.querySelector('[data-save-retry]')?.addEventListener('click', () => {node.innerHTML = '';void saveResume();});
        node.querySelector('[data-reload-course]')?.addEventListener('click', () => location.reload());
      }
    } finally {
      resumeQueued = false;
      if (resumeTarget && resumeTarget !== target && status === 'ready') void saveResume();
    }
  }

  function visit(topic, version) {
    if (!enabled) return;
    resumeTarget = {topicId:topic.id,version};
    void saveResume();
  }

  function dateLabel(value) {
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? '' : date.toLocaleString(undefined, {dateStyle:'medium',timeStyle:'short'});
  }

  function scoreLabel(attempt) {
    return attempt ? `${attempt.score}/${attempt.total} · ${attempt.percent}%` : '—';
  }

  function quizVersionLabel(attemptVersion, currentVersion) {
    if (!Number.isSafeInteger(attemptVersion) || attemptVersion < 1) return 'Quiz version unavailable';
    const status = attemptVersion === currentVersion ? 'Current version'
      : attemptVersion < currentVersion ? 'Previous version' : 'Other version';
    return `Quiz version ${attemptVersion} · ${status}`;
  }

  function savedQuizMarkup(quizId, version, history) {
    const summary = snapshot?.quizzes?.[quizId];
    const current = summary?.version === version ? summary : null;
    return `<section class="saved-quiz-summary" data-quiz-summary="${escape(quizId)}" aria-label="Saved quiz results"><h3>Your saved results</h3><p>Quiz version ${escape(version)} · scores shown for this version only.</p>${!snapshot ? '<p>Saved results are unavailable until your progress loads.</p>' : current ? `<div class="saved-score-grid"><p><strong>Latest score</strong><span>${scoreLabel(current.latest)}</span></p><p><strong>Best score</strong><span>${scoreLabel(current.best)}</span></p><p><strong>Saved attempts</strong><span>${current.attemptCount}</span></p></div>` : '<p>No saved attempts for this quiz version yet.</p>'}<button class="text-button" type="button" data-view-history ${status !== 'ready' || history.busy ? 'disabled' : ''}>${history.busy ? 'Loading saved attempts…' : 'View saved attempts'}</button><div data-quiz-history="${escape(quizId)}">${history.error ? errorMarkup(history.error, '') : history.attempts ? history.attempts.length ? `<ol class="attempt-history">${history.attempts.map(attempt => `<li><strong>${scoreLabel(attempt)}</strong><span>${escape(dateLabel(attempt.submittedAt))} · ${escape(quizVersionLabel(attempt.version, version))}</span></li>`).join('')}</ol><p>Showing the most recent ${history.attempts.length} saved attempts across all quiz versions.</p>` : '<p>No saved attempts yet.</p>' : ''}</div></section>`;
  }

  function validateResult(result, questions, version) {
    return result?.persisted === true && result.version === version && Number.isInteger(result.score) && result.score >= 0
      && result.total === questions.length && result.score <= result.total && Number.isFinite(result.percent)
      && Array.isArray(result.answers) && result.answers.length === questions.length && Array.isArray(result.feedback)
      && questions.every((question, index) => {
        const feedback = result.feedback.find(item => item.questionId === question.id) || result.feedback[index];
        return feedback && Number.isInteger(feedback.correctIndex) && feedback.correctIndex >= 0 && feedback.correctIndex < question.options.length;
      });
  }

  function serverQuizMarkup(questions, state) {
    const result = state.result, answers = result?.answers || state.pending?.answers;
    const locked = Boolean(result || state.pending || state.busy);
    return `<p>${questions.length} original practice questions. Submitted answers are scored and saved to your account.</p>${result ? `<div class="quiz-score" role="status" tabindex="-1"><strong>Practice score: ${result.score}/${result.total} · ${result.percent}%</strong><p>Saved to your account. Quiz scores are separate from reading completion.</p></div>` : ''}${state.error ? errorMarkup(state.error, state.pending ? 'Retry saving this attempt' : '') : ''}<form id="quiz-form">${questions.map((question,index) => {
      const feedback = result?.feedback.find(item => item.questionId === question.id) || result?.feedback[index];
      return `<fieldset${locked ? ' disabled' : ''}><legend>${index+1}. ${escape(question.prompt)}</legend>${question.options.map((option,optionIndex) => `<label class="answer"><input type="radio" name="q${index}" value="${optionIndex}" required${answers?.[index] === optionIndex ? ' checked' : ''}><span>${escape(option)}</span></label>`).join('')}${feedback ? `<div class="feedback${feedback.correct ? '' : ' incorrect'}"><strong>${feedback.correct ? 'Correct.' : 'Not quite.'}</strong> ${escape(feedback.explanation)}<p><strong>Correct answer:</strong> ${escape(question.options[feedback.correctIndex])}</p>${Array.isArray(feedback.optionExplanations) ? `<details><summary>Why each option is correct or incorrect</summary><ul>${question.options.map((option,optionIndex) => `<li><strong>${escape(option)}</strong>${optionIndex === feedback.correctIndex ? ' — correct' : ''}: ${escape(feedback.optionExplanations[optionIndex] || '')}</li>`).join('')}</ul></details>` : ''}</div>` : ''}</fieldset>`;
    }).join('')}<div class="quiz-actions">${result ? '<button class="button secondary" type="button" id="retry-quiz">Try again</button>' : `<button class="button" type="submit" ${locked || status !== 'ready' ? 'disabled' : ''}>${state.busy ? 'Saving your attempt…' : 'Check my answers'}</button>`}<span>Practice only · no official exam pass threshold</span></div></form>`;
  }

  function mountQuiz(node, questions, key) {
    const at = key.lastIndexOf('@'), quizId = key.slice(0,at), version = Number(key.slice(at+1));
    if (!quizStates.has(key)) quizStates.set(key, {pending:null,result:null,error:null,busy:false,history:{busy:false,attempts:null,error:null}});
    const state = quizStates.get(key);
    let answersDraft = null;
    const heading = '<div class="eyebrow">Put your understanding into practice</div><h2>Check your understanding</h2>';
    function drawQuiz() {
      if (!node.isConnected) return;
      const currentAnswers = node.querySelector('#quiz-form') && !state.pending && !state.result
        ? questions.map((_, index) => node.querySelector(`input[name="q${index}"]:checked`)?.value ?? null) : answersDraft;
      node.querySelector('[data-quiz-form-area]').innerHTML = serverQuizMarkup(questions,state);
      if (currentAnswers && !state.pending && !state.result) currentAnswers.forEach((value,index) => {
        if (value !== null) node.querySelector(`input[name="q${index}"][value="${value}"]`)?.setAttribute('checked','');
      });
      node.querySelector('#quiz-form').addEventListener('submit', event => {
        event.preventDefault();
        if (state.busy || state.pending || status !== 'ready' || !event.currentTarget.reportValidity()) return;
        const form = new FormData(event.currentTarget);
        const answers = questions.map((_,index) => Number(form.get(`q${index}`)));
        if (answers.some((answer,index) => !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.length)) return;
        state.pending = {attemptId:crypto.randomUUID(),quizId,version,answers};
        answersDraft = null;
        void save();
      });
      node.querySelector('#retry-quiz')?.addEventListener('click', () => {
        state.result = null;state.pending = null;state.error = null;answersDraft = null;
        node.querySelectorAll('#quiz-form input:checked').forEach(input => {input.checked = false;});
        drawQuiz();
        node.querySelector('input')?.focus();
      });
      node.querySelector('[data-save-retry]')?.addEventListener('click', () => void save());
      node.querySelector('[data-reload-course]')?.addEventListener('click', () => location.reload());
    }
    async function save() {
      if (state.busy || !state.pending || status !== 'ready') return;
      state.busy = true;state.error = null;drawQuiz();
      try {
        await queue(async () => {
          const result = await request('/api/progress/attempts', {method:'POST',body:state.pending});
          if (!validateResult(result, questions, version) || result.attemptId !== state.pending.attemptId || result.quizId !== quizId) {
            throw apiError('The saved result could not be verified. Retry this attempt to recover its result.');
          }
          state.result = result;state.pending = null;state.history.attempts = null;
          try {accept(await request('/api/progress'));}
          catch (error) {loadError = error;status = 'error';notify();}
        });
      } catch (error) {state.error = error;handleAuthFailure(error);}
      finally {
        state.busy = false;drawQuiz();
        if (node.isConnected) {node.querySelector('.quiz-score')?.focus({preventScroll:true});renderSaved();}
      }
    }
    async function history() {
      if (state.history.busy || status !== 'ready') return;
      state.history.busy = true;state.history.error = null;renderSaved();
      try {
        const data = await request(`/api/progress/attempts?quizId=${encodeURIComponent(quizId)}&limit=20`);
        if (!Array.isArray(data.attempts)) throw apiError('Saved attempts could not be loaded.');
        state.history.attempts = data.attempts;
      } catch (error) {state.history.error = error;handleAuthFailure(error);}
      finally {state.history.busy = false;renderSaved();}
    }
    function renderSaved() {
      if (!node.isConnected) return;
      node.querySelector('[data-quiz-saved-area]').innerHTML = savedQuizMarkup(quizId,version,state.history);
      node.querySelector('[data-view-history]')?.addEventListener('click', () => void history());
      node.querySelector('[data-quiz-saved-area] [data-reload-course]')?.addEventListener('click', () => location.reload());
    }
    node.innerHTML = `${heading}<div data-quiz-form-area></div><div data-quiz-saved-area></div>`;
    drawQuiz();
    watch(node, () => {
      const submit = node.querySelector('#quiz-form button[type="submit"]');
      if (submit) submit.disabled = Boolean(state.pending || state.busy || status !== 'ready');
      renderSaved();
    });
  }

  function initialize(topics) {
    if (!enabled) return;
    availableTopics = topics.filter(topic => topic.lessonPath && ['draft','review','published'].includes(topic.webStatus));
    const notice = document.querySelector('.preview-notice');
    if (notice) notice.innerHTML = '<span class="preview-tag">ORGANIZATION COURSE</span><span>Your reading progress and quiz results are saved to your account.</span>';
    const label = document.querySelector('.private-label');
    if (label) label.textContent = 'Microsoft Entra organization access';
    window.addEventListener('focus', () => {if (status === 'ready') void refresh();});
    return refresh();
  }

  return {enabled, initialize, refresh, mountSummary, mountOverview, mountCompletion, mountQuiz, visit};
})();
