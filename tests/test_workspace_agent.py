"""workspace-agent keeps personal identity, tatta config and atuin sync off VMs."""

from conftest import make_ctx, make_host

from dot import Render, reconcile


def _render(modules, host, ctx, module, dst_name):
    mods = [m for m in modules if m.name == module]
    items = reconcile.build(mods, host)
    (action,) = [
        i.action for i in items if isinstance(i.action, Render) and i.action.dst.name == dst_name
    ]
    return action.content(ctx)


def _agent_host(repo, tmp_path, hostname="vm01"):
    return make_host(
        repo, tmp_path / "remy", os_name="linux", profile="workspace-agent", hostname=hostname
    )


def _modules_of(modules, host, name):
    return [i for i in reconcile.build([m for m in modules if m.name == name], host)]


def test_workspace_agent_plan_has_no_tatta_actions(repo, modules, tmp_path):
    # GIVEN the workspace-agent profile
    host = _agent_host(repo, tmp_path)
    # WHEN the tatta module is planned
    # THEN it contributes nothing
    assert _modules_of(modules, host, "tatta") == []


def test_personal_plan_still_has_tatta_actions(repo, modules, tmp_path):
    host = make_host(repo, tmp_path / "home", os_name="linux", profile="personal")
    assert _modules_of(modules, host, "tatta") != []


def test_workspace_agent_gitconfig_uses_vm_identity(repo, modules, tmp_path):
    host = _agent_host(repo, tmp_path)
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "vcs", ".gitconfig")
    assert "name = remy (vm01)" in text
    assert "email = remy@vm01.workspace.lan" in text


def test_workspace_agent_jj_config_uses_vm_identity(repo, modules, tmp_path):
    host = _agent_host(repo, tmp_path)
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "vcs", "config.toml")
    assert 'name = "remy (vm01)"' in text
    assert 'email = "remy@vm01.workspace.lan"' in text


def test_workspace_agent_vcs_config_omits_personal_email(repo, modules, tmp_path):
    host = _agent_host(repo, tmp_path)
    ctx = make_ctx(repo, host, modules, tmp_path)
    personal = host.var("user.email")
    for dst in (".gitconfig", "config.toml"):
        assert personal not in _render(modules, host, ctx, "vcs", dst)


def test_personal_gitconfig_keeps_personal_identity(repo, modules, tmp_path):
    host = make_host(repo, tmp_path / "home", os_name="linux", profile="personal")
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "vcs", ".gitconfig")
    assert host.var("user.email") in text


def test_personal_jj_config_keeps_personal_identity(repo, modules, tmp_path):
    host = make_host(repo, tmp_path / "home", os_name="linux", profile="personal")
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "vcs", "config.toml")
    assert host.var("user.email") in text


def test_workspace_agent_atuin_config_disables_sync(repo, modules, tmp_path):
    host = _agent_host(repo, tmp_path)
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "zsh", "config.toml")
    assert "\nauto_sync = false\n" in text


def test_personal_atuin_config_does_not_disable_sync(repo, modules, tmp_path):
    host = make_host(repo, tmp_path / "home", os_name="linux", profile="personal")
    ctx = make_ctx(repo, host, modules, tmp_path)
    text = _render(modules, host, ctx, "zsh", "config.toml")
    assert "\nauto_sync = false\n" not in text
