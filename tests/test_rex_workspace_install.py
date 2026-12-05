"""The Linux build-and-install of rex-workspace."""

from conftest import make_ctx, make_host

from dot import reconcile
from dot.actions import Status


def _linux(repo, tmp_path, modules):
    host = make_host(repo, tmp_path / "home", os_name="linux")
    selected = [m for m in modules if m.name == "rex-workspace"]
    return host, make_ctx(repo, host, selected, tmp_path / "run"), reconcile.build(selected, host)


def _install(host):
    binary = host.home / ".local/bin/rex-workspace"
    binary.parent.mkdir(parents=True, exist_ok=True)
    binary.write_text("")


def test_rex_workspace_is_planned_on_linux(repo, tmp_path, modules):
    _, _, items = _linux(repo, tmp_path, modules)
    assert any(i.action.kind == "build" for i in items)


def test_rex_workspace_build_is_not_planned_on_macos(repo, tmp_path, modules):
    host = make_host(repo, tmp_path / "home", os_name="macos")
    selected = [m for m in modules if m.name == "rex-workspace"]
    assert reconcile.build(selected, host) == []


def test_rex_workspace_install_is_absent_before_the_first_build(repo, tmp_path, modules):
    _, ctx, items = _linux(repo, tmp_path, modules)
    build = next(i for i in items if i.action.kind == "build")
    assert build.action.check(ctx.for_module("rex-workspace")).status is Status.ABSENT


def test_rex_workspace_install_is_ok_when_sources_match_the_recorded_hash(repo, tmp_path, modules):
    host, ctx, items = _linux(repo, tmp_path, modules)
    action = next(i.action for i in items if i.action.kind == "build")
    mctx = ctx.for_module("rex-workspace")
    _install(host)
    mctx.state.record(action.entry(mctx))
    assert action.check(mctx).status is Status.OK


def test_rex_workspace_install_is_stale_when_a_source_changes(repo, tmp_path, modules):
    host, ctx, items = _linux(repo, tmp_path, modules)
    action = next(i.action for i in items if i.action.kind == "build")
    mctx = ctx.for_module("rex-workspace")
    _install(host)
    mctx.state.record(action.entry(mctx))
    stale = action.entry(mctx)
    stale.hash = "old"
    mctx.state.record(stale)
    assert action.check(mctx).status is Status.STALE
