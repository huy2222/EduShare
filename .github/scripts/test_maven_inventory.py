"""Regression tests for Maven failure propagation, redaction and inventory checks."""

import io
import json
import subprocess
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

import maven_inventory as inventory


class MavenInventoryTest(unittest.TestCase):
    @patch("maven_inventory.Path.is_file", return_value=True)
    @patch("maven_inventory.subprocess.run")
    def test_maven_failure_preserves_status_but_not_raw_output(self, run, _exists):
        run.return_value = subprocess.CompletedProcess([], 1, stdout=(
            "[ERROR] Could not transfer artifact from https://private-marker.invalid/ "
            "status code: 503\nAuthorization: private-marker\n"
            "Caused by: java.net.SocketTimeoutException: Read timed out"))
        with redirect_stdout(io.StringIO()) as log:
            self.assertEqual(inventory.main("tree"), 1)
        self.assertIn("HTTP 503", log.getvalue())
        self.assertIn("Network timeout", log.getvalue())
        self.assertNotIn("private-marker", log.getvalue())

    def test_unknown_error_never_echoes_input(self):
        self.assertNotIn("private-marker", inventory.diagnostics("unknown private-marker"))

    @patch("maven_inventory.Path.is_file", return_value=True)
    @patch("maven_inventory.subprocess.run", return_value=subprocess.CompletedProcess([], 0))
    @patch("maven_inventory.Path.read_text")
    def test_missing_or_invalid_output_fails_after_successful_goal(self, read, _run, _exists):
        read.side_effect = [FileNotFoundError(), "", '{"children": []}']
        with redirect_stdout(io.StringIO()):
            for _ in range(3):
                self.assertEqual(inventory.main("tree"), 2)

    @patch("maven_inventory.Path.read_text")
    def test_same_count_wrong_transitive_version_is_rejected(self, read):
        indirect = dict(groupId="g", artifactId="b", version="1")
        direct = dict(groupId="g", artifactId="a", version="1", children=[indirect])
        tree = json.dumps(dict(children=[direct]))
        components = [dict(group="g", name=name, version="1") for name in ("a", "b")]
        bom = dict(bomFormat="CycloneDX", components=components)
        read.side_effect = [tree, json.dumps(bom)]
        with redirect_stdout(io.StringIO()):
            inventory.validate("bom")
            components[1]["version"] = "2"
            read.side_effect = [tree, json.dumps(bom)]
            with self.assertRaises(ValueError):
                inventory.validate("bom")


if __name__ == "__main__":
    unittest.main()
