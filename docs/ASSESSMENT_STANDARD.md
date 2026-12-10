# Advanced assessment standard

Confirmed with the course owner on 2026-12-10: English quizzes should demand
the depth of judgment associated with advanced CCSP/CISSP preparation. This is
an authoring target for original AI-security practice, not a measured equivalence
to either examination. Difficulty must come from reasoning about the facts,
not obscure trivia, confusing wording or missing assumptions.

## Question design

- Assess a named lesson objective. Lesson checks apply the concepts just
  taught; module reviews integrate several concepts from that module.
- Give the learner a role, a decision, relevant evidence and constraints.
  State the objective that makes one answer best. Supply any unfamiliar
  technical assumptions needed to solve the problem.
- Require application, analysis or evaluation: choose the correct enforcement
  boundary, prioritize a response, distinguish evidence from inference, or
  evaluate a trade-off. A scenario followed by a definition question is still
  a recall question.
- Use BEST, FIRST, MOST appropriate or MOST strongly supported when the task
  actually calls for ranking alternatives. FIRST requires an explicit current
  state; it must not depend on an unstated incident or approval process.
- Provide four credible options at comparable levels of detail. Distractors
  should represent useful controls applied at the wrong boundary, actions taken
  in the wrong order, incomplete evidence or an approach that violates a stated
  constraint. Do not rely on nonsensical choices or absolute words as clues.
- Do not teach an automatic shortcut such as “choose policy first” or “human
  review is always safest.” The role, urgency and evidence must determine the
  decision. Explanations must not add decisive facts missing from the stem.
- Keep option length and structure comparable. The correct answer must not
  consistently be the longest, the only comprehensive answer or the only one
  written in professional language. Vary answer positions without a mechanical
  sequence or a predictable one-of-each pattern within every lesson.
- Use calculations only where the lesson supports them. State units, reserved
  capacity and simplifications; require interpretation of the result, not only
  arithmetic. Independently recompute the key.
- Keep enough context to resolve the decision, without padding the stem merely
  to make it look like a difficult exam item.

## Explanations and independent review

Every item needs a correct-answer explanation and one rationale per option.
Explain the deciding facts, why the strongest competing option is less suitable
in this scenario, and any relevant condition under which that option could
become appropriate. Feedback should teach a transferable decision principle.

Before release, a second reader must try to defend the strongest alternative.
Resolve any ambiguity by correcting the facts, options or key. Review topical
coverage, accuracy, repeated scenarios, answer-position patterns, length cues
and dependence on material that the learner has not been taught. Record the
review and fixes; schema validation cannot establish question quality.

Question wording and rationales are original. Do not copy proprietary exam banks
or recalled live examination questions. A score on these short practice sets is
not a CISSP/CCSP scaled score, a predicted exam result or an official pass mark.
Do not introduce a pass threshold without a separate course decision.

## Versions and progress

Reading completion and assessment results are separate. A quiz-only revision
increments the lesson's `quiz.version` or the module quiz's `version`; it does
not change the lesson's `version` or catalog `contentVersion`. Legacy lessons
without `quiz.version` use the lesson version as their assessment version.

Keep previous attempts in history with their assessment version. Current
latest/best scores belong only to the current quiz version. Do not erase a
learner's reading completion or present an older quiz score as a result on the
new questions. Rebuild and deploy the server manifest and browser content from
the same release; the API rejects stale-version submissions.

## Difficulty calibration

The initial label is an editorial judgment. As learners use the course,
review first-attempt accuracy, which distractors they choose, and any reported
ambiguity. Separate first attempts from practice retries. Very low accuracy
can reveal a defective item or a gap in teaching, not necessarily a good hard
question. Do not claim psychometric calibration from a small personal study set.

Future modules follow this standard. Editorial review status remains separate
from technical deployment and from observed learner performance.
