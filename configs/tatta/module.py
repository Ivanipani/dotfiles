from dot import Dir, Module, Symlink


class Tatta(Module):
    """tatta user config: OpenBao address, its CA and where credentials come from."""

    name = "tatta"

    def enabled(self, host):
        return bool(host.var("tatta.manage", True))

    def plan(self, host):
        config = host.xdg_config / "tatta"
        yield Dir(config)
        yield Symlink(self.path("config.toml"), config / "config.toml")
        # tatta does not read the macOS keychain; the shell env points BAO_CACERT here.
        yield Symlink(self.path("doghouse-ca.pem"), config / "ca.pem")
