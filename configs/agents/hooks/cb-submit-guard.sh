#!/bin/sh
# PreToolUse(Bash) hook: deny an agent's `cb submit` that lacks a name, title, description or
# label, so every conveyor-belt request is legible to the reviewer. `-f/--file` (fields live in
# the file) and `--dry-run` (nothing is created) pass.
set -eu

input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')

# A submit only where a command can start (line start, or after a separator), and only as cb's
# own subcommand: after nothing but global options. `cb plan submit` and a "submit" among another
# subcommand's arguments create no Request.
globals='((--context|--namespace|--console|-n)[[:space:]]+[^[:space:];&|]+|-[^[:space:];&|]*)[[:space:]]+'
submit=$(printf '%s' "$cmd" |
  grep -Eo '(^|[;&|(`]|\$\()[[:space:]]*cb[[:space:]]+('"$globals"')*submit([[:space:]][^;&|]*)?' || true)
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
    permissionDecisionReason: ("`cb submit` is missing:" + $missing + ". Add them, and link related requests; see the conveyor-belt section of your instructions.")
  }
}'
