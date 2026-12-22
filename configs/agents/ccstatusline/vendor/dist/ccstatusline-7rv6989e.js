import {
  SettingsSchema
} from "./ccstatusline-er9fa25f.js";

// src/utils/dev-reload.ts
import { spawn as spawnProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
var DEV_RELOAD_ENV = "CCSTATUSLINE_DEV_RELOAD";
var DEV_RELOAD_CHILD_ARG_PREFIX = "--ccstatusline-dev-reload-child=";
var DEV_RELOAD_EXIT_CODE2 = 75;
var DEV_RELOAD_STATE_DIR_PREFIX = "ccstatusline-dev-reload-";
var DEV_RELOAD_CAPABILITY_PATTERN = /^[a-f0-9]{64}$/;
function getDevReloadStateDir(args) {
  const childArgs = args.filter((arg) => arg.startsWith(DEV_RELOAD_CHILD_ARG_PREFIX));
  if (childArgs.length !== 1) {
    return null;
  }
  const capability = childArgs[0]?.slice(DEV_RELOAD_CHILD_ARG_PREFIX.length);
  if (!capability || !DEV_RELOAD_CAPABILITY_PATTERN.test(capability)) {
    return null;
  }
  const stateDir = path.join(os.tmpdir(), `${DEV_RELOAD_STATE_DIR_PREFIX}${capability}`);
  try {
    const stats = fs.lstatSync(stateDir);
    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      return null;
    }
    if (typeof process.getuid === "function" && stats.uid !== process.getuid()) {
      return null;
    }
    if (process.platform !== "win32" && (stats.mode & 63) !== 0) {
      return null;
    }
  } catch {
    return null;
  }
  return stateDir;
}
function getDevReloadMode2(env, args = process.argv) {
  if (env[DEV_RELOAD_ENV] !== "1") {
    return "off";
  }
  return getDevReloadStateDir(args) ? "child" : "supervisor";
}
function getDevReloadStateFile2(env, args = process.argv) {
  if (env[DEV_RELOAD_ENV] !== "1") {
    return null;
  }
  const stateDir = getDevReloadStateDir(args);
  return stateDir ? path.join(stateDir, "snapshot.json") : null;
}
var RESTORABLE_SCREENS = [
  "main",
  "lines",
  "items",
  "colorLines",
  "colors",
  "terminalConfig",
  "globalOverrides",
  "powerline"
];
function toRestorableScreen(screen) {
  return RESTORABLE_SCREENS.find((restorable) => restorable === screen) ?? "main";
}
function toCount(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}
function writeDevReloadSnapshot2(stateFile, snapshot) {
  fs.writeFileSync(stateFile, JSON.stringify(snapshot), "utf-8");
}
function discardDevReloadSnapshot2(stateFile) {
  fs.rmSync(stateFile, { force: true });
}
function readDevReloadSnapshot2(stateFile) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const candidate = raw;
  const settings = SettingsSchema.safeParse(candidate.settings);
  const originalSettings = SettingsSchema.safeParse(candidate.originalSettings);
  if (!settings.success || !originalSettings.success) {
    return null;
  }
  const menuSelections = typeof candidate.menuSelections === "object" && candidate.menuSelections !== null ? Object.fromEntries(Object.entries(candidate.menuSelections).map(([key, value]) => [key, toCount(value)])) : {};
  return {
    settings: settings.data,
    originalSettings: originalSettings.data,
    screen: toRestorableScreen(candidate.screen),
    selectedLine: toCount(candidate.selectedLine),
    menuSelections,
    itemsCursor: toCount(candidate.itemsCursor)
  };
}
function createDevReloadState() {
  for (let attempt = 0;attempt < 10; attempt += 1) {
    const capability = randomBytes(32).toString("hex");
    const stateDir = path.join(os.tmpdir(), `${DEV_RELOAD_STATE_DIR_PREFIX}${capability}`);
    try {
      fs.mkdirSync(stateDir, { mode: 448 });
      return { stateDir, capability };
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
    }
  }
  throw new Error("Unable to create a unique dev reload state directory");
}
function removeDevReloadStateDir(stateDir) {
  fs.rmSync(stateDir, { recursive: true, force: true });
}
var reloadRequested = false;
function requestDevReload2() {
  reloadRequested = true;
}
function isDevReloadRequested2() {
  return reloadRequested;
}
async function runDevReloadSupervisor(deps) {
  for (;; ) {
    const exitCode = await deps.launch();
    if (exitCode === DEV_RELOAD_EXIT_CODE2) {
      continue;
    }
    if (exitCode === 0 || !await deps.promptRetry(exitCode)) {
      deps.cleanup();
      return exitCode;
    }
  }
}
function promptRetryOnTerminal(exitCode, terminal = process) {
  terminal.stdout.write(`
Reload failed (exit ${exitCode}). Fix the code, then press Enter to retry, or q to quit.
`);
  return new Promise((resolve) => {
    const stdin = terminal.stdin;
    const onData = (data) => {
      const key = data.toString();
      const retry = key === "\r" || key === `
`;
      const quit = key === "q" || key === "Q" || key === "\x03";
      if (!retry && !quit) {
        return;
      }
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      resolve(retry);
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}
function spawnInTerminal(command, args, env) {
  const child = spawnProcess(command, args, { stdio: "inherit", env });
  return {
    exited: new Promise((resolve) => {
      child.once("exit", (code) => {
        resolve(code ?? 1);
      });
      child.once("error", () => {
        resolve(1);
      });
    }),
    kill: (signal) => {
      child.kill(signal);
    }
  };
}
var STOP_SIGNALS = ["SIGTERM", "SIGINT", "SIGHUP"];
function signalExitCode(signal) {
  return 128 + os.constants.signals[signal];
}
async function superviseDevReload2(launchArgs, spawn = spawnInTerminal, host = process) {
  const { stateDir, capability } = createDevReloadState();
  const script = process.argv[1];
  const childArg = `${DEV_RELOAD_CHILD_ARG_PREFIX}${capability}`;
  const command = [...process.execArgv, ...script ? [script] : [], childArg, ...launchArgs];
  const env = {
    ...process.env,
    [DEV_RELOAD_ENV]: "1"
  };
  delete env.CCSTATUSLINE_DEV_RELOAD_STATE;
  let child = null;
  let stopSignal = null;
  const stop = (signal) => {
    stopSignal = signal;
    if (child) {
      child.kill(signal);
      return;
    }
    removeDevReloadStateDir(stateDir);
    host.exit(signalExitCode(signal));
  };
  for (const signal of STOP_SIGNALS) {
    host.on(signal, stop);
  }
  try {
    return await runDevReloadSupervisor({
      launch: async () => {
        child = spawn(process.execPath, command, env);
        const exitCode = await child.exited;
        child = null;
        return stopSignal ? signalExitCode(stopSignal) : exitCode;
      },
      promptRetry: (exitCode) => stopSignal ? Promise.resolve(false) : promptRetryOnTerminal(exitCode, host),
      cleanup: () => {
        removeDevReloadStateDir(stateDir);
      }
    });
  } finally {
    for (const signal of STOP_SIGNALS) {
      host.off(signal, stop);
    }
  }
}

export { DEV_RELOAD_EXIT_CODE2, getDevReloadMode2, getDevReloadStateFile2, writeDevReloadSnapshot2, discardDevReloadSnapshot2, readDevReloadSnapshot2, requestDevReload2, isDevReloadRequested2, superviseDevReload2 };
