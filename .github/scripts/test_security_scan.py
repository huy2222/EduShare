"""Policy tests use synthetic metadata only and never invoke a network scanner."""

import contextlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import security_scan as gate


class SecurityGateTest(unittest.TestCase):
    def setUp(self):
        self.report = {
            "inventory": {
                path: [{"name": name, "version": "1", "relationship": name}
                       for name in ("direct", "indirect")]
                for path in (gate.POM, gate.LOCK, gate.SBOM)
            },
            "coverage": dict(maven=2, pom_matches=1, sbom_matches=2, trivy_sbom_matches=2,
                             npm=2, npm_matches=2, complete=True),
            "vulnerabilities": [], "secrets": [],
        }

    def test_severity_boundary(self):
        for level in gate.LEVELS:
            with self.subTest(level=level):
                self.report["vulnerabilities"] = [{"severity": level}]
                self.assertEqual(gate.evaluate(self.report)[1], int(level in ("HIGH", "CRITICAL")))

    def test_same_package_from_two_sources_keeps_strongest_severity(self):
        item = dict(id="test", package="sample:lib", installed="1", severity="MEDIUM", target=gate.POM)
        merged = gate.merge_findings([item, dict(item, target=gate.SBOM, severity="HIGH"),
                                      dict(item, installed="2")])
        self.assertEqual(len(merged), 2)
        self.assertEqual(merged[0]["sources"], [gate.POM, gate.SBOM])
        self.assertEqual(merged[0]["severity"], "HIGH")

    def test_secret_blocks_even_at_low_severity_without_exposing_context(self):
        raw = {"SchemaVersion": 2, "Trivy": {"Version": "test"}, "CreatedAt": "test",
               "Results": [{"Target": "test.java", "Secrets": [
                   dict(RuleID="test", StartLine=1, Severity="LOW", Match="private-marker",
                        Code="private-marker", Title="private-marker")]}]}
        self.report["secrets"] = gate.extract(raw)["secrets"]
        lines, status = gate.evaluate(self.report)
        self.assertEqual(status, 1)
        self.assertNotIn("private-marker", json.dumps([self.report, lines]))

    def test_missing_or_mismatched_inventory_is_a_scan_error(self):
        self.report["coverage"]["complete"] = False
        self.assertEqual(gate.evaluate(self.report)[1], 2)
        self.report["coverage"]["complete"] = True
        del self.report["inventory"][gate.SBOM]
        self.assertEqual(gate.evaluate(self.report)[1], 2)

    def test_local_pom_inventory_is_optional_with_complete_sbom_and_npm(self):
        self.report["coverage"]["pom_matches"] = 0
        del self.report["inventory"][gate.POM]
        self.assertEqual(gate.evaluate(self.report)[1], 0)
        del self.report["inventory"][gate.LOCK]
        self.assertEqual(gate.evaluate(self.report)[1], 2)

    def test_database_failure_blocks_without_exposing_scanner_output(self):
        failure = subprocess.CalledProcessError(
            1, ["trivy", "image"], output=b"raw stdout private-marker",
            stderr=b"DB download error: HTTP 429 Too Many Requests private-marker",
        )
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "report.json"
            log = io.StringIO()
            with (patch.object(sys, "argv", ["security_scan.py", "--output", str(output), "--enforce"]),
                  patch.object(gate, "prepare_database", side_effect=failure),
                  patch.object(gate, "scan") as scan,
                  contextlib.redirect_stdout(log)):
                self.assertEqual(gate.main(), 2)
                scan.assert_not_called()
            text = output.read_text(encoding="utf-8")
        self.assertNotIn("private-marker", text + log.getvalue())
        report = json.loads(text)
        self.assertEqual(report["outcome"], "scanner-error")
        self.assertEqual(report["diagnostic"]["phase"], "vulnerability database preparation")
        self.assertEqual(report["diagnostic"]["exit_code"], 1)
        self.assertIn("HTTP 429", report["diagnostic"]["labels"])

    def test_filesystem_failure_reports_the_scan_phase(self):
        failure = subprocess.CalledProcessError(1, ["trivy", "fs"], stderr=b"unknown flag private-marker")
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "report.json"
            log = io.StringIO()
            with (patch.object(sys, "argv", ["security_scan.py", "--output", str(output), "--enforce"]),
                  patch.object(gate, "prepare_database"),
                  patch.object(gate, "scan", side_effect=failure) as scan,
                  contextlib.redirect_stdout(log)):
                self.assertEqual(gate.main(), 2)
                scan.assert_called_once()
                self.assertIn("--offline-scan", scan.call_args.args)
            text = output.read_text(encoding="utf-8")
        self.assertNotIn("private-marker", text + log.getvalue())
        self.assertEqual(json.loads(text)["diagnostic"]["phase"], "filesystem scan")
        self.assertIn("scanner configuration invalid", log.getvalue())


if __name__ == "__main__":
    unittest.main()
