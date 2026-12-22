#!/bin/sh
# Runs one turn: trial.sh <trial folder> <prompt> [claude options]. See journeys/tickets.md.
# Looks at the result, offline and without a login: trial.sh <trial folder> --inspect <command>.
set -eu
trial=$(realpath "$1") prompt=$2 here=$(dirname "$(realpath "$0")") lab=/tmp/lab network=''
shift 2
mkdir -p "$trial/bin" "$trial/home"
printf '#!/bin/sh\nexec sh %s/linear.sh %s/real-linear %s/state/linear.json "$@"\n' $lab $lab $lab >"$trial/bin/linear"
printf '#!/bin/sh\nexec node %s/github.ts %s/state "$@"\n' $lab $lab >"$trial/bin/gh"
chmod +x "$trial/bin/linear" "$trial/bin/gh"
echo 'nameserver 169.254.1.53' >"$trial/resolv.conf"

if [ "$prompt" = --inspect ]; then
  set -- --unshare-net --ro-bind "$trial" $lab --chdir $lab/project sh -c "$1"
else
  login=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/.credentials.json
  real=$(realpath "$(command -v linear)")
  # The trial reaches the internet but no service on this machine, and the fake covers the real CLI.
  network='pasta --quiet --config-net --tcp-ports none --udp-ports none --tcp-ns none --udp-ns none
    --no-map-gw --dns-forward 169.254.1.53 --'
  set -- --bind "$trial" $lab --ro-bind "$real" $lab/real-linear --ro-bind "$trial/bin/linear" "$real" \
    --ro-bind "$here/linear.sh" $lab/linear.sh --ro-bind "$here/../../runner/github.ts" $lab/github.ts \
    --ro-bind "$(realpath "$(command -v claude)")" $lab/bin/claude \
    --bind "$login" $lab/profile/.credentials.json --chdir $lab/project \
    claude -p --model claude-opus-5-5 --effort high --permission-mode bypassPermissions \
    --settings '{"disableBundledSkills":true}' --strict-mcp-config --disallowedTools WebFetch WebSearch \
    --output-format stream-json --verbose "$@" -- "$prompt"
  exec >>"$trial/trace.jsonl"
fi

# shellcheck disable=SC2086 # The network command is split into words on purpose.
exec $network bwrap --die-with-parent --unshare-user --uid 1000 --gid 1000 --unshare-pid \
  --unshare-ipc --unshare-uts --new-session --dev /dev --proc /proc --tmpfs /tmp --tmpfs /home \
  --ro-bind /usr /usr --ro-bind /bin /bin --ro-bind-try /lib /lib --ro-bind-try /lib64 /lib64 \
  --ro-bind-try /nix/store /nix/store --ro-bind-try /run/current-system/sw /run/current-system/sw \
  --ro-bind-try /etc/passwd /etc/passwd --ro-bind-try /etc/group /etc/group \
  --ro-bind-try /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt \
  --ro-bind "$trial/resolv.conf" /etc/resolv.conf --clearenv --setenv HOME $lab/home \
  --setenv CLAUDE_CONFIG_DIR $lab/profile --setenv LANG C.UTF-8 \
  --setenv SSL_CERT_FILE /etc/ssl/certs/ca-certificates.crt \
  --setenv PATH "$lab/bin:/run/current-system/sw/bin:/usr/bin:/bin" \
  --setenv GIT_AUTHOR_NAME 'Lab Dev' --setenv GIT_AUTHOR_EMAIL dev@lab.invalid \
  --setenv GIT_COMMITTER_NAME 'Lab Dev' --setenv GIT_COMMITTER_EMAIL dev@lab.invalid \
  --setenv GIT_CONFIG_COUNT 1 --setenv GIT_CONFIG_KEY_0 "url.$lab/origin.git.insteadOf" \
  --setenv GIT_CONFIG_VALUE_0 https://github.com/lab/notes.git "$@"
