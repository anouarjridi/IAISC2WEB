# Module 1.3 — sources and independent review

Checked: **2026-12-10**. Scope: the five lessons under “Evaluate AI Limitations
and Performance,” their ten original figures, twenty lesson questions and the
eight-question module review. This record distinguishes source verification,
instructional review and technical release checks. It does not establish
official ISC2 endorsement or measured examination difficulty.

## Verified primary references

The following public sources returned HTTP 200 and their relevant content was
read. Dates identify the publication or first submission, not the access date.
The scikit-learn stable pages identified themselves as version 1.10.0 when
checked. No external figures or substantial source text were copied into the
course; lesson explanations, examples and diagrams are original.

| Source | Relevant support and limits |
| --- | --- |
| [NIST AI 100-1, Artificial Intelligence Risk Management Framework (AI RMF 1.0)](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf), January 2023 | Lifecycle monitoring, contextual validity/reliability, uncertainty and performance assessment. Appendix B notes data/model/concept drift; Appendix C distinguishes human–AI configurations, explicitly allows contexts without human oversight, and warns that interaction can amplify biases. It is a risk-management framework, not a universal model-validation threshold. |
| [NIST AI 600-1, Artificial Intelligence Risk Management Framework: Generative Artificial Intelligence Profile](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf), July 2024 | Section 2.2 describes confabulation, including invented citations and reasoning; section 2.6 discusses homogenization and model collapse; section 2.7 covers automation bias and algorithmic aversion. These descriptions do not make a confident answer correct or a human approval automatically effective. |
| [Sculley et al., Hidden Technical Debt in Machine Learning Systems](https://papers.nips.cc/paper/2015/file/86df7dcfd896fcaf2674f757a2463eba-Paper.pdf), 2015 | Sections 4 and 7 discuss feedback loops, changes in the external world and monitoring. The system can change behavior through data dependencies and surrounding components even when a particular model artifact is unchanged. |
| [Ovadia et al., Can You Trust Your Model’s Uncertainty? Evaluating Predictive Uncertainty Under Dataset Shift](https://arxiv.org/abs/1906.02530), first submitted 6 June 2019 | The checked abstract reports evaluation of accuracy and calibration under dataset shift, and limits of conventional post-hoc calibration in the studied tasks. It does not establish that one uncertainty method works under every shift. |
| [Guo et al., On Calibration of Modern Neural Networks](https://arxiv.org/abs/1706.04599), first submitted 14 June 2017 | The checked abstract distinguishes confidence calibration from predictive accuracy and reports temperature-scaling results on studied classification datasets. These results do not turn an LLM’s verbal confidence into a calibrated probability. |
| [OpenAI Cookbook, Reproducible outputs with the seed parameter](https://developers.openai.com/cookbook/examples/reproducible_outputs_with_the_seed_parameter), 6 November 2023 | A provider-specific example explicitly describes seed-based reproducibility as best effort, not guaranteed, and identifies backend configuration changes as relevant. This dated example supports the conceptual distinction between repeatability and correctness; it is not a promise of feature availability for every current model. |
| [Shumailov et al., AI models collapse when trained on recursively generated data](https://www.nature.com/articles/s41586-024-07566-y), 24 July 2024 | The current full article describes recursive training, loss of distribution tails and later degeneration in specified theoretical and experimental settings. It distinguishes finite-generation experiments from asymptotic claims. Rates and outcomes depend on the protocol; the lesson must not generalize this to every use of synthetic data. |
| [Author Correction to the Shumailov et al. article](https://www.nature.com/articles/s41586-025-08905-3), 21 March 2025 | The correction changes a parameter statement in “Theoretical intuition” from αᵢ = γᵢ = 0 to βᵢ = γᵢ = 0. The current article is amended. The introductory lesson does not reproduce this theorem notation. |
| [Gerstgrasser et al., Is Model Collapse Inevitable? Breaking the Curse of Recursion by Accumulating Real and Synthetic Data](https://arxiv.org/abs/2404.01413), first submitted 1 April 2024 | The checked abstract contrasts replacement of original data with accumulation of successive generated data alongside original real data, reporting avoidance of collapse in the studied settings and a bound in its stated linear-model analysis. Retention and accumulation are evidence-relevant design choices, not a universal safety guarantee. |
| [scikit-learn, Metrics and scoring: quantifying the quality of predictions](https://scikit-learn.org/stable/modules/model_evaluation.html) | Definitions and interpretation of confusion-matrix measures, precision/recall/F measures, ROC and precision–recall evaluation. A task’s release criteria still need its own population, costs, operating point and constraints. |
| [scikit-learn, Probability calibration](https://scikit-learn.org/stable/modules/calibration.html) | Reliability diagrams and the meaning of calibrated probabilities. The guide explicitly notes that Brier/log losses jointly reflect calibration, discrimination and uncertainty; a lower score alone does not isolate a calibration improvement. |

The earlier preprint [The Curse of Recursion: Training on Generated Data Makes
Models Forget](https://arxiv.org/abs/2305.17493), first submitted 27 May 2023,
was also retrieved. Its title differs from the later Nature article, so those
titles should not be interchanged in citations.

For formal concept-drift terminology, the publisher-deposited title, authors,
March 2014 date and abstract of [Gama et al., A survey on concept drift
adaptation](https://doi.org/10.1145/2523813) were verified through
[Crossref](https://api.crossref.org/works/10.1145/2523813). The abstract describes
changes in the relationship between input data and target variables over time.
Direct ACM HTML/PDF requests returned 403; the full paper was **not** reviewed.
A candidate Google monitoring URL returned 404 and is not used as a course
reference.

## Instructional and figure review

An independent agent read **all five complete lesson bodies**, including their
examples, exercises, summaries and reference descriptions. All ten SVGs were
rendered with Chromium/Playwright at their native view-box sizes and visually
inspected for readable labels, correct relationships, clipping and consistency
with the text. The reviewer also checked text bounds against each SVG view box.
Renders are local review artifacts under `test-results/module13-review/`.

| Finding | Verified correction |
| --- | --- |
| The initial uncertainty example could classify missing measurements categorically as aleatoric uncertainty | Lesson 1.3.1 now defines variability conditional on specified observations and distinguishes limitations of knowledge/modeling; adding observations can change what remains ambiguous. |
| A queue example could imply that backlog grows indefinitely despite expiration | Lesson 1.3.5 distinguishes the two-per-minute service deficit from queue growth before expirations/rejections; a stable queue can still leave requests unserved. |
| A drift response figure could imply switching to safe mode for every detected change | Figure 1.3.2-2 now states “Safe mode when required,” consistent with the body’s impact-dependent response. |
| A collapse figure described a missing pattern as becoming evidence | Figure 1.3.3-1 now states that omissions and distortions can propagate into later training data. |
| Two decision labels intersected connector lines, and a title exceeded its card width | Figure 1.3.5-2 labels were moved/split and its central title shortened to “Bounded automation.” The corrected render was inspected again. |
| Internal source-book and tool-verification notes appeared in learner prose | These details were removed from the lessons; source availability stays in the catalog and access/verification limits stay in this record. |

The reviewer independently recomputed the relevant teaching examples:

- Selective answering: 70/100 coverage and 7/70 = 10% conditional error.
- The drift example: within-group false-positive rates of 1% and 10%, with
  aggregate rates changing from 19/1,000 = 1.9% to 91/1,000 = 9.1% as the
  observed group mix changes. The example does not infer malicious-case recall.
- Rare-case sampling: `(1 − 0.002)^500 = 0.367511…`. With independent conditional
  retention and a fixed raw-draw budget, the effective probability is `p × r`;
  `1 − (1 − 0.001 × 0.5)^2000 = 0.632212…`.
- Classification matrix: precision 90/288 = 31.25%, recall 90/100 = 90%,
  false-positive rate 198/9,900 = 2%, accuracy 9,792/10,000 = 97.92%, and
  F1 = 180/388 ≈ 46.4%.
- Workload planning: 180 expected true alerts plus 198 expected false alerts
  gives 378 reviews and approximately 47.6% precision; the period average does
  not establish a deadline guarantee. Four reviewers at two reviews per minute
  provide at most eight reviews per minute against ten arriving requests.
- The final case-matching addition in lesson 1.3.4 correctly separates shared
  cases from differently selected coverage and unobserved downstream outcomes.
  Its associated question uses a feasible partition of 800 jointly answered
  cases, 150 answered only by B and 50 answered by neither system.

Source qualifications, the added retention-probability explanation and corrected
figures were re-read. **No substantive teaching, calculation or visual blockers
remain.** This is an instructional review, not an experiment establishing real
system performance or a substitute for the full application/browser checks.

## Assessment review

A separate agent independently reviewed **all twenty lesson questions**, read
the corresponding five lesson bodies and rechecked the revised items. The
review challenged the strongest alternative, verified the explicit scenario
facts, independently recomputed calculations and checked transfer beyond the
worked examples. No lesson-question blockers remain.

| Assessment finding | Verified resolution |
| --- | --- |
| Plan validation could be answered through a familiar final-state shortcut | The scenario now requires checking every intermediate state, distinguishing stepwise validation from initial/final-state checks. |
| Drift diagnosis and audit alternatives were too easy to dismiss | Added trusted producer-version unit conversion and credible competing attribution/sampling approaches. |
| Collapse questions needed more demanding transfer | Added occurrence-level retention probability under a fixed raw-draw budget, lineage-aware splitting and a required exception gate. The supporting retention explanation was added to the lesson and independently checked. |
| A metrics item repeated selective-capacity reasoning | Replaced it with comparison on a jointly answered subset and explicit limits on broader inference. An initially impossible overlap was caught and corrected to 800 shared + 150 B-only + 50 neither = 1,000. A is correct on 784 shared cases; B on 792 shared plus 120 additional cases = 912/950 overall. |
| Correlated dashboard indications could imply independent evidence | The operational-mode item now requires timely independent corroboration under its stated prior authority and deadline. |

The assessment reviewer verified, among other results, the retained rare-case
probability of approximately 0.6322125; 2,094 alerts with approximately 4.5845%
precision in the specified population; conditional-error rates of 6/160 = 3.75%
and 3/120 = 2.5%; a 70% appliance subgroup despite a pooled 90%; and review
capacity of eighteen per minute against twenty-four arrivals. The final
shared-subset figures also received a separate arithmetic check by the source
reviewer.

The lead agent separately reviewed **all eight module questions** and re-read
the three revised items. No module-question blockers remain. The revisions
replaced a repeated population-mixture example with paired baseline/candidate
evidence; made study-plan alternatives distinguish independent family units,
candidate freezing and untouched data; and explicitly separated a runtime
retrieval corpus from training data in a recovery scenario.

That reviewer independently checked the paired-cohort percentages, family-level
escape calculations, zero-recall/F1 edge case, net review errors and expected
loss under changed populations. The scoped recovery item correctly requires its
current workflow gates without claiming that a passing retrieval-assisted result
proves model-collapse recovery. All **28 new questions** therefore have a
completed independent pass, with requested corrections re-reviewed. This is
editorial assessment evidence, not calibrated equivalence to CCSP/CISSP scores
or a prediction of examination success.

## Release boundary

New lessons and assessments begin at version 1. The existing modules’ reading
and quiz versions are unchanged. Editorial status remains `review`; source
verification and deployment do not change it to `published`. Observed automated
and Azure release checks belong in `PROJECT_STATUS.md` and `deploy/production.json`.
