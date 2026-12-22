"""Shared agent configuration and hook behavior."""

import json
import os
import subprocess
from pathlib import Path

import pytest

from dot import reconcile
from dot.actions import Status


def test_shared_agent_install(host, ctx, modules):
    selected = [m for m in modules if m.name in {"claude", "codex"}]
    items = reconcile.build(selected, host)
    reconcile.apply(reconcile.check(items, ctx), ctx)
    home = host.home
    shared = host.repo / "configs/agents"
    for path in (".claude/CLAUDE.md", ".codex/AGENTS.md"):
        assert (home / path).resolve() == shared / "AGENTS.md"
    for path in (".claude/skills", ".agents/skills"):
        assert (home / path).resolve() == shared / "skills"
    for client in ("claude", "codex"):
        assert (home / f".{client}/hooks").resolve() == shared / "hooks"
    claude = json.loads((home / ".claude/settings.json").read_text())
    codex = json.loads((home / ".codex/hooks.json").read_text())
    assert not (home / ".claude/settings.json").is_symlink()
    assert (home / ".codex/hooks.json").is_symlink()
    assert not (home / ".codex/config.toml").exists()
    for event in ("SessionStart", "PreToolUse"):
        claude_groups = [g for g in claude["hooks"][event] if "_tag" not in g]
        normalized = (
            str(claude_groups)
            .replace(".claude", ".codex")
            .replace("claude-code", "codex")
            .replace("--agent claude", "--agent codex")
        )
        assert normalized == str(codex["hooks"][event])
    assert "Notification" not in codex["hooks"]
    assert {"PermissionRequest", "SubagentStop", "Stop"} <= codex["hooks"].keys()
    for config in (claude, codex):
        for groups in config["hooks"].values():
            for group in groups:
                for hook in group["hooks"]:
                    command = hook["command"].replace("$HOME", str(home))
                    if command.startswith('"'):  # skip inline shell commands
                        assert os.path.isfile(command.split('"')[1])
    assert all(c.drift.status == Status.OK for c in reconcile.check(items, ctx))


@pytest.mark.parametrize(
    "command,blocked", [("git status", True), ("jj git fetch", False), ("jj status", False)]
)
def test_guard(repo, tmp_path, command, blocked):
    fake_jj = tmp_path / "jj"
    fake_jj.write_text("#!/bin/sh\nexit 0\n")
    fake_jj.chmod(0o755)
    result = subprocess.run(
        [str(repo / "configs/agents/hooks/jj-guard.sh")],
        input=json.dumps({"cwd": str(tmp_path), "tool_input": {"command": command}}),
        text=True,
        capture_output=True,
        check=True,
        env={**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}"},
    )
    if blocked:
        assert json.loads(result.stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"
    else:
        assert result.stdout == ""


def _run_cb_guard(repo, tmp_path, command, enrolled="Ivanipani/edifice", origin=None):
    """GIVEN a jj repo with `origin`, and `enrolled` listed for conveyor-belt; WHEN the hook sees `command`."""
    origin = origin or "git@github.com:Ivanipani/edifice.git"
    fake_jj = tmp_path / "jj"
    fake_jj.write_text(f"#!/bin/sh\necho 'origin {origin}'\n")
    fake_jj.chmod(0o755)
    if enrolled is not None:
        config = tmp_path / "config/conveyor-belt"
        config.mkdir(parents=True)
        (config / "repos").write_text(f"# enrolled\n{enrolled}\n")
    result = subprocess.run(
        [str(repo / "configs/agents/hooks/cb-guard.sh")],
        input=json.dumps({"cwd": str(tmp_path), "tool_input": {"command": command}}),
        text=True,
        capture_output=True,
        check=True,
        env={
            **os.environ,
            "PATH": f"{tmp_path}:{os.environ['PATH']}",
            "XDG_CONFIG_HOME": str(tmp_path / "config"),
        },
    )
    return result.stdout


@pytest.mark.parametrize(
    "command",
    [
        "jj git push -b main",
        "jj git push --bookmark main",
        "jj git push --bookmark=main",
        "jj git push --named main=@-",
        "jj git push -b exact:main",
        "jj git push --all",
        "jj git push --tracked",
        "jj git push",
        "jj bookmark set main -r @- && jj git push -b main",
        "jj -R . git push -b main",
    ],
)
def test_cb_guard_denies_a_push_of_main_in_an_enrolled_repo(repo, tmp_path, command):
    # GIVEN an enrolled repo WHEN an agent pushes main THEN the push is denied
    stdout = _run_cb_guard(repo, tmp_path, command)
    assert json.loads(stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"


@pytest.mark.parametrize(
    "command",
    [
        "jj git push -b agent/x/fix",
        "jj git push --named agent/x/fix=@-",
        "jj git push --named cb/agent/1=main",
        "jj git push -c @-",
        "jj git fetch",
        "jj log -r main",
        "echo jj git push -b main",
    ],
)
def test_cb_guard_allows_commands_that_do_not_push_main(repo, tmp_path, command):
    # GIVEN an enrolled repo WHEN an agent runs something that does not push main THEN it passes
    assert _run_cb_guard(repo, tmp_path, command) == ""


def test_cb_guard_allows_a_push_of_main_in_a_repo_that_is_not_enrolled(repo, tmp_path):
    # GIVEN a repo conveyor-belt does not own WHEN an agent pushes main THEN it passes
    stdout = _run_cb_guard(repo, tmp_path, "jj git push -b main", enrolled="Ivanipani/other")
    assert stdout == ""


def test_cb_guard_does_nothing_without_an_enrolment_file(repo, tmp_path):
    # GIVEN no conveyor-belt enrolment file WHEN an agent pushes main THEN it passes
    assert _run_cb_guard(repo, tmp_path, "jj git push -b main", enrolled=None) == ""


def test_cb_guard_matches_an_https_origin(repo, tmp_path):
    # GIVEN an enrolled repo cloned over https WHEN an agent pushes main THEN the push is denied
    stdout = _run_cb_guard(
        repo, tmp_path, "jj git push -b main", origin="https://github.com/Ivanipani/edifice"
    )
    assert json.loads(stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"


def _run_reek_guard(repo, tmp_path, command, config="reekcfg/reek.toml", cwd=".", env=None):
    """GIVEN a project holding `config`; WHEN the hook sees `command` run from `cwd`."""
    if config is not None:
        (tmp_path / config).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / config).touch()
    (tmp_path / cwd).mkdir(parents=True, exist_ok=True)
    environ = {k: v for k, v in os.environ.items() if k != "REEK_CONTAINER"}
    return subprocess.run(
        [str(repo / "configs/agents/hooks/reek-guard.sh")],
        input=json.dumps({"cwd": str(tmp_path / cwd), "tool_input": {"command": command}}),
        text=True,
        capture_output=True,
        check=True,
        env={**environ, **(env or {})},
    ).stdout


@pytest.mark.parametrize(
    "command",
    [
        "pants test ::",
        "./pants lint ::",
        "cargo test -p reek",
        "pytest tests/",
        "python3 -m pytest tests/",
        "uv run pytest",
        "docker build -t app .",
        "make build",
        "RUST_LOG=debug cargo build",
        "cd src && cargo check",
        "reek lint && cargo clippy",
        "jj status\ncargo fmt",
    ],
)
def test_reek_guard_denies_a_host_build_tool_in_a_reek_project(repo, tmp_path, command):
    # GIVEN a reek project WHEN an agent runs a build tool on the host THEN it is denied
    stdout = _run_reek_guard(repo, tmp_path, command)
    assert json.loads(stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"


@pytest.mark.parametrize(
    "command",
    [
        "reek test src/::",
        "reek pants check ::",
        "reek session shell -- cargo test",
        "jj diff",
        "docker ps",
        "echo cargo test",
        "rg cargo Cargo.toml",
    ],
)
def test_reek_guard_allows_reek_and_non_build_commands(repo, tmp_path, command):
    # GIVEN a reek project WHEN an agent runs reek or a non-build command THEN it passes
    assert _run_reek_guard(repo, tmp_path, command) == ""


def test_reek_guard_names_the_denied_tool_in_its_reason(repo, tmp_path):
    # GIVEN a reek project WHEN a build tool is denied THEN the reason names that tool
    stdout = _run_reek_guard(repo, tmp_path, "FOO=1 cargo test")
    reason = json.loads(stdout)["hookSpecificOutput"]["permissionDecisionReason"]
    assert "`cargo`" in reason


def test_reek_guard_allows_a_build_tool_prefixed_with_the_approval_marker(repo, tmp_path):
    # GIVEN a reek project WHEN the command carries REEK_DIRECT=1 THEN it passes
    assert _run_reek_guard(repo, tmp_path, "REEK_DIRECT=1 cargo test") == ""


def test_reek_guard_allows_build_tools_outside_a_reek_project(repo, tmp_path):
    # GIVEN a project without reek.toml WHEN an agent runs a build tool THEN it passes
    assert _run_reek_guard(repo, tmp_path, "cargo test", config=None) == ""


def test_reek_guard_finds_a_root_reek_toml_from_a_subdirectory(repo, tmp_path):
    # GIVEN reek.toml at the project root WHEN a build tool runs in a subdirectory THEN it is denied
    stdout = _run_reek_guard(repo, tmp_path, "cargo test", config="reek.toml", cwd="src/lib")
    assert json.loads(stdout)["hookSpecificOutput"]["permissionDecision"] == "deny"


def test_reek_guard_allows_build_tools_inside_the_reek_runtime_container(repo, tmp_path):
    # GIVEN the reek runtime container WHEN a build tool runs THEN it passes
    assert _run_reek_guard(repo, tmp_path, "cargo test", env={"REEK_CONTAINER": "1"}) == ""


def test_stop_does_not_loop(repo):
    result = subprocess.run(
        [str(repo / "configs/agents/hooks/jj-commit.sh")],
        input='{"stop_hook_active": true}',
        text=True,
        capture_output=True,
        check=True,
    )
    assert result.stdout == ""


def _run_reek_check(repo, tmp_path, lint_exit, config="reek.toml"):
    for name, body in {
        "jj": f'case "$1" in root) echo {tmp_path};; diff) echo a.py;; esac',
        "reek": f'[ "$1" = lint ] && {{ echo "bad finding"; exit {lint_exit}; }}; exit 0',
    }.items():
        executable = tmp_path / name
        executable.write_text(f"#!/bin/sh\n{body}\n")
        executable.chmod(0o755)
    if config:
        (tmp_path / config).parent.mkdir(exist_ok=True)
        (tmp_path / config).write_text("")
    (tmp_path / "a.py").write_text("")
    return subprocess.run(
        [str(repo / "configs/agents/hooks/reek-check.sh")],
        input=json.dumps({"cwd": str(tmp_path)}),
        text=True,
        capture_output=True,
        check=True,
        env={**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}"},
    )


def test_reek_check_blocks_when_lint_fails(repo, tmp_path):
    result = _run_reek_check(repo, tmp_path, lint_exit=1)
    assert json.loads(result.stdout)["decision"] == "block"
    assert "bad finding" in json.loads(result.stdout)["reason"]


def test_reek_check_allows_stop_when_lint_passes(repo, tmp_path):
    assert _run_reek_check(repo, tmp_path, lint_exit=0).stdout == ""


def test_reek_check_skips_projects_without_reek_toml(repo, tmp_path):
    assert _run_reek_check(repo, tmp_path, lint_exit=1, config=None).stdout == ""


def test_reek_check_finds_config_in_reekcfg_dir(repo, tmp_path):
    result = _run_reek_check(repo, tmp_path, lint_exit=1, config="reekcfg/reek.toml")
    assert json.loads(result.stdout)["decision"] == "block"


# --- quota guard / handoff -------------------------------------------------

FUTURE = 4_000_000_000
PAST = 1_000_000_000


def _hook(repo, tmp_path, script, payload, *args):
    return subprocess.run(
        [str(repo / "configs/agents/hooks" / script), *args],
        input=json.dumps({"cwd": str(tmp_path), "session_id": "s1", **payload}),
        text=True,
        capture_output=True,
        check=True,
        env={**os.environ, "AGENT_STATE_DIR": str(tmp_path / "state")},
    )


def _claude_quota(tmp_path, used, resets_at=FUTURE):
    cache = tmp_path / "state/quota/claude.json"
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(
        json.dumps({"five_hour": {"used_percentage": used, "resets_at": resets_at}})
    )


def _codex_transcript(tmp_path, used, resets_at=FUTURE, with_limits=True):
    event = {"type": "event_msg", "payload": {"type": "token_count", "info": {}}}
    if with_limits:
        event["payload"]["rate_limits"] = {
            "primary": {"used_percent": used, "resets_at": resets_at},
            "secondary": {"used_percent": 1.0, "resets_at": FUTURE},
        }
    transcript = tmp_path / "rollout.jsonl"
    transcript.write_text(json.dumps(event) + "\n")
    return str(transcript)


def _write_handoff(repo, tmp_path):
    script = f'. "{repo}/configs/agents/hooks/agent-state.sh"; handoff_path "{tmp_path}"'
    path = subprocess.run(
        ["sh", "-c", script],
        text=True,
        capture_output=True,
        check=True,
        env={**os.environ, "AGENT_STATE_DIR": str(tmp_path / "state")},
    ).stdout.strip()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write("work")
    return Path(path)


def _claude_guard(repo, tmp_path, event="PostToolUse", **payload):
    return _hook(repo, tmp_path, "quota-guard.sh", {"hook_event_name": event, **payload}, "claude")


def test_quota_guard_nudges_when_claude_usage_is_over_threshold(repo, tmp_path):
    _claude_quota(tmp_path, 94.0)
    output = json.loads(_claude_guard(repo, tmp_path).stdout)["hookSpecificOutput"]
    assert output["hookEventName"] == "PostToolUse"
    assert "94%" in output["additionalContext"]
    assert "handoff" in output["additionalContext"]


def test_quota_guard_is_silent_when_claude_usage_is_under_threshold(repo, tmp_path):
    _claude_quota(tmp_path, 40.0)
    assert _claude_guard(repo, tmp_path).stdout == ""


def test_quota_guard_ignores_a_claude_window_that_already_reset(repo, tmp_path):
    _claude_quota(tmp_path, 99.0, resets_at=PAST)
    assert _claude_guard(repo, tmp_path).stdout == ""


def test_quota_guard_is_silent_when_claude_quota_was_never_cached(repo, tmp_path):
    assert _claude_guard(repo, tmp_path).stdout == ""


def test_quota_guard_nudges_only_once_per_session(repo, tmp_path):
    _claude_quota(tmp_path, 94.0)
    _claude_guard(repo, tmp_path)
    assert _claude_guard(repo, tmp_path).stdout == ""


def test_quota_guard_respects_threshold_override(repo, tmp_path, monkeypatch):
    _claude_quota(tmp_path, 40.0)
    monkeypatch.setenv("AGENT_QUOTA_THRESHOLD", "30")
    assert _claude_guard(repo, tmp_path).stdout != ""


def test_quota_guard_blocks_stop_when_no_handoff_was_written(repo, tmp_path):
    _claude_quota(tmp_path, 94.0)
    result = json.loads(_claude_guard(repo, tmp_path, event="Stop", stop_hook_active=False).stdout)
    assert result["decision"] == "block"
    assert "handoff" in result["reason"]


def test_quota_guard_allows_stop_once_handoff_is_newer_than_the_nudge(repo, tmp_path):
    _claude_quota(tmp_path, 94.0)
    _claude_guard(repo, tmp_path)
    handoff = _write_handoff(repo, tmp_path)
    os.utime(handoff, (FUTURE, FUTURE))
    assert _claude_guard(repo, tmp_path, event="Stop", stop_hook_active=False).stdout == ""


def test_quota_guard_does_not_loop_on_stop_retry(repo, tmp_path):
    _claude_quota(tmp_path, 94.0)
    assert _claude_guard(repo, tmp_path, event="Stop", stop_hook_active=True).stdout == ""


def test_quota_guard_is_silent_on_stop_when_usage_is_under_threshold(repo, tmp_path):
    _claude_quota(tmp_path, 10.0)
    assert _claude_guard(repo, tmp_path, event="Stop", stop_hook_active=False).stdout == ""


def _codex_guard(repo, tmp_path, transcript, event="PostToolUse"):
    return _hook(
        repo,
        tmp_path,
        "quota-guard.sh",
        {"hook_event_name": event, "transcript_path": transcript},
        "codex",
    )


def test_quota_guard_nudges_when_codex_rollout_reports_usage_over_threshold(repo, tmp_path):
    output = json.loads(_codex_guard(repo, tmp_path, _codex_transcript(tmp_path, 95.0)).stdout)
    assert "95%" in output["hookSpecificOutput"]["additionalContext"]


def test_quota_guard_is_silent_when_codex_usage_is_under_threshold(repo, tmp_path):
    assert _codex_guard(repo, tmp_path, _codex_transcript(tmp_path, 12.0)).stdout == ""


def test_quota_guard_is_silent_when_codex_rollout_has_no_rate_limits(repo, tmp_path):
    transcript = _codex_transcript(tmp_path, 0, with_limits=False)
    assert _codex_guard(repo, tmp_path, transcript).stdout == ""


def test_quota_cache_stores_rate_limits_for_the_guard(repo, tmp_path):
    limits = {"five_hour": {"used_percentage": 25, "resets_at": FUTURE}}
    _hook(repo, tmp_path, "quota-cache.sh", {"rate_limits": limits})
    assert json.loads((tmp_path / "state/quota/claude.json").read_text()) == limits


def test_quota_cache_prints_nothing_so_the_widget_stays_hidden(repo, tmp_path):
    limits = {"five_hour": {"used_percentage": 25, "resets_at": FUTURE}}
    result = _hook(repo, tmp_path, "quota-cache.sh", {"rate_limits": limits})
    assert result.stdout == ""


def test_quota_cache_leaves_cache_alone_without_rate_limits(repo, tmp_path):
    _hook(repo, tmp_path, "quota-cache.sh", {})
    assert not (tmp_path / "state/quota/claude.json").exists()


def test_claude_statusline_command_is_ccstatusline_so_its_hooks_work(host, ctx, modules):
    selected = [m for m in modules if m.name == "claude"]
    reconcile.apply(reconcile.check(reconcile.build(selected, host), ctx), ctx)
    claude = json.loads((host.home / ".claude/settings.json").read_text())
    assert "ccstatusline" in claude["statusLine"]["command"]


def test_ccstatusline_settings_are_linked_from_the_repo(host, ctx, modules):
    selected = [m for m in modules if m.name == "claude"]
    reconcile.apply(reconcile.check(reconcile.build(selected, host), ctx), ctx)
    linked = host.home / ".config/ccstatusline/settings.json"
    assert linked.resolve() == host.repo / "configs/agents/ccstatusline/settings.json"


def test_claude_statusline_command_runs_the_vendored_ccstatusline(host, ctx, modules):
    # GIVEN the claude module applied to a host
    selected = [m for m in modules if m.name == "claude"]
    reconcile.apply(reconcile.check(reconcile.build(selected, host), ctx), ctx)
    # WHEN reading the rendered statusline command
    command = json.loads((host.home / ".claude/settings.json").read_text())["statusLine"]["command"]
    # THEN it runs the vendored entrypoint, which the apply linked into place
    assert command == 'node "$HOME/.config/ccstatusline/vendor/dist/ccstatusline.js"'
    assert (host.home / ".config/ccstatusline/vendor/dist/ccstatusline.js").is_file()


def test_claude_hooks_do_not_fetch_ccstatusline_with_bunx(host, ctx, modules):
    # GIVEN the claude module applied to a host
    selected = [m for m in modules if m.name == "claude"]
    reconcile.apply(reconcile.check(reconcile.build(selected, host), ctx), ctx)
    # WHEN reading the rendered settings
    rendered = (host.home / ".claude/settings.json").read_text()
    # THEN nothing in them shells out to bunx
    assert "bunx" not in rendered


def test_ccstatusline_quota_widget_points_at_an_existing_script(repo):
    config = json.loads((repo / "configs/agents/ccstatusline/settings.json").read_text())
    widget = next(w for line in config["lines"] for w in line if w["type"] == "custom-command")
    assert (repo / "configs/agents/hooks/quota-cache.sh").is_file()
    assert "quota-cache.sh" in widget["commandPath"]


def test_handoff_context_points_new_session_at_a_recent_handoff(repo, tmp_path):
    handoff = _write_handoff(repo, tmp_path)
    assert str(handoff) in _hook(repo, tmp_path, "handoff-context.sh", {}).stdout


def test_handoff_context_is_silent_without_a_handoff(repo, tmp_path):
    assert _hook(repo, tmp_path, "handoff-context.sh", {}).stdout == ""


def test_quota_guard_borrows_codex_quota_from_a_recent_rollout_in_a_fresh_session(repo, tmp_path):
    sessions = tmp_path / "codex/sessions/2026/11/16"
    sessions.mkdir(parents=True)
    (sessions / "rollout-old.jsonl").write_text(Path(_codex_transcript(tmp_path, 95.0)).read_text())
    fresh = sessions / "rollout-fresh.jsonl"
    fresh.write_text(Path(_codex_transcript(tmp_path, 0, with_limits=False)).read_text())
    output = json.loads(_codex_guard(repo, tmp_path, str(fresh), event="UserPromptSubmit").stdout)
    assert "95%" in output["hookSpecificOutput"]["additionalContext"]


def _run_rex_status(repo, tmp_path, payload, *, in_rex=True, app=None):
    tty = tmp_path / "tty"
    tty.touch()
    env = {**os.environ, "REX_STATUS_TTY": str(tty)}
    env.pop("REX_BLOCK", None)
    if in_rex:
        env["REX_BLOCK"] = "block:test"
    subprocess.run(
        [str(repo / "configs/agents/hooks/rex-status.sh"), *([app] if app else [])],
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        check=True,
        env=env,
    )
    return tty.read_text()


@pytest.mark.parametrize(
    "payload, expected",
    [
        ({"hook_event_name": "UserPromptSubmit"}, "state=working:app=claude-code"),
        ({"hook_event_name": "PostToolUse"}, "state=working:app=claude-code"),
        ({"hook_event_name": "Stop"}, "state=done:app=claude-code"),
        ({"hook_event_name": "SessionStart"}, "state=idle:app=claude-code"),
        (
            {"hook_event_name": "Notification", "notification_type": "permission_prompt"},
            "state=blocked:app=claude-code:kind=permission",
        ),
        (
            {"hook_event_name": "Notification", "notification_type": "elicitation_dialog"},
            "state=blocked:app=claude-code:kind=question",
        ),
        ({"hook_event_name": "PermissionRequest"}, "state=blocked:app=claude-code:kind=permission"),
    ],
)
def test_rex_status_reports_the_state_for_each_hook_event(repo, tmp_path, payload, expected):
    # GIVEN a hook event, WHEN rex-status runs inside Rex, THEN it writes the matching OSC 7501 state
    assert expected in _run_rex_status(repo, tmp_path, payload)


def test_rex_status_names_the_app_from_its_argument(repo, tmp_path):
    out = _run_rex_status(repo, tmp_path, {"hook_event_name": "Stop"}, app="codex")
    assert "state=done:app=codex" in out


def test_rex_status_base64_encodes_the_notification_message(repo, tmp_path):
    payload = {"hook_event_name": "Notification", "notification_type": "permission_prompt", "message": "Run ls?"}
    assert ":msg=UnVuIGxzPw==" in _run_rex_status(repo, tmp_path, payload)


def test_rex_status_ignores_events_it_has_no_state_for(repo, tmp_path):
    assert _run_rex_status(repo, tmp_path, {"hook_event_name": "PreToolUse"}) == ""


def test_rex_status_is_silent_outside_rex(repo, tmp_path):
    assert _run_rex_status(repo, tmp_path, {"hook_event_name": "Stop"}, in_rex=False) == ""


def _run_dot_apply_hook(repo, tmp_path, *, workspace):
    root = tmp_path / "root"
    (root / "bin").mkdir(parents=True)
    (root / "bin" / "dot").write_text("")
    (root / "configs/agents/hooks").mkdir(parents=True)
    (root / "configs/agents/hooks/dot-apply.sh").write_text("")
    (root / ".jj").mkdir()
    if workspace:
        (root / ".jj" / "repo").write_text("../main/.jj/repo")
    else:
        (root / ".jj" / "repo").mkdir()
    fake_jj = tmp_path / "jj"
    fake_jj.write_text(f"#!/bin/sh\necho {root}\n")
    fake_jj.chmod(0o755)
    return subprocess.run(
        [str(repo / "configs/agents/hooks/dot-apply.sh")],
        input=json.dumps({"cwd": str(root)}),
        text=True,
        capture_output=True,
        check=True,
        env={**os.environ, "PATH": f"{tmp_path}:{os.environ['PATH']}"},
    )


def test_dot_apply_hook_blocks_stop_in_the_main_checkout(repo, tmp_path):
    result = _run_dot_apply_hook(repo, tmp_path, workspace=False)
    assert json.loads(result.stdout)["decision"] == "block"


def test_dot_apply_hook_is_silent_in_a_workspace(repo, tmp_path):
    result = _run_dot_apply_hook(repo, tmp_path, workspace=True)
    assert result.stdout == ""


# --- machine context / workspace-agent profile ------------------------------


def _apply_agents(host, modules, tmp_path):
    from conftest import make_ctx

    selected = [m for m in modules if m.name in {"claude", "codex"}]
    ctx = make_ctx(host.repo, host, selected, tmp_path / "run")
    reconcile.apply(reconcile.check(reconcile.build(selected, host), ctx), ctx)


def _with_machine_context(host, path):
    import dataclasses

    return dataclasses.replace(host, vars={**host.vars, "agents": {**host.vars["agents"], "machine_context": str(path)}})


@pytest.mark.parametrize("path", [".claude/CLAUDE.md", ".codex/AGENTS.md"])
def test_instructions_append_the_machine_context_when_the_file_exists(host, modules, tmp_path, path):
    # GIVEN a machine context file WHEN the agent modules are applied
    context = tmp_path / "machine.md"
    context.write_text("# This machine\negress: closed\n")
    _apply_agents(_with_machine_context(host, context), modules, tmp_path)
    # THEN the instructions are the global AGENTS.md followed by that file
    text = (host.home / path).read_text()
    assert text.startswith((host.repo / "configs/agents/AGENTS.md").read_text())
    assert text.endswith("# This machine\negress: closed\n")


def test_instructions_stay_symlinks_when_the_machine_context_file_is_missing(host, modules, tmp_path):
    # GIVEN a machine context path that does not exist WHEN applied
    _apply_agents(_with_machine_context(host, tmp_path / "absent.md"), modules, tmp_path)
    # THEN both instruction files still link to the global AGENTS.md
    for path in (".claude/CLAUDE.md", ".codex/AGENTS.md"):
        assert (host.home / path).resolve() == host.repo / "configs/agents/AGENTS.md"


def test_linux_vars_point_the_machine_context_at_etc_workspace(repo, tmp_path):
    from conftest import make_host

    host = make_host(repo, tmp_path / "home", os_name="linux")
    assert host.var("agents.machine_context") == "/etc/workspace/AGENTS.md"


def _allowed(settings):
    return set(settings["permissions"]["allow"])


def _agent_vm_settings(repo, tmp_path, modules):
    from conftest import make_host

    host = make_host(repo, tmp_path / "home", os_name="linux", profile="workspace-agent")
    _apply_agents(host, modules, tmp_path)
    return json.loads((host.home / ".claude/settings.json").read_text())


@pytest.mark.parametrize("rule", ["Bash(jj *)", "Bash(cb submit *)", "Bash(kubectl get *)", "Bash(gh *)", "Bash(tatta get *)"])
def test_workspace_agent_profile_allows_the_agent_toolchain(repo, tmp_path, modules, rule):
    assert rule in _allowed(_agent_vm_settings(repo, tmp_path, modules))


@pytest.mark.parametrize("rule", ["Bash(ansible *)", "Bash(k3s kubectl *)", "Bash(cb approve *)", "Bash(cb *)", "Bash(rex-workspace *)"])
def test_workspace_agent_profile_does_not_allow(repo, tmp_path, modules, rule):
    assert rule not in _allowed(_agent_vm_settings(repo, tmp_path, modules))


def test_personal_profile_still_allows_ansible(host, modules, tmp_path):
    _apply_agents(host, modules, tmp_path)
    settings = json.loads((host.home / ".claude/settings.json").read_text())
    assert "Bash(ansible *)" in _allowed(settings)


def _run_cb_submit_guard(repo, command):
    result = subprocess.run(
        [str(repo / "configs/agents/hooks/cb-submit-guard.sh")],
        input=json.dumps({"tool_input": {"command": command}}),
        text=True,
        capture_output=True,
        check=True,
    )
    return result.stdout


_FULL = "cb submit --land --name fix-x --title 'Fix x' --description 'why' --label kind=fix"


def test_cb_submit_guard_allows_a_fully_described_submit(repo):
    # GIVEN name, title, description and label WHEN an agent submits THEN it passes
    assert _run_cb_submit_guard(repo, _FULL) == ""


@pytest.mark.parametrize("flag", ["--name", "--title", "--description", "--label"])
def test_cb_submit_guard_denies_a_submit_missing_one_field(repo, flag):
    # GIVEN a submit lacking one field WHEN an agent runs it THEN it is denied naming that field
    command = _FULL.replace(f"{flag} ", "--other ", 1)
    out = json.loads(_run_cb_submit_guard(repo, command))["hookSpecificOutput"]
    assert out["permissionDecision"] == "deny"
    assert f"missing: {flag}." in out["permissionDecisionReason"].replace("`cb submit` is ", "")


@pytest.mark.parametrize("command", ["cb submit --land --dry-run", "cb submit -f req.yaml"])
def test_cb_submit_guard_allows_dry_run_and_file_submits(repo, command):
    # GIVEN a dry run or a file request WHEN an agent submits THEN it passes
    assert _run_cb_submit_guard(repo, command) == ""


@pytest.mark.parametrize("command", ["cb status req-1 --wait", "echo cb submit"])
def test_cb_submit_guard_ignores_commands_that_do_not_submit(repo, command):
    # GIVEN a command that is not a submit WHEN the hook sees it THEN it passes
    assert _run_cb_submit_guard(repo, command) == ""
