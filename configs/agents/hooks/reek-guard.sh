#!/bin/sh
# PreToolUse(Bash) hook: in a reek project (reek.toml at the root or in reekcfg/ of the cwd or
# any parent), deny a build tool run directly on the host and point at reek, the entrypoint to
# the shared build sandbox. Going around reek is the user's call: once they approve, the
# command passes when prefixed with REEK_DIRECT=1. Inside the reek runtime container
# (REEK_CONTAINER=1) tools already run in the sandbox.
set -eu

[ "${REEK_CONTAINER:-}" = "1" ] && exit 0

input=$(cat)

cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')
[ -n "$cmd" ] || exit 0
case "$cmd" in *REEK_DIRECT=1*) exit 0 ;; esac

# A tool only where a command can start: line start or after a separator, past sudo and
# VAR=value prefixes.
start='(^|[;&|(`]|\$\()[[:space:]]*(sudo[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
tools='(\./)?pants|cargo|rustc|pytest|tox|pip3?|uv|poetry|go|npm|npx|pnpm|yarn|bun|make|ruff|mypy|black|tilt'
python_m='python3?[[:space:]]+-m[[:space:]]+(pytest|pip|build|mypy|ruff|black)'
docker='docker[[:space:]]+(build|buildx|compose[[:space:]]+build)'
# A reek invocation's own arguments run in the sandbox, quoted scripts included
# (`reek exec sh -c 'cargo test && cargo doc'`), so they are not scanned.
reek_args="reek([[:space:]]+([^;&|\`\$()'\"]|'[^']*'|\"[^\"]*\")*)?"
tool=$(printf '%s' "$cmd" |
  sed -E "s#$start$reek_args#\\1reek#g" |
  grep -Eo -m1 "$start(($tools)|$python_m|$docker)([[:space:]]|\$)" |
  head -n1 | sed -E "s/$start//; s/[[:space:]]+\$//" || true)
[ -n "$tool" ] || exit 0

dir=$(printf '%s' "$input" | jq -r '.cwd // empty')
[ -n "$dir" ] || dir=$PWD
while :; do
  [ -f "$dir/reek.toml" ] || [ -f "$dir/reekcfg/reek.toml" ] && break
  [ "$dir" = "/" ] || [ -z "$dir" ] && exit 0
  dir=$(dirname "$dir")
done

jq -n --arg tool "$tool" '{
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: ("This is a reek project: `" + $tool + "` on the host runs outside the reek/Pants sandbox. Use reek instead (`reek test|build|lint|fmt|publish <targets>`, `reek ci run`, `reek pants <goal>`, `reek tilt`, `reek kube`; see `reek --help`). If reek cannot do this, stop and ask the user; only after they approve, rerun the command prefixed with `REEK_DIRECT=1`.")
  }
}'
