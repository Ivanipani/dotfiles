from pathlib import Path

from dot import Dir, Module, Render, Symlink


def instructions_link(module, host, dst):
    """The global AGENTS.md, followed by the machine context file when this host has one.

    Rendered rather than linked in that case: Codex has no @imports.
    """
    context = Path(host.var("agents.machine_context", ""))
    if context.is_file():
        return Render(
            module.path("templates/instructions.md.j2"),
            dst,
            extra={"machine_context": context.read_text()},
        )
    return Symlink(module.path("AGENTS.md"), dst)


def shared_links(module, host, root, instructions):
    yield Dir(root)
    yield instructions_link(module, host, root / instructions)
    yield Symlink(module.path("hooks"), root / "hooks")


class Claude(Module):
    name = "claude"
    requires = ("jj", "jq", "node")

    def plan(self, host):
        root = host.home / ".claude"
        yield from shared_links(self, host, root, "CLAUDE.md")
        yield Symlink(self.path("skills"), root / "skills")
        yield Symlink(self.path("agents"), root / "agents")
        # Symlinked so edits from the ccstatusline TUI land in the repo.
        yield Dir(host.home / ".config/ccstatusline")
        yield Symlink(
            self.path("ccstatusline/settings.json"),
            host.home / ".config/ccstatusline/settings.json",
        )
        # Vendored bundle (task vendor-ccstatusline), run with node by the statusline and hooks.
        yield Symlink(
            self.path("ccstatusline/vendor"),
            host.home / ".config/ccstatusline/vendor",
        )
        # Claude rewrites settings; copy mode protects local edits.
        yield Render(
            self.path("templates/settings.json.j2"),
            root / "settings.json",
            mode="copy",
            extra={"client": "claude"},
        )


class Codex(Module):
    name = "codex"
    requires = ("jj", "jq")

    def plan(self, host):
        root = host.home / ".codex"
        yield from shared_links(self, host, root, "AGENTS.md")
        yield Dir(host.home / ".agents")
        yield Symlink(self.path("skills"), host.home / ".agents" / "skills")
        yield Render(
            self.path("templates/codex-hooks.json.j2"),
            root / "hooks.json",
            extra={"client": "codex"},
        )
        # Separate file: Codex appends its own approvals to default.rules.
        yield Render(self.path("templates/codex.rules.j2"), root / "rules" / "dot.rules")
