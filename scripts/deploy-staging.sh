#!/usr/bin/env bash
# Run inside the fresh release directory. Only sanitized JSON may reach SSH.
set -Eeuo pipefail
umask 077
exec 3>&1 >/dev/null 2>&1
[[ $# == 8 && $1 =~ ^[a-f0-9]{40}$ && $2 =~ ^sha256:[a-f0-9]{64}$ && $3 =~ ^sha256:[a-f0-9]{64}$ ]]
[[ $4 =~ ^[1-9][0-9]*$ && $5 =~ ^[1-9][0-9]*$ && $6 =~ ^[0-9]+$ && $7 =~ ^[0-9]+$ ]]
[[ $8 == https://edusharehcmute.space ]]
export sha=$1 backend=$2 frontend=$3 run=$4 attempt=$5 commit=$6 start=$7 url=$8
unset BACKEND_IMAGE FRONTEND_IMAGE COMPOSE_FILE COMPOSE_PROFILES
release=$(pwd -P)
root=$(cd ../../.. && pwd -P)
state="$root/.deploy"
id="$sha-$run-$attempt"
[[ "$release" == "$state/releases/$id" ]]
export state root old="$root"
export backend_ref="ghcr.io/huy2222/edushare-backend@$backend"
export frontend_ref="ghcr.io/huy2222/edushare-frontend@$frontend"
export result=failed phase=lock health=not-run rollback=not-needed migration=not-run backup=not-needed recovery=none
export old_backend old_frontend old_backend_sha old_frontend_sha schema_before schema_target
mkdir -p "$state/history" "$state/backups"
helper() { python3 -B scripts/staging.py "$@"; }
dc() {
  local dir=$1
  shift
  local -a files=(--env-file "$root/.env.ec2")
  if [[ "$dir" != "$root" ]]; then files+=(--env-file "$dir/images.env"); fi
  timeout -k 10s 240s docker compose -p edushare-ec2 "${files[@]}" \
    -f "$dir/compose.yaml" -f "$dir/compose.ec2.yaml" "$@"
}
flyway() { dc "$release" run --rm --no-deps -T flyway -outputType=json "$@"; }
versions() { flyway info | helper info; }
validate_inventory() {
  if [[ "$schema_before" == "$schema_target" ]]; then
    flyway validate
  else
    flyway -ignoreMigrationPatterns=versioned:pending validate
  fi
}
activate() {
  dc "$1" up -d --no-deps --no-build --pull never --wait --wait-timeout 180 backend frontend
}

# Require the same containers and restart counters across the stability window.
probe() {
  local tries sample
  for tries in 1 2 3 4 5; do
    sample=$(timeout 35s python3 -B scripts/staging.py smoke "$1" "$2") || sample=timeout
    if [[ "$sample" == 'ok '* ]]; then
      snapshot=$sample
      return 0
    fi
    health=${sample:-probe-error}
    if (( tries < 5 )); then sleep 5; fi
  done
  return 1
}

finish() {
  local rc=$? failure=$health
  trap - EXIT INT TERM HUP
  if (( rc != 0 )); then
    result=failed
    if [[ $recovery == required && $migration == unchanged ]]; then
      rollback=blocked-schema
      # Only a verified unchanged schema permits an automatic app rollback.
      if [[ "$(versions)" == "$inventory" ]] && validate_inventory; then
        rollback=failed
        if activate "$old" && probe "$old_backend" "$old_frontend"; then
          rollback=restored
          recovery=none
          rm -- "$state/in-progress"
        fi
      fi
      health=$failure
    elif [[ $recovery == required ]]; then
      rollback=blocked-schema
    fi
  fi
  helper report >&3
  exit "$rc"
}
trap finish EXIT
trap 'exit 1' INT TERM HUP
exec 9>"$state/lock"
flock -n 9
phase="recovery-check"
if [[ -e "$state/in-progress" ]]; then recovery=required; exit 1; fi
if [[ -L "$state/current" ]]; then
  old=$(readlink -e "$state/current")
  [[ "$old" == "$state/releases/"* && -f "$old/images.env" ]]
  phase=stale-run
  [[ "${old##*/}" =~ ^[a-f0-9]{40}-([1-9][0-9]*)-[1-9][0-9]*$ ]]
  (( run >= BASH_REMATCH[1] ))
else
  [[ ! -e "$state/current" ]]
fi
phase=prerequisites
for tool in docker python3 gzip sha256sum timeout; do command -v "$tool"; done
[[ -f "$root/.env.ec2" && -r "$root/.env.ec2" && -w "$state" ]]
docker compose version
docker_root=$(docker info --format '{{.DockerRootDir}}')
phase=disk
helper space "$docker_root"
sql=backend/edushare/src/main/resources/db/verified
[[ -f "$sql/B28__verified_schema.sql" ]]
chmod 755 "$sql"
chmod 644 docker/mysql/init-app.sh frontend/nginx/https.conf "$sql"/*.sql
printf 'BACKEND_IMAGE=%s\nFRONTEND_IMAGE=%s\n' "$backend_ref" "$frontend_ref" > images.tmp
mv images.tmp images.env

phase=compose-and-live-state
initial=$(helper preflight)
read -r old_backend old_frontend old_backend_sha old_frontend_sha cli <<< "$initial"
phase=pull-and-verify
for ref in "$backend_ref" "$frontend_ref"; do
  timeout 150s docker pull "$ref"
  helper image "$ref" "$sha"
done
docker image inspect "$cli" || timeout 150s docker pull "$cli"
helper space "$docker_root"
phase=flyway-info
inventory=$(versions)
read -r schema_before schema_target <<< "$inventory"
phase=flyway-validate
validate_inventory
phase=recheck
[[ "$(helper preflight)" == "$initial" ]]
printf 'directory=%s\nbackend=%s\nfrontend=%s\nbackend_sha=%s\nfrontend_sha=%s\nschema=%s\n' \
  "$old" "$old_backend" "$old_frontend" "$old_backend_sha" "$old_frontend_sha" "$schema_before" > previous.txt
migration=unchanged
printf '%s\n' "$id" > "$state/in-progress"
recovery=required
if [[ "$schema_before" != "$schema_target" ]]; then
  phase=stop-writer
  dc "$old" stop -t 45 backend
  phase=backup
  backup=failed
  dump="$state/backups/$id.sql.gz"
  limit=$(helper backup-limit)
  [[ $limit =~ ^[1-9][0-9]*$ ]]
  # The password is expanded inside MySQL, never in the host command line.
  # shellcheck disable=SC2016
  dc "$old" exec -T mysql sh -ec '
    export MYSQL_PWD="$MYSQL_PASSWORD"
    exec mysqldump --single-transaction --quick --hex-blob --no-tablespaces \
      --set-gtid-purged=OFF --default-character-set=utf8mb4 --routines --events --triggers \
      -u "$MYSQL_USER" edushare' | (ulimit -f "$limit" && exec gzip -1) > "$dump.partial"
  gzip -t "$dump.partial"
  gzip -dc "$dump.partial" | tail -n 3 | grep -q '^-- Dump completed'
  mv "$dump.partial" "$dump"
  sha256sum "$dump" > "$dump.sha256"
  sha256sum -c "$dump.sha256"
  backup=verified
  helper space "$docker_root"
  phase=migration
  [[ "$(versions)" == "$inventory" ]]
  migration=uncertain
  flyway migrate
  flyway validate
  [[ "$(versions)" == "$schema_target $schema_target" ]]
  migration=applied
fi
phase=activate
activate "$release"
phase=smoke
probe "$backend_ref" "$frontend_ref"
first=$snapshot
phase=stability
health=waiting
sleep 120
probe "$backend_ref" "$frontend_ref"
health=restarted
[[ "$first" == "$snapshot" ]]
health=stable
phase=record
ln -s "$release" "$state/current-$id"
mv -Tf "$state/current-$id" "$state/current"
recovery=none
rm -- "$state/in-progress"
phase=complete
result=success
