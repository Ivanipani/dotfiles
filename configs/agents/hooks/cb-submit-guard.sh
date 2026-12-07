#!/bin/sh
# PreToolUse(Bash) hook: deny an agent's `cb submit` that lacks a name, title, description or
# label, so every conveyor-belt request is legible to the reviewer. `-f/--file` (fields live in
# the file) and `--dry-run` (nothing is created) pass.
set -eu

input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')

# A submit only where a command can start: line start, or after a separator.
submit=$(printf '%s' "$cmd" |
  grep -Eo '(^|[;&|(`]|\$\()[[:space:]]*cb[[:space:]]([^;&|]*[[:space:]])?submit([[:space:]][^;&|]*)?' || true)
[ -n "$submit" ] || exit 0

has() { printf '%s' "$submit" | grep -Eq -e "[[:space:]]$1([=[:space:]]|\$)"; }
has '(-f|--file|--dry-run)' && exit 0

missing=
for flag in name title description label; do
  has "--$flag" || missing="$missing --$flag"
done
[ -n "$missing" ] || exit 0

jq -n --arg missing "$missing" '{
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: ("`cb submit` is missing:" + $missing + ". Every submission needs a meaningful --name (short, unique, kebab-case), --title (what changes, for the reviewer), --description (markdown: what and why), and at least one --label k=v (e.g. repo=, kind=, agent=<set>). Also link related requests with --depends-on / --follows-up / --relates when any exist, and set --priority when it is not medium. See AGENTS.md.")
  }
}'
