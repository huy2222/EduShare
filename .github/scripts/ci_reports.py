"""Publish a limited JUnit report and numeric GitHub summary from a module's cwd."""

import os
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path


# Exclude environment properties, stdout, stderr, and assertion/exception payloads.
FIELDS = {
    "testsuites": ("name", "tests", "failures", "errors", "skipped", "time"),
    "testsuite": ("name", "tests", "failures", "errors", "skipped", "time"),
    "testcase": ("name", "classname", "time"),
    "failure": (),
    "error": (),
    "skipped": (),
}


def junit_copy(node):
    attrs = {key: node.attrib[key] for key in FIELDS[node.tag] if key in node.attrib}
    result = ET.Element(node.tag, attrs)
    for child in node:
        if child.tag in FIELDS:
            result.append(junit_copy(child))
    return result


def test_results(paths, output, summary):
    output.mkdir(parents=True, exist_ok=True)
    counts = Counter()
    invalid = 0
    for path in paths:
        try:
            root = junit_copy(ET.parse(path).getroot())
        except (ET.ParseError, KeyError):
            # Keep valid suites if a test JVM stopped mid-report.
            invalid += 1
            continue
        ET.ElementTree(root).write(output / path.name, encoding="utf-8", xml_declaration=True)
        for case in root.iter("testcase"):
            if case.find("failure") is not None or case.find("error") is not None:
                counts["failed"] += 1
            elif case.find("skipped") is not None:
                counts["skipped"] += 1
            else:
                counts["passed"] += 1

    total = sum(counts.values())
    print("| Total | Passed | Failed (incl. errors) | Skipped |", file=summary)
    print("| ---: | ---: | ---: | ---: |", file=summary)
    print(f"| {total} | {counts['passed']} | {counts['failed']} | {counts['skipped']} |",
          file=summary)
    if invalid or total == counts["skipped"]:
        print("\nMissing or invalid JUnit reports, or no tests executed.", file=summary)
        return False
    return counts["failed"] == 0


def coverage(summary):
    path = Path("target/site/jacoco/jacoco.xml")
    if not path.is_file():
        print("\nJaCoCo report unavailable. Check the Maven verify step.", file=summary)
        return False
    # Only direct children are project totals. Package and class counters overlap.
    counters = {c.get("type"): c for c in ET.parse(path).getroot().findall("counter")}
    print("\n| JaCoCo | Covered | Total | Coverage |", file=summary)
    print("| :--- | ---: | ---: | ---: |", file=summary)
    for metric in ("LINE", "BRANCH", "INSTRUCTION", "METHOD", "CLASS"):
        if metric not in counters:
            continue
        counter = counters[metric]
        covered = int(counter.attrib["covered"])
        total = covered + int(counter.attrib["missed"])
        ratio = f"{covered / total:.2%}" if total else "N/A"
        print(f"| {metric} | {covered} | {total} | {ratio} |", file=summary)
    return "LINE" in counters


def main(module):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
        if module in {"backend", "migration"}:
            title = "Backend CI · Surefire" if module == "backend" else "Migration Test · MySQL 8.4"
            print(f"## {title}\n", file=summary)
            reports = Path("target/surefire-reports").glob("TEST-*.xml")
            tests_ok = test_results(reports, Path("target/ci-reports"), summary)
            return coverage(summary) and tests_ok if module == "backend" else tests_ok
        if module == "frontend":
            print("## Frontend CI · Vitest\n", file=summary)
            return test_results(Path(".").glob("vitest.xml"), Path("ci-reports"), summary)
        raise ValueError("Expected backend, migration, or frontend")


if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1]) else 1)
