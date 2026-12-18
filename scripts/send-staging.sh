#!/usr/bin/env bash
# Runs only on the GitHub-hosted runner. No server credentials in the archive.
set -Eeuo pipefail
umask 077
private_key=$EC2_SSH_KEY
unset EC2_SSH_KEY
start=$(date +%s)
report="$RUNNER_TEMP/deployment.json"
work=$(mktemp -d "$RUNNER_TEMP/staging.XXXXXXXX")
trap 'rm -f -- "$work/key" "$work/known_hosts" "$work/result" "$work/release.tar"; rmdir "$work"' EXIT
trap 'exit 1' INT TERM HUP

fallback() {
  jq -n --arg phase "$1" --arg sha "$GITHUB_SHA" --arg run "$GITHUB_RUN_ID" \
    --arg attempt "$GITHUB_RUN_ATTEMPT" --arg backend "$BACKEND_DIGEST" \
    --arg frontend "$FRONTEND_DIGEST" --argjson start "$start" --argjson commit "${commit:-null}" \
    '{result:"failed",phase:$phase,sha:$sha,run:$run,attempt:$attempt,
      backend:$backend,frontend:$frontend,started:($start|todateiso8601),
      committed:($commit|if . then todateiso8601 else null end),ready:null,
      health:"unknown",rollback:"unknown",counted:false}' > "$report"
}

fallback inputs
[[ "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == refs/heads/dev ]]
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
[[ "$GITHUB_RUN_ID" =~ ^[0-9]+$ && "$GITHUB_RUN_ATTEMPT" =~ ^[0-9]+$ ]]
[[ "$BACKEND_DIGEST" =~ ^sha256:[0-9a-f]{64}$ && "$FRONTEND_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]
commit=$(git show -s --format=%ct "$GITHUB_SHA")
[[ "$commit" =~ ^[0-9]+$ ]]
fallback staging-configuration
url=${STAGING_URL%/}
[[ "$url" == https://edusharehcmute.space && "$DEPLOY_PATH" == /opt/edushare ]]
[[ "$EC2_USER" == ubuntu && "$EC2_PORT" == 22 ]]
[[ "$EC2_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]]
[[ "$EC2_SSH_HOST_KEY" =~ ^ssh-ed25519[[:blank:]]+([A-Za-z0-9+/]+=*)([[:blank:]][^[:cntrl:]]*)?$ ]]
printf '%s ssh-ed25519 %s\n' "$EC2_HOST" "${BASH_REMATCH[1]}" > "$work/known_hosts"
printf '%s\n' "${private_key//$'\r'/}" > "$work/key"
unset private_key
ssh-keygen -lf "$work/known_hosts" >/dev/null 2>&1
ssh-keygen -y -P '' -f "$work/key" >/dev/null 2>&1

fallback archive
git archive --format=tar --output="$work/release.tar" "$GITHUB_SHA" -- \
  scripts/deploy-staging.sh scripts/staging.py compose.yaml compose.ec2.yaml \
  docker/mysql/init-app.sh frontend/nginx/https.conf backend/edushare/src/main/resources/db/verified

fallback ssh-or-interrupted
# SSH passes a command string to the remote shell. All dynamic words above are allowlisted.
release="$DEPLOY_PATH/.deploy/releases/$GITHUB_SHA-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
remote="set -eu; umask 077; cd $DEPLOY_PATH; mkdir -p .deploy/releases; mkdir $release; cd $release;
tar --no-same-owner -xf -; exec bash scripts/deploy-staging.sh $GITHUB_SHA $BACKEND_DIGEST $FRONTEND_DIGEST $GITHUB_RUN_ID $GITHUB_RUN_ATTEMPT $commit $start $url"
rc=0
ssh -F /dev/null -p "$EC2_PORT" -i "$work/key" -o BatchMode=yes -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$work/known_hosts" \
  -o GlobalKnownHostsFile=/dev/null -o HostKeyAlgorithms=ssh-ed25519 \
  -o ConnectTimeout=12 -o ServerAliveInterval=15 -o ServerAliveCountMax=3 \
  "$EC2_USER@$EC2_HOST" "$remote" < "$work/release.tar" > "$work/result" 2>/dev/null || rc=$?
if (( rc == 255 )); then
  echo '::error::SSH unavailable or interrupted. Check EC2 power, network, port 22, pinned host key and authentication. Check the host journal before retrying.'
  exit 1
fi
if ! jq -es --arg sha "$GITHUB_SHA" --arg run "$GITHUB_RUN_ID" --arg attempt "$GITHUB_RUN_ATTEMPT" \
  --arg b "$BACKEND_DIGEST" --arg f "$FRONTEND_DIGEST" \
  'length == 1 and (.[0] | .sha == $sha and .run == $run and .attempt == $attempt and
   .backend == $b and .frontend == $f and (.result == "failed" or .result == "success"))' \
  "$work/result" >/dev/null 2>&1; then
  echo '::error::No valid matching deployment report. Check remote prerequisites and .deploy/history.'
  exit 1
fi
mv "$work/result" "$report"
if (( rc != 0 )); then
  echo '::error::Staging deployment failed. Check phase, health, rollback and recovery in the job summary.'
  exit 1
fi
jq -e '.result == "success" and .health == "stable" and .ready != null' "$report" >/dev/null
