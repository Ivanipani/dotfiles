from dot import Dir, Module, Symlink, brew, cargo


class Tools(Module):
    """Standalone binaries with no config of their own."""

    name = "tools"
    requires = (
        "starship",
        "fzf",
        "atuin",
        "rg",
        "fd",
        "just",
        "direnv",
        "tilt",
        "jjui",
    )

    def packages(self, host):
        yield brew("starship")
        yield brew("fzf")
        yield brew("atuin")
        yield brew("just")
        yield brew("direnv")
        yield brew("tilt")
        yield brew("jjui")
        yield cargo("ripgrep", bin="rg")
        yield cargo("fd-find", bin="fd")

    def plan(self, host):
        # The CLI installs itself, so a fresh machine only needs `uv` and
        # one `./bin/dot apply` to become self-hosting.
        bindir = host.home / ".local" / "bin"
        yield Dir(bindir)
        yield Symlink(host.repo / "bin" / "dot", bindir / "dot")
        # Built by `task build` (dot doesn't build Rust CLIs); link
        # it once it exists so a fresh `apply` doesn't create a dangling link.
        repo_sync = host.repo / "src" / "repo-sync" / "target" / "release" / "repo-sync"
        if repo_sync.exists():
            yield Symlink(repo_sync, bindir / "repo-sync")
