# Lesson authoring contract

Confirmed with the course owner: the project is both a revision tool and an
evolving English web course. Pedagogical content is the priority. Each topic
should explain concepts thoroughly and use diagrams and figures where they
improve understanding, rather than filling the page with decoration.

## Standard lesson structure

1. Stable topic ID, title, version, and prerequisites.
2. Learning objectives and key English terminology.
3. Detailed explanation, separating similar concepts and assumptions.
4. Diagrams for architecture, data flow, processes, attacks, or controls.
5. Figures such as explanatory illustrations, graphs, or annotated screenshots.
6. Comparison tables where distinctions are easier to scan side by side.
7. A worked security scenario, using cloud or Kubernetes when appropriate.
8. A practical exercise when it serves the objective and is safe to reproduce.
9. Common misconceptions and scenario-analysis traps.
10. Revision summary and recall checklist.
11. Original advanced scenario questions, with explanations after submission.

Follow the [advanced assessment standard](ASSESSMENT_STANDARD.md). Quiz
difficulty should come from evidence, competing priorities and the choice of
the best action under stated constraints. All options must be plausible, and
the explanation must address each one. Independent review must challenge the
strongest competing answer before release.

Use the content needed by the topic; not every lesson requires every kind of
visual. Lesson duration remains unconfirmed. Do not invent estimated timings
or claim that a prototype excerpt is the full lesson.

## Diagrams and figures

- Keep editable source beside the lesson (for example Mermaid or SVG).
- Number each visual with a stable topic-qualified identifier, such as
  `Figure 1.2.3-1`, and provide a title and meaningful caption.
- Refer to the figure in the explanatory text and state what the learner
  should notice.
- Provide text alternatives, adequate contrast, and a readable mobile layout.
- Cite the source and respect its license when using external material.
- Redact credentials and personal information from screenshots.
- Distinguish a conceptual illustration from an observed measurement or a
  screenshot of a real configuration.
- Do not copy proprietary ISC2 course screens, illustrations, or exam banks.

## Review and publication

Track each lesson and knowledge check as planned → draft → review → published.
A published course unit requires reviewed text, checked diagrams/figures,
working navigation, accessible rendering, and an approved knowledge check.
Keep production answer keys on the server. Production quizzes are graded by
the authenticated API and their results are saved; the local static preview
uses temporary in-memory scores. Version quiz revisions independently from
reading content so a harder assessment does not reset completed lessons.

After changes, update the affected topic in `content/catalog.json`, regenerate
the editorial report, and record actual checks in `PROJECT_STATUS.md`.
Source availability, published course coverage, learner completion, and quiz
mastery remain separate metrics.
