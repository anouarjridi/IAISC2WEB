#!/usr/bin/env python3
"""Import the existing LaTeX outline without altering its source repository.

Run once to establish the baseline. Refuses to overwrite a catalog that may
already contain editorial updates; future course edits belong in catalog.json.
"""
import argparse
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def import_outline(source):
    domains = []
    for path in sorted((source / "sections/domains").glob("domain-??.tex")):
        text = path.read_text()
        heading = re.search(r"^% Domain (\d+): (.+)$", text, re.M)
        if not heading:
            raise ValueError(f"Missing domain heading: {path}")
        domain = {"id": heading[1], "title": heading[2], "objectives": []}
        objective = topic = None
        for line in text.splitlines():
            match = re.fullmatch(r"\\(section|subsection)\{(.*)\}", line.strip())
            if match:
                title = match[2].replace(r"\&", "&")
                if match[1] == "section":
                    objective = {"id": None, "title": title, "topics": []}
                    domain["objectives"].append(objective)
                    topic = None
                else:
                    if objective is None:
                        raise ValueError("Topic before objective")
                    topic = {"id": None, "title": title, "sourceAvailable": False,
                             "sourcePath": None, "webStatus": "planned",
                             "quizStatus": "planned", "contentVersion": 1}
                    objective["topics"].append(topic)
            label = re.fullmatch(r"\\label\{(sec|topic):([\d.]+)\}", line.strip())
            if label:
                (objective if label[1] == "sec" else topic)["id"] = label[2]
            include = re.fullmatch(r"\\input\{(.*)\}", line.strip())
            if include and topic is not None:
                relative = include[1] + ".tex"
                if not (source / relative).is_file():
                    raise ValueError(f"Missing lesson source: {relative}")
                topic.update(sourceAvailable=True, sourcePath=relative)
        domains.append(domain)
    ids = []
    for domain in domains:
        for objective in domain["objectives"]:
            assert objective["id"].startswith(domain["id"] + ".")
            for topic in objective["topics"]:
                assert topic["id"].startswith(objective["id"] + ".")
                ids.append(topic["id"])
    assert ids and len(ids) == len(set(ids)), "Missing or duplicate topic IDs"
    commit = subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
    return {"schemaVersion": 1, "language": "en", "courseTitle": "AI Security Learning Path",
            "officialAlignment": "unverified", "sourceRepository": "anouarjridi/ISC2IA",
            "sourceCommit": commit, "domains": domains}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    catalog = import_outline(args.source.resolve())
    destination = ROOT / "content/catalog.json"
    destination.parent.mkdir(exist_ok=True)
    with destination.open("x") as output:
        json.dump(catalog, output, ensure_ascii=False, indent=2)
        output.write("\n")
    print(f"Created {destination}")
