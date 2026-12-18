"""Small, fail-closed validators for deploy-staging.sh. Never log raw Docker/HTTP output."""
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from urllib import error, request

REPO = "ghcr.io/huy2222/edushare-"
ORIGIN = "http://127.0.0.1:8088"
SERVICES = ("mysql", "clamav", "gotenberg", "backend", "frontend")
SQL = "backend/edushare/src/main/resources/db/verified"


def require(condition):
    if not condition:
        raise ValueError("validation failed")


def docker(*args):
    return subprocess.check_output(["docker", *args], timeout=20, stderr=subprocess.DEVNULL)


def config(directory):
    env = ["--env-file", str(Path(os.environ["root"]) / ".env.ec2")]
    if directory != Path(os.environ["root"]):
        env.extend(["--env-file", str(directory / "images.env")])
    return json.loads(docker("compose", "-p", "edushare-ec2", *env,
                             "-f", str(directory / "compose.yaml"),
                             "-f", str(directory / "compose.ec2.yaml"),
                             "--profile", "maintenance", "config", "--format", "json"))


def image(ref, revision=None):
    data, = json.loads(docker("image", "inspect", ref))
    sha = data["Config"]["Labels"]["org.opencontainers.image.revision"]
    require(ref in data["RepoDigests"] and re.fullmatch("[a-f0-9]{40}", sha))
    require(revision is None or sha == revision)
    return data["Id"], sha


def containers():
    ids = docker("ps", "-q", "--filter", "label=com.docker.compose.project=edushare-ec2").split()
    require(len(ids) == len(SERVICES))
    rows = json.loads(docker("inspect", *ids))
    result = {row["Config"]["Labels"]["com.docker.compose.service"]: row for row in rows}
    require(set(result) == set(SERVICES))
    for row in result.values():
        require(row["State"]["Running"] and row["State"]["Health"]["Status"] == "healthy")
    return result


def check_apps(rows, backend, frontend):
    revisions = []
    for name, ref in (("backend", backend), ("frontend", frontend)):
        require(re.fullmatch(re.escape(REPO + name) + "@sha256:[a-f0-9]{64}", ref))
        uid, revision = image(ref)
        require(rows[name]["Image"] == uid and rows[name]["Config"]["Image"] == ref)
        revisions.append(revision)
    return revisions


def preflight():
    old = Path(os.environ["old"])
    new = Path.cwd()
    before, after = config(old), config(new)
    previous, services = before["services"], after["services"]
    rows = containers()
    for cfg, directory in ((before, old), (after, new)):
        volume = cfg["volumes"]["mysql_data"]
        mount, = [m for m in rows["mysql"]["Mounts"] if m["Destination"] == "/var/lib/mysql"]
        require(volume["external"] and volume["name"] == mount["Name"] and mount["Type"] == "volume")
        db, = [m for m in cfg["services"]["mysql"]["volumes"] if m["type"] == "bind"]
        init = directory / "docker/mysql/init-app.sh"
        require(Path(db["source"]) == init)
        db["source"] = init.read_bytes().replace(b"\r\n", b"\n")
        app = cfg["services"]["backend"]["environment"]
        require(app["DB_MIGRATIONS_ENABLED"] == "false" and app["JPA_DDL_AUTO"] == "validate"
                and app["DB_USERNAME"] == "edushare_app" and not app["DB_MIGRATOR_PASSWORD"])
    for name in ("mysql", "clamav", "gotenberg"):
        require(previous[name] == services[name])
        require(rows[name]["Config"]["Image"] == services[name]["image"])
    require(before["networks"] == after["networks"])
    fly = services["flyway"]
    settings = fly["environment"]
    require(settings["FLYWAY_CLEAN_DISABLED"] == "true" and
            settings["FLYWAY_BASELINE_ON_MIGRATE"] == "false" and
            settings["FLYWAY_VALIDATE_ON_MIGRATE"] == "true" and
            settings["FLYWAY_USER"] == "edushare_migrator" and
            settings["FLYWAY_URL"].startswith("jdbc:mysql://mysql:3306/edushare?"))
    bind, = fly["volumes"]
    require(bind["source"] == str(new / SQL) and bind["target"] == "/flyway/sql" and bind["read_only"])
    require(re.fullmatch(r"flyway/flyway:[\d.]+@sha256:[a-f0-9]{64}", fly["image"]))
    require(services["backend"]["image"] == os.environ["backend_ref"] and
            services["frontend"]["image"] == os.environ["frontend_ref"])
    port, = services["frontend"]["ports"]
    require(port["host_ip"] == "127.0.0.1" and str(port["published"]) == "8088")
    b, f = previous["backend"]["image"], previous["frontend"]["image"]
    print(b, f, *check_apps(rows, b, f), fly["image"])


def inventory(data):
    require(data["operation"] == "info" and not data.get("error"))
    applied, pending = [], []
    for row in data["migrations"]:
        version, kind, state = row["version"], row["type"], row["state"]
        require(re.fullmatch(r"[1-9]\d*", version))
        if version == "28" and kind == "SQL_BASELINE" and state == "Ignored (Baseline)":
            continue
        if version == "28":
            require((kind, state) in {("BASELINE", "Baseline"), ("SQL_BASELINE", "Success")})
        else:
            require(int(version) > 28 and kind == "SQL" and state in ("Success", "Pending"))
        (pending if state == "Pending" else applied).append(int(version))
    require(applied and applied[0] == 28 and applied[-1] == int(data["schemaVersion"]))
    require(applied + pending == sorted(set(applied + pending)))
    return applied[-1], (pending or applied)[-1]


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def probe(url, api):
    client = request.build_opener(request.ProxyHandler({}), NoRedirect())
    req = request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "EduShare-Staging/1"})
    try:
        with client.open(req, timeout=5) as response:
            require(response.status == 200)
            mime = response.headers.get_content_type()
            body = response.read(1024 * 1024).decode()
    except error.HTTPError as exc:
        if exc.code in (301, 302, 303, 307, 308, 401, 403):
            return "access-or-redirect"
        raise
    if api:
        value = json.loads(body)
        require(mime == "application/json" and value["code"] == 1000 and isinstance(value["result"], list))
        require(all(isinstance(x, dict) and {"id", "code", "name", "majors"} <= x.keys()
                    for x in value["result"]))
    else:
        require(mime == "text/html" and "<title>EduShare" in body and 'id="root"' in body
                and re.search(r'src="/assets/[^"]+\.js"', body))
    return "passed"


def smoke(backend, frontend):
    stage = "containers"
    try:
        rows = containers()
        check_apps(rows, backend, frontend)
        for stage in ("liveness", "readiness"):
            data = docker("exec", rows["backend"]["Id"], "wget", "-q", "-T", "5", "-O", "-",
                          "http://127.0.0.1:8080/edushare/actuator/health/" + stage)
            require(json.loads(data)["status"] == "UP")
        for name, base in (("origin", ORIGIN), ("https", os.environ["url"])):
            for endpoint, path in (("spa", "/"), ("api", "/api/academic/faculties")):
                stage = name + "-" + endpoint
                result = probe(base + path, endpoint == "api")
                if result != "passed":
                    return stage + "-" + result
        return "ok " + " ".join(r["Id"] + ":" + str(r["RestartCount"]) for _, r in sorted(rows.items()))
    except Exception:
        return stage


def iso(epoch):
    return datetime.datetime.fromtimestamp(int(epoch), datetime.timezone.utc).isoformat()


def spare_kib(path):
    total, _, free = shutil.disk_usage(path)
    spare = free - max(total // 5, 3 * 1024**3)
    require(spare >= 1024)
    return spare // 1024


def report():
    env = os.environ
    data = {k: env.get(k) for k in (
        "sha", "backend", "frontend", "run", "attempt", "old_backend", "old_frontend",
        "old_backend_sha", "old_frontend_sha", "schema_before", "schema_target", "migration",
        "backup", "phase", "health", "result", "rollback", "recovery")}
    data.update(committed=iso(env["commit"]), started=iso(env["start"]), ready=None,
                commit_to_ready_seconds=None, counted=False)
    history = Path(env["state"]) / "history"
    if env["result"] == "success":
        now = int(time.time())
        elapsed = now - int(env["commit"])
        records = (json.loads(p.read_text()) for p in history.glob("*.json"))
        repeated = any(r["sha"] == env["sha"] and r["result"] == "success" for r in records)
        data.update(ready=iso(now), commit_to_ready_seconds=elapsed if elapsed >= 0 else None,
                    counted=not repeated and (env["old_backend_sha"], env["old_frontend_sha"])
                    != (env["sha"], env["sha"]))
    output = json.dumps(data, sort_keys=True)
    path = history / (env["run"] + "-" + env["attempt"] + ".json")
    temp = path.with_suffix(".tmp")
    temp.write_text(output + "\n")
    temp.replace(path)
    print(output)


if __name__ == "__main__":
    cmd, *args = sys.argv[1:]
    if cmd == "preflight":
        preflight()
    elif cmd == "info":
        print(*inventory(json.load(sys.stdin)))
    elif cmd == "image":
        image(*args)
    elif cmd == "smoke":
        print(smoke(*args))
    elif cmd == "space":
        for path in (".", args[0]):
            spare_kib(path)
    elif cmd == "backup-limit":
        print(spare_kib(Path(os.environ["state"]) / "backups"))
    elif cmd == "report":
        report()
    else:
        sys.exit(1)
