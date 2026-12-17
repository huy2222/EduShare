"""Run Trivy in a clean checkout. Never persist its raw output or secret snippets."""

import argparse
import json
import os
import subprocess
import sys
from collections import Counter
from hashlib import sha256
from pathlib import Path

LEVELS = ("UNKNOWN", "LOW", "MEDIUM", "HIGH", "CRITICAL")
POM = "backend/edushare/pom.xml"
LOCK = "frontend/package-lock.json"
BUILD = Path(POM).parent / "target"
SBOM = (BUILD / "bom.json").as_posix()
MANIFESTS = {POM: "pom", LOCK: "npm"}

# Bind each exception to the complete reviewed test file, normalized to LF.
TEST_ROOT = "backend/edushare/src/test/java/org/example/edushare/feature/"
FIXTURES = {
    (TEST_ROOT + "auth/service/AuthenticationServiceProviderTest.java", 78): (
        "af97ebd2c73a79adcdf20ffcca6aa97484b14149323eddfd934ada9313bb323e", "mock registration"),
    (TEST_ROOT + "auth/service/EmailVerificationServiceTest.java", 276): (
        "9e23401bc40f9b20220bdd69685e57f02f0911d795e6601a2eb4e4ab97a473ce", "mock password reset"),
}


def severity(item):
    level = item.get("Severity")
    return level if level in LEVELS else "UNKNOWN"


def extract(raw, *, sbom=False):
    if raw.get("SchemaVersion") != 2:
        raise ValueError("Unexpected report schema")
    inventory, vulnerabilities, secrets = {}, [], []
    for result in raw["Results"]:
        target = SBOM if sbom else result["Target"].replace("\\", "/")
        if sbom or (target in MANIFESTS and result.get("Type") == MANIFESTS[target]):
            packages = inventory.setdefault(target, [])
            packages.extend(
                {"name": pkg["Name"], "version": pkg.get("Version", ""),
                 "relationship": pkg.get("Relationship", "unknown")}
                for pkg in result.get("Packages", []) if pkg.get("Relationship") != "root"
            )
        for item in result.get("Vulnerabilities", []):
            vulnerabilities.append({
                "target": target, "severity": severity(item), "id": item["VulnerabilityID"],
                "package": item["PkgName"], "installed": item.get("InstalledVersion", ""),
                "fixed": item.get("FixedVersion", ""),
            })
        for item in result.get("Secrets", []):
            rule, line = item["RuleID"], item["StartLine"]
            fixture = None
            if rule == "edushare-encoded-password-literal" and (target, line) in FIXTURES:
                digest, reason = FIXTURES[target, line]
                if sha256(Path(target).read_bytes().replace(b"\r\n", b"\n")).hexdigest() == digest:
                    fixture = reason
            # No Match, Code, Title, message, context, fingerprint or raw JSON.
            secrets.append(dict(target=target, line=line, rule=rule, severity=severity(item),
                                fixture=fixture))
    return dict(version=raw["Trivy"]["Version"], scanned_at=raw["CreatedAt"],
                inventory=inventory, vulnerabilities=vulnerabilities, secrets=secrets)


def maven_tree(node, depth=1):
    for child in node.get("children", []):
        key = (child["groupId"] + ":" + child["artifactId"], child["version"])
        yield key, "direct" if depth == 1 else "indirect"
        yield from maven_tree(child, depth + 1)


def merge_findings(findings):
    unique = {}
    for item in findings:
        key = item["id"], item["package"], item["installed"]
        entry = unique.setdefault(key, {**item, "sources": []})
        if item["target"] not in entry["sources"]:
            entry["sources"].append(item["target"])
        entry["severity"] = max(entry["severity"], item["severity"], key=LEVELS.index)
    return list(unique.values())


def compare_inventories(inventory):
    def pairs(path):
        return {(p["name"], p["version"]) for p in inventory.get(path, [])}

    tree = json.loads((BUILD / "dependency-tree.json").read_text(encoding="utf-8"))
    resolved = dict(maven_tree(tree))
    root = tree["groupId"] + ":" + tree["artifactId"], tree["version"]
    bom = json.loads(Path(SBOM).read_text(encoding="utf-8"))
    components = {(p["group"] + ":" + p["name"], p["version"]) for p in bom["components"]}
    scanned = pairs(SBOM) - {root}
    # Trivy flattens CycloneDX. Restore depth from Maven only for observed coordinates.
    inventory[SBOM] = [
        dict(name=name, version=version, relationship=resolved.get((name, version), "unknown"))
        for name, version in sorted(scanned)
    ]
    lock = json.loads(Path(LOCK).read_text(encoding="utf-8"))
    npm = {(p.get("name", path.split("node_modules/")[-1]), p["version"])
           for path, p in lock["packages"].items() if path}
    return {
        "maven": len(resolved), "pom_matches": len(resolved.keys() & pairs(POM)),
        "sbom_matches": len(resolved.keys() & components),
        "trivy_sbom_matches": len(resolved.keys() & scanned),
        "npm": len(npm), "npm_matches": len(npm & pairs(LOCK)),
        "complete": bool(resolved and npm and resolved.keys() == components == scanned
                         and npm == pairs(LOCK)),
    }


def evaluate(report):
    vuln = Counter(v["severity"] for v in report["vulnerabilities"])
    secrets = Counter(s["severity"] for s in report["secrets"])
    candidates = sum(not s["fixture"] for s in report["secrets"])
    lines = ["## Trivy · filesystem + CycloneDX", "", "| Severity | Vulnerabilities | Secret matches |",
             "| --- | ---: | ---: |"]
    for level in LEVELS:
        lines.append(f"| {level} | {vuln[level]} | {secrets[level]} |")
    lines.extend(["", "| Manifest | Direct | Transitive |", "| --- | ---: | ---: |"])
    coverage = report["coverage"]
    incomplete = not coverage["complete"]
    for path in (*MANIFESTS, SBOM):
        packages = report["inventory"].get(path, [])
        counts = Counter(p["relationship"] for p in packages)
        lines.append(f"| {path} | {counts['direct']} | {counts['indirect']} |")
        if not counts["direct"] or not counts["indirect"] or any(not p["version"] for p in packages):
            incomplete = True
    lines.append(f"\nMaven tree: {coverage['maven']}. POM matches: {coverage['pom_matches']}. "
                 f"CycloneDX matches: {coverage['sbom_matches']}. "
                 f"Trivy SBOM matches: {coverage['trivy_sbom_matches']}. "
                 f"npm lock matches: {coverage['npm_matches']}/{coverage['npm']}.")
    blockers = vuln["HIGH"] + vuln["CRITICAL"]
    lines.append(f"\nHIGH/CRITICAL vulnerabilities: {blockers}. "
                 f"Secret candidates requiring review: {candidates}. "
                 f"Reviewed test fixtures: {len(report['secrets']) - candidates}.")
    if incomplete:
        lines.append("\nIncomplete dependency inventory. Verify manifests, tree, SBOM and repository access.")
        return lines, 2
    return lines, int(bool(blockers or candidates))


def scan(mode, target, *options):
    # Exit 0 on findings so scanner/DB failures cannot masquerade as vulnerabilities.
    command = [
        "trivy", mode, *options, "--list-all-pkgs", "--ignorefile=",
        "--skip-version-check", "--quiet", "--format", "json", "--exit-code", "0",
        "--timeout", "8m", target,
    ]
    result = subprocess.run(command, capture_output=True, timeout=510, check=True)
    return extract(json.loads(result.stdout), sbom=mode == "sbom")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--enforce", action="store_true")
    args = parser.parse_args()
    report = {}
    try:
        report = scan("fs", ".", "--scanners", "vuln,secret", "--include-dev-deps",
                      "--secret-config", ".github/trivy-secret.yaml", "--skip-dirs", BUILD.as_posix())
        bom = scan("sbom", SBOM, "--scanners", "vuln")
        report["inventory"].update(bom["inventory"])
        report["vulnerabilities"] = merge_findings(report["vulnerabilities"] + bom["vulnerabilities"])
        report["coverage"] = compare_inventories(report["inventory"])
        lines, status = evaluate(report)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError) as error:
        status = 2
        # Exception text and scanner stderr can contain raw repository content.
        report["error"] = type(error).__name__
        lines = ["## Trivy · scan failed", "",
                 "Check the Trivy installation, network, database, timeout and JSON format."]
    outcome = ("below-threshold", "findings", "scanner-error")[status]
    report.update(outcome=outcome, enforce=args.enforce)
    lines.append(f"\nResult: **{outcome}**. Policy: **{'enforce' if args.enforce else 'report'}**.")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    summary = "\n".join(lines)
    print(summary)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
            print(summary, file=stream)
    return status if args.enforce or status == 2 else 0


if __name__ == "__main__":
    sys.exit(main())
