"""Network-free staging tests. Only use disposable directories and fake executables."""
import fcntl
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import unittest
from email.message import Message
from unittest.mock import patch
from urllib.error import HTTPError

import staging

HERE = Path(__file__).resolve().parent
SHA = "a" * 40
B = "sha256:" + "b" * 64
F = "sha256:" + "f" * 64
URL = "https://edusharehcmute.space"

# Exercise the real Bash transaction, Flyway parser and reporting. Stub only the
# system boundaries. No SSH, network requests, Docker socket or DB credentials.
DOCKER = r"""#!/bin/bash
set -eu
echo "$*" >> "$root/log"
echo 'private-diagnostic' >&2
case "$1 $2" in
  "info "*) echo "$root";;
  "pull "*) [[ "$case_name" != pull ]];;
  "compose "*)
    case " $* " in
      *" flyway -outputType=json info "*)
        version=28
        pending=''
        if [[ "$case_name" == pending* ]]; then
          status=Pending
          if [[ -f "$root/migrated" ]]; then version=29; status=Success; fi
          pending=',{"version":"29","type":"SQL","state":"'$status'"}'
        fi
        echo '{"operation":"info","schemaVersion":"'$version'","migrations":[
          {"version":"28","type":"SQL_BASELINE","state":"Ignored (Baseline)"},
          {"version":"28","type":"BASELINE","state":"Baseline"}'$pending']}';;
      *" validate "*) [[ "$case_name" != invalid ]];;
      *" migrate "*) [[ "$case_name" != pending-fail ]] && touch "$root/migrated";;
      *" mysqldump "*) echo '-- Dump completed on test'; [[ "$case_name" != pending-dump ]];;
      *" up "*) [[ "$*" == *"--no-deps"*"backend frontend" ]];;
    esac;;
esac
"""

STUB = r"""
import os, sys
from pathlib import Path
cmd = sys.argv[1]
case = os.environ["case_name"]
if cmd == "space":
    sys.exit(int(case == "full"))
if cmd == "backup-limit":
    print(1024)
    sys.exit()
if cmd == "image":
    sys.exit(int(case == "wrong-revision"))
if cmd == "preflight":
    old = Path(os.environ["old"])
    if old == Path(os.environ["root"]):
        print("previous-backend previous-frontend", "c"*40, "d"*40, "cli")
    else:
        print(os.environ["backend_ref"], os.environ["frontend_ref"], "a"*40, "a"*40, "cli")
    sys.exit()
if cmd == "smoke":
    if case.endswith("smoke") and sys.argv[2] != "previous-backend":
        print("https-spa-access-or-redirect")
    elif case == "restart" and Path("slept").exists() and sys.argv[2] != "previous-backend":
        print("ok changed")
    else:
        print("ok stable")
    sys.exit()
"""


class Transaction(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.state = self.root / ".deploy"
        self.state.mkdir()
        (self.root / ".env.ec2").write_text("private-diagnostic")
        for name, script in (("docker", DOCKER), ("sleep", "#!/bin/bash\ntouch slept\n")):
            file = self.root / name
            file.write_text(script)
            file.chmod(0o700)

    def deploy(self, case="normal", run="10", attempt="1", digest=B):
        release = self.state / "releases" / f"{SHA}-{run}-{attempt}"
        for path in ("docker/mysql/init-app.sh", "frontend/nginx/https.conf",
                     staging.SQL + "/B28__verified_schema.sql", "scripts/staging.py"):
            dest = release / path
            dest.parent.mkdir(exist_ok=True, parents=True)
            dest.touch()
        (release / "scripts/staging.py").write_text(STUB + (HERE / "staging.py").read_text())
        now = int(time.time())
        proc = subprocess.run(["bash", HERE / "deploy-staging.sh", SHA, digest, F, run, attempt,
                               str(now - 120), str(now), URL], timeout=25, cwd=release,
                              env={"PATH": f"{self.root}:/usr/bin:/bin:{Path(shutil.which('python3')).parent}",
                                   "case_name": case}, capture_output=True, text=True)
        self.assertNotIn("private-diagnostic", proc.stdout + proc.stderr)
        self.assertEqual((self.root / ".env.ec2").read_text(), "private-diagnostic")
        if digest != B:
            self.assertNotEqual(proc.returncode, 0)
            self.assertFalse((self.root / "log").exists())
            return
        data = json.loads(proc.stdout)
        self.assertEqual(data, json.loads((self.state / "history" / f"{run}-{attempt}.json").read_text()))
        self.assertEqual(proc.returncode == 0, data["result"] == "success")
        self.assertEqual(proc.returncode == 0, data["ready"] is not None)
        self.log = (self.root / "log").read_text() if (self.root / "log").exists() else ""
        self.assertNotIn(" down ", self.log)
        self.assertNotIn(" baseline ", self.log)
        return data

    def test_success_duplicate_stale(self):
        data = self.deploy()
        self.assertTrue(data["counted"], data)
        self.assertGreaterEqual(data["commit_to_ready_seconds"], 120)
        self.assertNotIn("mysqldump", self.log)
        self.assertNotIn(" migrate", self.log)
        self.assertTrue((self.state / "current").is_symlink())
        self.assertIn("backend=previous-backend", (self.state / "current/previous.txt").read_text())
        duplicate = self.deploy(attempt="2")
        self.assertEqual(duplicate["result"], "success")
        self.assertFalse(duplicate["counted"])
        self.assertEqual(self.deploy(run="9")["phase"], "stale-run")

    def test_lock(self):
        with (self.state / "lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.assertEqual(self.deploy()["phase"], "lock")
            self.assertFalse(self.log)

    def test_invalid_digest(self):
        self.deploy(digest="latest; exit 0")

    def test_preflight_failures(self):
        for n, (case, phase) in enumerate([("full", "disk"), ("pull", "pull-and-verify"),
                                           ("wrong-revision", "pull-and-verify"), ("invalid", "flyway-validate")]):
            self.assertEqual(self.deploy(case, attempt=str(n+1))["phase"], phase)
            self.assertNotIn(" up ", self.log)

    def test_pending(self):
        data = self.deploy("pending")
        self.assertEqual(data["result"], "success", data)
        self.assertEqual(data["migration"], "applied")
        self.assertLess(self.log.index(" stop "), self.log.index("mysqldump"))
        self.assertLess(self.log.index("mysqldump"), self.log.index(" migrate"))
        self.assertLess(self.log.index(" migrate"), self.log.index(" up "))
        self.assertEqual(len(list((self.state / "backups").glob("*.gz.sha256"))), 1)

    def test_backup_fails(self):
        data = self.deploy("pending-dump")
        self.assertNotIn(" migrate", self.log)
        self.assertEqual(data["rollback"], "restored")
        self.assertEqual(data["result"], "failed")

    def test_failed_migration_blocks_following_release(self):
        data = self.deploy("pending-fail")
        self.assertEqual(data["rollback"], "blocked-schema")
        self.assertNotIn(" up ", self.log)
        self.assertEqual(self.deploy(run="11")["phase"], "recovery-check")

    def test_no_revert_after_schema_change(self):
        data = self.deploy("pending-smoke")
        self.assertEqual(data["rollback"], "blocked-schema")
        self.assertEqual(self.log.count(" up "), 1)

    def test_rollback(self):
        for i, case in enumerate(("smoke", "restart")):
            data = self.deploy(case, attempt=str(i+1))
            self.assertEqual(data["rollback"], "restored", data)
            self.assertFalse(data["counted"])
            self.assertEqual(data["result"], "failed")
            self.assertFalse((self.state / "in-progress").exists())


class Runner(unittest.TestCase):
    def test_pinned_ssh_failure_and_cleanup(self):
        with tempfile.TemporaryDirectory() as d:
            work = Path(d)
            key = work / "testkey"
            subprocess.run(["ssh-keygen", "-q", "-N", "", "-t", "ed25519", "-f", key], check=True)
            for name, script in (
                ("git", 'case "$1" in rev-parse) echo "$GITHUB_SHA";; show) echo 1234567890;; '
                        'archive) touch "${3#--output=}";; *) exit 1;; esac'),
                ("ssh", '[[ "$*" == *"StrictHostKeyChecking=yes"* ]] || exit 1\n'
                        '[[ -z "${EC2_SSH_KEY:-}" ]] || exit 1\n'
                        'touch "$RUNNER_TEMP/attempted"\nexit 255'),
            ):
                path = work / name
                path.write_text("#!/bin/bash\n" + script + "\n")
                path.chmod(0o700)
            env = dict(PATH=d + ":/usr/bin:/bin", RUNNER_TEMP=d,
                       GITHUB_SHA=SHA, GITHUB_RUN_ID="1", GITHUB_RUN_ATTEMPT="1",
                       GITHUB_EVENT_NAME="push", GITHUB_REF="refs/heads/dev",
                       BACKEND_DIGEST=B, FRONTEND_DIGEST=F, STAGING_URL=URL,
                       EC2_SSH_KEY=key.read_text(), EC2_SSH_HOST_KEY=key.with_suffix(".pub").read_text().strip(),
                       EC2_USER="ubuntu", EC2_PORT="22", DEPLOY_PATH="/opt/edushare")
            for host, ssh in (("host;ls", False), ("test.invalid", True)):
                run = subprocess.run(["bash", HERE / "send-staging.sh"], env=dict(env, EC2_HOST=host),
                                     capture_output=True, text=True, timeout=10, cwd=d)
                self.assertNotEqual(run.returncode, 0)
                self.assertEqual((work / "attempted").exists(), ssh, run.stderr)
                self.assertFalse(list(work.glob("staging.*")))
                data = (work / "deployment.json").read_text()
                self.assertNotIn("PRIVATE KEY", run.stdout + run.stderr + data)
                self.assertFalse(json.loads(data)["counted"])


class Validators(unittest.TestCase):
    def test_reject_unverified_history(self):
        for state in ("Failed", "Missing", "Future", "Pending", "Out of Order"):
            with self.assertRaises(ValueError):
                staging.inventory(dict(operation="info", schemaVersion="28",
                                       migrations=[dict(version="28", type="SQL_BASELINE", state=state)]))

    @patch("staging.request.build_opener")
    def test_smoke_content(self, client):
        def read(raw, mime, api):
            response = io.BytesIO(raw)
            response.status = 200
            response.headers = Message()
            response.headers["Content-Type"] = mime
            client.return_value.open.return_value = response
            return staging.probe(URL, api)

        self.assertEqual(read(b'{"code":1000,"result":[]}', "application/json", True), "passed")
        self.assertEqual(read(b'<title>EduShare</title><div id="root"><script src="/assets/index.js">',
                              "text/html", False), "passed")
        with self.assertRaises(ValueError):
            read(b'{"code":401,"result":[]}', "application/json", True)
        with self.assertRaises(ValueError):
            read(b"<title>Access login</title>", "text/html", False)
        client.return_value.open.side_effect = HTTPError(URL, 302, "", {}, None)
        self.assertEqual(staging.probe(URL, False), "access-or-redirect")

    @patch("staging.docker")
    def test_wrong_image(self, docker):
        docker.return_value = json.dumps([{"RepoDigests": [B], "Config": {
            "Labels": {"org.opencontainers.image.revision": SHA}}, "Id": "image"}])
        self.assertEqual(staging.image(B, SHA), ("image", SHA))
        for ref, sha in ((F, SHA), (B, "c"*40)):
            with self.assertRaises(ValueError):
                staging.image(ref, sha)


if __name__ == "__main__":
    unittest.main(verbosity=2)
