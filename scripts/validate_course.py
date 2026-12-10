#!/usr/bin/env python3
"""Validate authored course assets independently of the browser renderer."""
import json
import re
from html.parser import HTMLParser
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
STATES = {"planned", "draft", "review", "published"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def positive_version(value, scope):
    require(type(value) is int and 0 < value <= 9007199254740991,
            f"{scope}: version must be a positive safe integer")
    return value


def content_path(value):
    require(isinstance(value, str), "Content path must be a string")
    path = (ROOT / value).resolve()
    require(path.is_relative_to(ROOT / "content"), f"Invalid content path: {value}")
    require(path.is_file(), f"Missing content file: {value}")
    return path


class LessonHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.images, self.text, self.captions, self.ids = [], [], 0, set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        require(tag not in {"script", "iframe", "object", "embed", "form", "style"},
                f"Active markup in lesson: {tag}")
        require(not any(k.startswith("on") for k in attrs), "Inline event handler in lesson")
        for key in ("href", "src"):
            value = (attrs.get(key) or "").strip().lower()
            require(not value.startswith(("javascript:", "data:", "vbscript:")), "Unsafe URL")
        if attrs.get("id"):
            require(attrs["id"] not in self.ids, f"Duplicate HTML ID: {attrs['id']}")
            self.ids.add(attrs["id"])
        if tag == "img":
            require(bool((attrs.get("alt") or "").strip()), "Figure missing meaningful alt text")
            src = attrs.get("src", "")
            path = (ROOT / "prototype" / src).resolve()
            require(path.is_relative_to(ROOT / "content/figures") and path.is_file(),
                    f"Figure not found in content/figures: {src}")
            self.images.append(path)
        if tag == "figcaption":
            self.captions += 1
        if tag == "th":
            require(attrs.get("scope") in {"col", "row", "colgroup", "rowgroup"},
                    "Table header needs scope")

    def handle_data(self, data):
        self.text.append(data)


def validate_questions(questions, scope, minimum):
    require(isinstance(questions, list) and len(questions) >= minimum,
            f"{scope}: expected at least {minimum} questions")
    ids = set()
    for question in questions:
        qid = question.get("id")
        require(isinstance(qid, str) and qid and qid not in ids, f"{scope}: duplicate/missing quiz ID")
        ids.add(qid)
        options = question.get("options", [])
        require(len(options) >= 3 and all(isinstance(s, str) and s.strip() for s in options),
                f"{qid}: missing options")
        require(len(set(options)) == len(options), f"{qid}: duplicate answer options")
        answer = question.get("correctIndex")
        require(type(answer) is int and 0 <= answer < len(options), f"{qid}: invalid answer key")
        require(bool(question.get("prompt", "").strip()), f"{qid}: missing prompt")
        require(bool(question.get("explanation", "").strip()), f"{qid}: missing explanation")
        rationales = question.get("optionExplanations", [])
        require(len(rationales) == len(options) and all(isinstance(s, str) and s.strip() for s in rationales),
                f"{qid}: every option needs an explanation")
    return len(questions)


def validate_lesson(topic):
    lesson = json.loads(content_path(topic["lessonPath"]).read_text())
    tid = topic["id"]
    require(lesson.get("id") == tid and lesson.get("title") == topic["title"], f"{tid}: catalog mismatch")
    version = positive_version(lesson.get("version"), f"{tid} lesson")
    require(version == topic.get("contentVersion"), f"{tid}: lesson/catalog version mismatch")
    quiz = lesson.get("quiz", {})
    require(isinstance(quiz, dict), f"{tid}: invalid lesson quiz")
    quiz_version = quiz.get("version")
    positive_version(version if quiz_version is None else quiz_version, f"{tid} lesson quiz")
    require(len(lesson.get("objectives", [])) >= 3, f"{tid}: missing learning objectives")
    require(isinstance(lesson.get("prerequisites"), list), f"{tid}: missing prerequisites")
    require(len(lesson.get("summary", [])) >= 3, f"{tid}: missing summary")
    require(len(lesson.get("sections", [])) >= 5, f"{tid}: incomplete section structure")
    parser, sections = LessonHTML(), set()
    for section in lesson["sections"]:
        sid = section.get("id", "")
        require(re.fullmatch(r"[a-z][a-z0-9-]*", sid) and sid not in sections,
                f"{tid}: invalid/duplicate section ID {sid}")
        sections.add(sid)
        require(bool(section.get("title", "").strip()), f"{tid}: section without title")
        parser.feed(section.get("html", ""))
    require(len(parser.images) >= 2 and parser.captions >= len(parser.images),
            f"{tid}: each of at least two figures needs a caption")
    words = len(re.findall(r"\b[\w'-]+\b", " ".join(parser.text)))
    require(words >= 1000, f"{tid}: only {words} words; expected a complete lesson")
    for path in parser.images:
        svg = ET.parse(path).getroot()
        require(svg.tag.endswith("svg") and svg.get("viewBox"), f"Invalid scalable SVG: {path.name}")
        local_tags = {element.tag.rsplit("}", 1)[-1] for element in svg.iter()}
        require({"title", "desc"}.issubset(local_tags), f"SVG missing title/description: {path.name}")
        require(not ({"script", "foreignObject"} & local_tags), f"Active SVG content: {path.name}")
    questions = validate_questions(quiz.get("questions"), tid, 4)
    return {"id": tid, "words": words, "figures": len(parser.images), "questions": questions}


def validate():
    catalog = json.loads((ROOT / "content/catalog.json").read_text())
    seen, lessons, reviews = set(), [], []
    for domain in catalog["domains"]:
        for objective in domain["objectives"]:
            require(objective["id"].startswith(domain["id"] + "."), "Incorrect objective parent")
            for topic in objective["topics"]:
                require(topic["id"] not in seen and topic["id"].startswith(objective["id"] + "."),
                        "Duplicate topic or incorrect parent")
                seen.add(topic["id"])
                require(topic["webStatus"] in STATES and topic["quizStatus"] in STATES, "Invalid editorial state")
                positive_version(topic.get("contentVersion"), f"{topic['id']} catalog")
                if topic.get("lessonPath"):
                    lessons.append(validate_lesson(topic))
                elif topic["webStatus"] != "planned" or topic["quizStatus"] != "planned":
                    raise ValueError(f"{topic['id']}: editorial state claims content without a lesson")
            if objective.get("quizPath"):
                quiz = json.loads(content_path(objective["quizPath"]).read_text())
                require(quiz.get("id") == objective["id"], "Module quiz ID mismatch")
                positive_version(quiz.get("version"), f"{quiz['id']} module quiz")
                reviews.append({"id": quiz["id"], "questions": validate_questions(quiz.get("questions"), quiz["id"], 8)})
    return {"topics": len(seen), "lessons": lessons, "moduleReviews": reviews}


if __name__ == "__main__":
    print(json.dumps(validate(), indent=2))
