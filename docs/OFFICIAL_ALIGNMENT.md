# ISC2 pilot-outline alignment

Checked against live official sources on **2026-12-10**. This is an independent
revision course. Matching an ISC2 outline does not make the lessons official,
endorsed, complete, or sufficient to pass an examination.

## Finding

The local catalog matches the structure of the **ISC2 Artificial Intelligence
Security Pilot Exam Outline**, effective **October 26, 2026**: **6 domains,
41 objectives, and 197 topic bullets**. The domain titles, objective numbers,
objective titles, and ordered topic titles match after normalizing punctuation,
case, and whitespace. No missing or additional outline topics were found.

This verifies the catalog's alignment with the **pilot** outline. It does not
verify the depth or correctness of every lesson, and it is not a claim of
alignment with a future operational exam version.

## Credential status and naming

The [official program page][program] describes an AI security certification in
development. Its FAQ states that the final certification name, pricing, and
availability will be announced after the pilot phase if ISC2 proceeds with an
operational launch. Do not invent an acronym or present a finalized credential
name. The PDF uses a descriptive professional-role label; that is not evidence
that a final credential brand has been announced.

As reported by ISC2 at the check date:

- The pilot administration is planned from mid-December 2026 through January
  24, 2027, for selected candidates; volunteer applications have closed.
- Operational availability is expected in 2027, conditional on the pilot and
  approval process. This is not a confirmed launch date.
- The pilot is English, multiple choice, 160 items, up to three hours, and
  delivered in person at ISC2-authorized Pearson Professional Centers.
- Official training for this certification is not available during the pilot;
  the program FAQ directs candidates to the outline and suggested references.
- ISC2's existing AI learning certificates and AI Security Academy are separate
  learning offerings. They are not this forthcoming professional certification.

The [November 6 development update][development] describes a 2027
standard-setting workshop. No passing threshold is established for this
independent course by that announcement; do not describe a practice-score
threshold as an ISC2 exam passing requirement.

## Domain mapping and examination weights

The following weights come from page 3 of the official PDF and the program
page. They measure examination emphasis, **not content-production progress or
learner completion**.

| Local domain | Official domain | Pilot exam weight | Local objectives | Local topics |
| --- | --- | --- | --- | --- |
| 1 | Artificial Intelligence (AI) Concepts and Security Fundamentals | 10% | 7 | 35 |
| 2 | AI Governance, Ethics, Risk, and Compliance | 17% | 7 | 33 |
| 3 | AI Data Management, Privacy, and Model Security | 19% | 7 | 35 |
| 4 | Secure AI Architecture, Engineering, and Identity and Access Management (IAM) | 18% | 7 | 32 |
| 5 | Secure AI Operations and Incident Response (IR) | 19% | 7 | 35 |
| 6 | AI Threats, Testing, and Lifecycle Management | 17% | 6 | 27 |
| **Total** | | **100%** | **41** | **197** |

Objective identifiers such as `1.1` and `1.2` follow the official outline.
Identifiers such as `1.1.1` and `1.2.9` are this project's stable identifiers
for the ordered bullets; the official outline does not assign those third-level
numbers. A topic becoming one web lesson is also a local instructional choice.

## Modules 1.1 and 1.2

The five available lessons map to the five bullets under official objective
1.1. Inspection of their sections found the relevant subject areas present:

| Local lesson | Mapped subject | Relevant lesson treatment |
| --- | --- | --- |
| 1.1.1 | AI classification, development, and ecosystem | Separates capability, method, function, autonomy, and system boundaries |
| 1.1.2 | Machine-learning paradigms | Explains supervised, unsupervised, and reinforcement learning and their evaluation differences |
| 1.1.3 | Deep learning and evolutionary computation | Distinguishes representation learning, gradient updates, and evolutionary search |
| 1.1.4 | Neural-network architectures | Covers CNNs, recurrent networks, transformers, and architectural limitations |
| 1.1.5 | AI infrastructure | Explains compute choices, GPU/TPU roles, memory budgets, and resource constraints |

This is a subject-presence check, not an independent instructional-quality
review. The five lessons retain editorial `review` status. Their original
diagrams, worked examples, exercises, and practice questions are teaching
material; none is represented as an official examination item.

Objective 1.2 has **nine** official topic bullets. The source book provides
**eight** lesson sources; its final vector-database topic has no LaTeX source.
The web course now contains all nine lessons: eight adaptations and an original
lesson for topic 1.2.9. Its public references are linked in that lesson. Each
topic has two original SVG figures and four explained questions; a twelve-question
module review brings the concepts together. All nine units remain in editorial
`review`. Complete topic availability does not establish examination readiness.

## Module 1.3

The five web lessons follow the five ordered bullets under official objective
1.3, “Evaluate AI Limitations and Performance.” No corresponding LaTeX lessons
exist in the source book, so the instructional content is original web authorship.

| Local lesson | Mapped subject | Relevant lesson treatment |
| --- | --- | --- |
| 1.3.1 | Model reliability limitations | Distinguishes correctness, grounding, repeatability, uncertainty and authority; evaluates selective answering and fallback capacity |
| 1.3.2 | Lifecycle degradation | Separates input, concept and behavioural changes; covers label delay, feedback, attribution, monitoring and validated repairs |
| 1.3.3 | Model collapse | Explains recursive training, rare-case loss, replacement versus accumulation, lineage and independent evaluation under explicit assumptions |
| 1.3.4 | Evaluation metrics and benchmarks | Interprets classification metrics, prevalence, thresholds, calibration, slices and representative benchmark evidence |
| 1.3.5 | Operational modes | Evaluates human review and automation using authority, consequence, capacity, timing, evidence and fallback requirements |

The [source and independent-review record](MODULE_1_3_REVIEW.md) documents
primary references, claim boundaries, calculations and figure checks. The module
contains ten original SVG figures, twenty lesson questions and an eight-question
integrated review. These are independently authored teaching materials, with
editorial status `review`; neither the outline mapping nor technical deployment
establishes official examination readiness.

## Evidence and limits

The verification fetched the public program HTML and the official PDF linked
from ISC2. The PDF is served by ISC2's Sitecore CDN, reached through links on
the official program and announcement pages. Its cover gives the effective
date; its page 3 gives the domain weights and examination format.

For the detailed comparison, the program HTML's numbered objective headings
and their immediately following topic lists were extracted. The result was
41 objectives and 197 bullets. Each local objective ID, normalized title,
topic count, and ordered normalized topic title was compared against that
structure. All matched. Normalization tolerates formatting differences; it
does not establish that the lesson prose covers each subject adequately.

Retrieved PDF fingerprint:

```text
SHA-256: 880b7311ded2b0764fcc783caa8738ae0ecd59c265a99a99558a59dfcff7d643
Pages: 16
Effective date on cover: October 26, 2026
```

The reference PDF and website extracts were used for verification and are not
bundled with the course. The source-book commit for the local inventory is
`617d30a86ef0140279e8c8aa75d496b620e8434a` in `anouarjridi/ISC2IA`.

Recheck the official program page before examination advice or a course
release. When a revised or operational outline appears, compare it with this
baseline and document additions, removals, renumbering, weight changes, and
affected lessons before changing existing stable lesson IDs.

## Official sources

- [ISC2 AI security certification program and pilot FAQ][program] — current
  status, published outline, weights, exam format, and naming limitations.
- [Official pilot examination outline PDF][pdf] — effective October 26, 2026;
  16 pages.
- [ISC2 release announcement, October 26, 2026][release] — publication of the
  pilot outline and conditional transition to an operational certification.
- [ISC2 overview of the pilot domains, October 26, 2026][overview] — links to
  the official PDF and describes the scope of the intended credential.
- [ISC2 development update, November 6, 2026][development] — closed pilot
  applications, planned administration window, and standard-setting work.
- [ISC2 suggested examination references][references] — see the AI Security
  Pilot Exam section; this report did not audit every listed reference.

[program]: https://www.isc2.org/new-ai-certification
[pdf]: https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/certifications/Certs/ai/EXAMS_AI_Security_Pilot_Exam_Outline.pdf
[release]: https://www.isc2.org/Insights/2026/10/isc2-releases-ai-security-certification-pilot-exam-outline
[overview]: https://www.isc2.org/Insights/2026/10/what-will-the-isc2-ai-security-certification-cover
[development]: https://www.isc2.org/Insights/2026/11/isc2-ai-security-certification-development-next-phase
[references]: https://www.isc2.org/certifications/references#AI%20Security%20Pilot%20Exam
