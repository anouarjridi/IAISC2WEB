#!/usr/bin/env python3
"""Validate authored assets and regenerate the English curriculum/coverage reports."""
import json
from pathlib import Path
from validate_course import validate

ROOT = Path(__file__).resolve().parents[1]
checks = validate()
catalog = json.loads((ROOT / 'content/catalog.json').read_text())
deployment_path = ROOT / 'deploy/production.json'
deployment = json.loads(deployment_path.read_text()) if deployment_path.exists() else {}
hosting = (f"Production course: {deployment['courseUrl']}" if deployment.get('deployed') else
           'The site has not been deployed.')
rows = []
outline = catalog.get('officialOutline', {})
alignment = (f"Mapped to the ISC2 pilot exam outline effective {outline['effectiveDate']}; see [alignment evidence](OFFICIAL_ALIGNMENT.md)."
             if catalog.get('officialAlignment') == 'pilot-outline-mapped' else
             'Official ISC2 certification alignment and exam weights have not been verified.')
index = ['# Course index', '', 'English course outline adapted from the existing book.',
         alignment,
         'This is an independent course project, not official ISC2 training.', '',
         f"Source: `{catalog['sourceRepository']}` at `{catalog['sourceCommit']}`.", '']


def fraction(count, total):
    return f'{count}/{total} ({count / total:.1%})' if total else '0/0 (not applicable)'


def metrics(topics):
    total = len(topics)
    source = sum(t['sourceAvailable'] for t in topics)
    available = sum(bool(t.get('lessonPath')) for t in topics)
    published = sum(t['webStatus'] == 'published' for t in topics)
    quizzes = sum(bool(t.get('lessonPath')) and t['quizStatus'] != 'planned' for t in topics)
    quiz_published = sum(t['quizStatus'] == 'published' for t in topics)
    return ' | '.join([str(total), *(fraction(c, total) for c in (source, available, published, quizzes, quiz_published))])


all_topics = []
for domain in catalog['domains']:
    topics = [t for o in domain['objectives'] for t in o['topics']]
    all_topics.extend(topics)
    rows.append(f"| **{domain['id']}. {domain['title']}** | {metrics(topics)} |")
    index += [f"## {domain['id']}. {domain['title']}", '']
    if domain.get('pilotExamWeightPercent') is not None:
        index += [f"Pilot exam weight: **{domain['pilotExamWeightPercent']}%**. This is separate from course availability and learner progress.", '']
    for objective in domain['objectives']:
        rows.append(f"| {objective['id']} {objective['title']} | {metrics(objective['topics'])} |")
        index += [f"### {objective['id']} {objective['title']}", '']
        for topic in objective['topics']:
            source = ('LaTeX source available' if topic['sourceAvailable'] else
                      'original web lesson; no LaTeX source' if topic.get('lessonPath') else 'outline only')
            available = 'available locally for review' if topic.get('lessonPath') else 'not available yet'
            index.append(f"- **{topic['id']}** — {topic['title']} ({source}; web: {topic['webStatus']}, {available}; quiz: {topic['quizStatus']})")
        if objective.get('quizPath'):
            quiz = next(q for q in checks['moduleReviews'] if q['id'] == objective['id'])
            index += ['', f"Module review: {quiz['questions']} original practice questions, available locally for review."]
        index.append('')

report = ['# Editorial progress', '',
          'Generated from `content/catalog.json`; regenerate with `python3 scripts/report_progress.py`.', '',
          'These percentages measure course production, not learner completion or official exam weights.',
          'Available web lessons have complete local content and assets. Review status means they still await editorial publication.',
          'Published columns record editorial release, not Azure hosting. ' + hosting,
          'Topic quiz coverage counts topics with authored knowledge checks, not the number of questions. Local-preview scores are temporary; the production implementation uses server-graded, saved attempts. See [storage and verification status](PROGRESS_STORAGE.md).', '',
          '| Domain / objective | Topics | Source available | Web available | Web published | Quiz available | Quiz published |',
          '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
          f'| **Total** | {metrics(all_topics)} |', *rows, '',
          '## Authored lesson checks', '',
          '| Topic | Body words | Figures | Questions |', '| --- | ---: | ---: | ---: |']
for lesson in checks['lessons']:
    report.append(f"| {lesson['id']} | {lesson['words']} | {lesson['figures']} | {lesson['questions']} |")
report += ['', '## Module reviews', '']
for quiz in checks['moduleReviews']:
    report.append(f"- Module {quiz['id']}: {quiz['questions']} original questions; local practice, awaiting publication.")
if not checks['moduleReviews']:
    report.append('No module review is available yet.')
report += ['', 'Learner percentages use acknowledged, versioned lesson-completion records and remain separate from this editorial report.',
           'Planned subjects remain clearly marked as planned and cannot count as completed learning.', '']
(ROOT / 'docs/COURSE_INDEX.md').write_text('\n'.join(index))
(ROOT / 'docs/EDITORIAL_PROGRESS.md').write_text('\n'.join(report))
print(f"Validated {len(catalog['domains'])} domains / {sum(len(d['objectives']) for d in catalog['domains'])} objectives / {len(all_topics)} topics; {len(checks['lessons'])} web lessons and {len(checks['moduleReviews'])} module reviews.")
