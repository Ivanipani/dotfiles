import hashlib
import os
import shutil
import subprocess
from pathlib import Path

from dot import Action, Dir, Drift, Module, Status, Symlink
from dot.actions import sha256_file

APP_REX = "/Applications/Rex Beta.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex"
# Workspace VMs get a prebuilt rex-workspace from their read-only tools layer (edifice workspace layers).
LAYER_REX_WORKSPACE = Path("/opt/layers/tools/bin/rex-workspace")


def rex_bin():
    return shutil.which("rex") or APP_REX


class Reload(Action):
    """Make a running Rex server re-read init.lua.

    init.lua is symlinked, so the link never drifts when its content changes.
    What holds still is the file's hash: reload whenever it differs from the
    one recorded at the last successful reload.
    """

    kind = "reload"

    def __init__(self, config):
        self.config = config

    def key(self):
        return f"reload:{self.config}"

    def target(self):
        return self.config

    def describe(self):
        return f"reload Rex config {self.config}"

    def check(self, ctx):
        if not self.config.is_file():
            return Drift(Status.OK)
        entry = ctx.state.get(ctx.module, self.key())
        if entry and entry.hash == sha256_file(self.config):
            return Drift(Status.OK)
        return Drift(Status.STALE, "init.lua changed since last reload")

    def apply(self, ctx):
        if ctx.dry_run:
            return
        # --autostart=false: a stopped server reads init.lua when it starts anyway.
        subprocess.run([rex_bin(), "--autostart=false", "config", "reload"], check=True)

    def entry(self, ctx):
        e = super().entry(ctx)
        if self.config.is_file():
            e.hash = sha256_file(self.config)
        return e


def crate_hash(crate):
    """Digest of the files cargo builds from, so edits (and only edits) trigger a rebuild."""
    files = [crate / "Cargo.toml", crate / "Cargo.lock", *sorted((crate / "src").rglob("*"))]
    digest = hashlib.sha256()
    for path in filter(lambda p: p.is_file(), files):
        digest.update(str(path.relative_to(crate)).encode() + path.read_bytes())
    return digest.hexdigest()


class CargoInstall(Action):
    """Build a crate and install it to <root>/bin whenever its sources change."""

    kind = "build"

    def __init__(self, crate, root):
        self.crate = crate
        self.root = root
        self.binary = root / "bin" / crate.name

    def key(self):
        return f"build:{self.binary}"

    def target(self):
        return self.binary

    def source(self):
        return str(self.crate)

    def describe(self):
        return f"cargo install {self.crate} -> {self.binary}"

    def check(self, ctx):
        if not self.binary.is_file():
            return Drift(Status.ABSENT)
        entry = ctx.state.get(ctx.module, self.key())
        if entry and entry.hash == crate_hash(self.crate):
            return Drift(Status.OK)
        return Drift(Status.STALE, "sources changed since last install")

    def apply(self, ctx):
        if ctx.dry_run:
            return
        cargo = shutil.which("cargo") or str(ctx.host.home / ".cargo/bin/cargo")
        subprocess.run(
            [cargo, "install", "--path", str(self.crate), "--root", str(self.root), "--locked", "--force"],
            check=True,
            # The crate's git+ssh dependencies need ssh's own config (the VM's IdentityAgent).
            env={**os.environ, "CARGO_NET_GIT_FETCH_WITH_CLI": "true"},
        )

    def entry(self, ctx):
        e = super().entry(ctx)
        e.hash = crate_hash(self.crate)
        return e


class RexWorkspaceLinux(Module):
    """rex-workspace on Linux, where `task deploy` never runs: build it from source, unless a
    workspace layer already provides it (those VMs have no cargo)."""

    name = "rex-workspace"

    def enabled(self, host):
        return host.linux and not LAYER_REX_WORKSPACE.exists()

    def plan(self, host):
        yield Dir(host.home / ".local" / "bin")
        yield CargoInstall(host.repo / "src" / "rex-workspace", host.home / ".local")


class Rex(Module):
    """Rex terminal multiplexer: modes and keybindings live in init.lua."""

    name = "rex"
    requires = ("jj",)

    def enabled(self, host):
        return host.macos

    def plan(self, host):
        rex = host.xdg_config / "rex"
        bindir = host.home / ".local" / "bin"
        yield Dir(rex)
        yield Symlink(self.path("init.lua"), rex / "init.lua")
        yield Reload(rex / "init.lua")
        yield Dir(bindir)
        # Built by `task build` from src/rex-workspace.
        yield Symlink(host.repo / "src" / "rex-workspace" / "target" / "release" / "rex-workspace", bindir / "rex-workspace")
