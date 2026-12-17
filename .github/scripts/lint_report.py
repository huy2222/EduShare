"""Turn Checkstyle/ESLint output into source-free artifacts and a job summary."""

import json
import os
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path


def checkstyle(path):
    for file in ET.parse(path).getroot().findall("file"):
        yield file.attrib["name"], [
            (int(error.get("line", 0)), error.get("severity", "error"),
             error.get("source", "Checkstyle").split(".")[-1])
            for error in file.findall("error")
        ]


def eslint(path):
    for file in json.loads(path.read_text(encoding="utf-8")):
        yield file["filePath"], [
            (message.get("line", 0), "warning" if message["severity"] == 1 else "error",
             message.get("ruleId") or "parser")
            for message in file["messages"]
        ]


def main(tool, raw, destination):
    reader = {"checkstyle": checkstyle, "eslint": eslint}[tool]
    counts = Counter()
    issues = []
    files = 0
    for name, messages in reader(Path(raw)):
        files += 1
        relative = Path(name).resolve().relative_to(Path.cwd()).as_posix()
        for line, severity, rule in messages:
            counts[severity] += 1
            issues.append(dict(file=relative, line=line, severity=severity, rule=rule))
    if not files:
        sys.exit("Lint report contains no files")
    output = Path(destination)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(dict(files=files, issues=issues), indent=2) + "\n",
                      encoding="utf-8")
    summary = f"## {tool} · {files} files, {counts['error']} errors, {counts['warning']} warnings\n"
    print(summary)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
            print(summary, file=stream)
    # The lint command already returns nonzero for mandatory rule violations.


if __name__ == "__main__":
    main(*sys.argv[1:])
