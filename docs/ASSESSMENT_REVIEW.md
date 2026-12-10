# Advanced assessment revision — 2026-12-10

Release: `2026-12-10.2`. Scope: the existing 76 questions in modules 1.1 and
1.2. Lesson text, figures, lesson versions and catalog topic versions stay
unchanged. All sixteen assessments move to version 2. Editorial status remains
`review`; deployment and editorial publication are separate.

The course owner requested very difficult questions comparable in reasoning
demand to CCSP/CISSP preparation. These are original AI-security practice items,
not official or recalled examination questions. This review establishes an
authoring judgment, not empirical difficulty calibration or exam-pass prediction.
See [the continuing assessment standard](ASSESSMENT_STANDARD.md).

## Review method

Authors read the corresponding lessons before rewriting their questions. A
separate agent reviewed every assigned question against the lesson material,
attempting to defend the strongest alternative and checking the stated facts,
key, rationales, calculation assumptions and option cues. The lead also sampled
cross-module questions and inspected the assessment-version implementation.

## Findings and disposition

Independent review covered **all 76 questions**: module 1.1's 28, lessons
1.2.1–1.2.5's 20, lessons 1.2.6–1.2.9's 16, and module 1.2's 12. Reviewers
re-read the corrected items. No correctness or ambiguity blockers remain.

| Finding | Correction and verification |
| --- | --- |
| Several alternatives were too easy to eliminate | Replaced model-refusal versus access-control choices with current authorization, stale snapshots, wrong scopes and wrong subjects; replaced generic hardware claims with measured concurrent capacity and reserve constraints. |
| Some questions closely repeated worked examples | Changed the decision facts: causal decoding at the end of a future-contaminated window, two-stage convolution/pooling, older versus current incident evidence, and pending operations whose safe replay cannot establish completion. |
| A tool-action question did not state the relevant authority | Specified inspection-only session delegation despite the caller's broader administrator role; the executor must enforce that session scope. |
| An extraction alternative could plausibly recover missing facts | Clarified the available evidence, then revised the scenario to assess preserved provenance and correlation between transformed representations. |
| Module questions overlapped lesson checks | Added distinct cases on trusted postfilter candidate coverage, exact product identity versus vector relevance, and an assembler dropping an exception after successful retrieval. |
| A vector-search review was simple threshold matching | Replaced it with a traced diagnosis separating approximate-neighbour recall from loss of required context during assembly. |
| A normalization question repeated the lesson story | Used three explicit consumer contracts: original signed bytes, a case-folded directory alias and an exact case-sensitive artifact tag. Each alternative violates a different contract. |

Reviewers independently recomputed the learning-signal comparisons, convolution
and pooling sizes, accelerator capacity, cosine ranking, NER recall, low-rank
adapter parameter count, context allocations, cumulative retry budgets and
filtered-neighbour recall. Examples include 1,212 convolution parameters and
1,728 pooled activations; 131,072 adapter entries; 89.1% identifier recall;
cosine values 0.6 and approximately 0.949; and recall@5 of 4/5 = 0.80.

Answer-position and option-length scans found no systematic longest-answer cue
or universal one-of-each pattern within lessons. These scans supplement the
substantive review; they do not establish difficulty by themselves. Foundational
lesson checks and integrated module cases still vary in challenge.

## Progress compatibility

Reading continues to use lesson version 1. Lesson `quiz.version` and module
quiz `version` are 2. Existing attempts remain stored under version 1 and are
labelled as previous attempts; latest/best summaries apply to version 2 only.
There is no database migration or deletion of learner records.

API and browser regressions cover unchanged reading completion, retained old
attempts, separate current summaries, legacy version fallback, and stale-version
submission handling. Technical and live-release results are recorded in
`PROJECT_STATUS.md` and `deploy/production.json`.

## Remaining validation

Learner first-attempt results and feedback are needed to calibrate difficulty.
Short sets necessarily vary in challenge; no official scaled score or passing
threshold is inferred from practice percentages. Future modules must use the
same authoring and independent-review process.
