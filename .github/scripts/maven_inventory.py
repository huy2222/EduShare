"""Run one inventory goal from backend/edushare without publishing raw Maven output."""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

from security_scan import maven_tree


TREE = Path("target/dependency-tree.json")
BOM = Path("target/bom.json")
GOALS = {
    "tree": ["org.apache.maven.plugins:maven-dependency-plugin:3.10.0:tree",
             "-DoutputType=json", f"-DoutputFile={TREE.as_posix()}"],
    "bom": ["org.cyclonedx:cyclonedx-maven-plugin:2.9.3:makeBom"],
}

# Only emit fixed labels. Maven errors can include repository URLs, headers and POM content.
CAUSES = {
    "Wrapper download failed": r"failed to fetch|failed to download|failed to extract",
    "Java runtime unavailable or incompatible": r"JAVA_HOME|java: not found|UnsupportedClassVersion",
    "Invalid Maven model": r"Non-parseable POM|Malformed POM|problems were encountered while processing",
    "Parent POM resolution failed": r"Non-resolvable parent POM",
    "Plugin resolution failed": r"PluginResolutionException|plugin .* could not be resolved",
    "Plugin classpath incompatible": r"NoClassDefFoundError|NoSuchMethodError|ClassNotFoundException",
    "Dependency resolution failed": r"DependencyResolutionException|could not resolve dependencies|failed to collect",
    "Artifact not found": r"Could not find artifact|ArtifactNotFoundException",
    "Artifact transfer failed": r"could not transfer artifact|ArtifactTransferException",
    "Cached resolution failure": r"cached in the local repository|resolution is not reattempted",
    "DNS lookup failed": r"UnknownHostException|name or service not known|name resolution",
    "Network timeout": r"timed out|TimeoutException",
    "Connection failed": r"connection (?:reset|refused)|network is unreachable",
    "TLS verification failed": r"SSLHandshakeException|PKIX path|certificate verify failed",
    "Checksum mismatch": r"checksum validation failed|ChecksumFailureException",
    "Corrupt archive": r"ZipException|zip END header not found",
    "File missing": r"NoSuchFileException|FileNotFoundException|no such file or directory",
    "Filesystem access denied": r"permission denied|AccessDeniedException|read-only file system",
    "Insufficient disk space": r"no space left on device",
    "JVM out of memory": r"OutOfMemoryError|Java heap space",
    "CycloneDX validation failed": r"invalid BOM|BOM validation failed|schema validation failed",
    "Plugin execution failed": r"MojoExecutionException|MojoFailureException|failed to execute goal",
}


def diagnostics(output):
    labels = [label for label, pattern in CAUSES.items() if re.search(pattern, output, re.I)]
    statuses = re.findall(r"(?:status code[: ]+|HTTP(?:/\d\.\d)?\s+)([45]\d\d)\b", output, re.I)
    labels.extend(f"HTTP {code}" for code in sorted(set(statuses)))
    return ", ".join(labels) or "Unclassified Maven failure (raw output withheld)"


def validate(goal):
    tree = json.loads(TREE.read_text(encoding="utf-8"))
    packages = dict(maven_tree(tree))
    direct = sum(relation == "direct" for relation in packages.values())
    if not direct or direct == len(packages) or any(not v for _, v in packages):
        raise ValueError("Incomplete Maven tree")
    if goal == "tree":
        print(f"{TREE.as_posix()} verified: {direct} direct, {len(packages) - direct} transitive")
        return

    bom = json.loads(BOM.read_text(encoding="utf-8"))
    components = {(p["group"] + ":" + p["name"], p["version"]) for p in bom["components"]}
    if bom["bomFormat"] != "CycloneDX" or components != packages.keys():
        print(f"SBOM mismatch: {len(packages.keys() - components)} missing, "
              f"{len(components - packages.keys())} unexpected")
        raise ValueError("Invalid SBOM")
    print(f"{BOM.as_posix()} verified: all {len(components)} Maven coordinates match")


def main(goal):
    for path in ("pom.xml", "mvnw", ".mvn/wrapper/maven-wrapper.properties"):
        if not Path(path).is_file():
            print(f"Missing {path}. Expected working directory: backend/edushare")
            return 2

    # -U rechecks cached missing releases. Resolver retries transient HTTP failures only.
    # -e includes nested causes in memory only, so diagnostics can classify the root error.
    command = ["sh", "./mvnw", "-B", "-ntp", "-e", "-U", "-Dstyle.color=never",
               "-Daether.connector.http.retryHandler.serviceUnavailable=429,500,502,503,504",
               *GOALS[goal]]
    print(f"Running {GOALS[goal][0]} via Maven Wrapper in backend/edushare", flush=True)
    try:
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                encoding="utf-8", errors="replace")
    except OSError as error:
        print(f"Could not start the Maven Wrapper ({type(error).__name__})")
        return 2
    if result.returncode:
        print(f"Maven {goal} failed (exit {result.returncode}): {diagnostics(result.stdout)}")
        return result.returncode
    try:
        validate(goal)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        expected = TREE if goal == "tree" else BOM
        print(f"Invalid or incomplete {expected.as_posix()} ({type(error).__name__})")
        return 2
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("goal", choices=GOALS)
    sys.exit(main(parser.parse_args().goal))
