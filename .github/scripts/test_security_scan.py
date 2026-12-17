"""Policy tests use synthetic metadata only and never invoke a network scanner."""

import json
import unittest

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


if __name__ == "__main__":
    unittest.main()
