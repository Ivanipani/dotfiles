import"./ccstatusline-er9fa25f.js";
import {
  loadClaudeSettings,
  saveClaudeSettings,
  getStatusLineConfigPath,
  getExistingStatusLine,
  getWidget,
  getConfigPath
} from "./ccstatusline-78jxrt1v.js";

// src/utils/hooks.ts
import * as fs from "node:fs";
var HOOK_TAG = "ccstatusline-managed";
var CCSTATUSLINE_HOOK_PATTERN = /ccstatusline.* --hook(?:\s|$)/;
function hasWidgetHooks(widget) {
  return Boolean(widget && "getHooks" in widget && typeof widget.getHooks === "function");
}
function isCcstatuslineManagedEntry(entry) {
  return entry._tag === HOOK_TAG;
}
function isLegacyCcstatuslineHookCommand(hook) {
  return typeof hook === "object" && hook !== null && "command" in hook && typeof hook.command === "string" && CCSTATUSLINE_HOOK_PATTERN.test(hook.command);
}
function isHookEntry(entry) {
  return typeof entry === "object" && entry !== null;
}
function stripManagedHookEntry(entry) {
  if (isCcstatuslineManagedEntry(entry)) {
    return null;
  }
  if (!Array.isArray(entry.hooks)) {
    return entry;
  }
  const remainingHooks = entry.hooks.filter((hook) => !isLegacyCcstatuslineHookCommand(hook));
  if (remainingHooks.length === entry.hooks.length) {
    return entry;
  }
  if (remainingHooks.length === 0) {
    return null;
  }
  return {
    ...entry,
    hooks: remainingHooks
  };
}
function stripManagedHooks(hooks) {
  for (const event of Object.keys(hooks)) {
    const entries = hooks[event];
    if (!Array.isArray(entries)) {
      continue;
    }
    const remaining = [];
    for (const entry of entries) {
      if (!isHookEntry(entry)) {
        remaining.push(entry);
        continue;
      }
      const stripped = stripManagedHookEntry(entry);
      if (stripped) {
        remaining.push(stripped);
      }
    }
    hooks[event] = remaining;
    if (remaining.length === 0) {
      Reflect.deleteProperty(hooks, event);
    }
  }
}
function hasManagedHooks(hooks) {
  return Object.keys(hooks).some((event) => {
    const entries = hooks[event];
    return Array.isArray(entries) && entries.some((entry) => isHookEntry(entry) && stripManagedHookEntry(entry) !== entry);
  });
}
function getHookWidgets(settings) {
  const widgets = new Set;
  for (const line of settings.lines) {
    for (const item of line) {
      const widget = getWidget(item.type);
      if (hasWidgetHooks(widget)) {
        widgets.add(widget);
      }
    }
  }
  return [...widgets];
}
function getActiveHookDefs(widgets) {
  const seen = new Set;
  const defs = [];
  for (const widget of widgets) {
    for (const hook of widget.getHooks()) {
      const key = `${hook.event}:${hook.matcher ?? ""}`;
      if (!seen.has(key)) {
        seen.add(key);
        defs.push(hook);
      }
    }
  }
  return defs;
}
async function resolveHookConfigPath(configPath) {
  try {
    return await fs.promises.realpath(configPath);
  } catch {
    return configPath;
  }
}
async function syncWidgetHooks(settings) {
  const hookWidgets = getHookWidgets(settings);
  const needed = getActiveHookDefs(hookWidgets);
  const claudeSettings = await loadClaudeSettings({ logErrors: false });
  const hooks = claudeSettings.hooks ?? {};
  stripManagedHooks(hooks);
  const statusCommand = await getExistingStatusLine();
  if (!statusCommand?.includes("ccstatusline")) {
    claudeSettings.hooks = Object.keys(hooks).length > 0 ? hooks : undefined;
    await saveClaudeSettings(claudeSettings);
    return statusCommand && needed.length > 0 ? { statusCommand, widgetNames: hookWidgets.map((widget) => widget.getDisplayName()) } : null;
  }
  const statusConfigPath = getStatusLineConfigPath(statusCommand);
  if (statusConfigPath === null) {
    return null;
  }
  const [statusTarget, editedTarget] = await Promise.all([
    resolveHookConfigPath(statusConfigPath),
    resolveHookConfigPath(getConfigPath())
  ]);
  if (statusTarget !== editedTarget) {
    return null;
  }
  const hookCommand = `${statusCommand} --hook`;
  for (const def of needed) {
    const entry = {
      _tag: HOOK_TAG,
      hooks: [{ type: "command", command: hookCommand }]
    };
    if (def.matcher) {
      entry.matcher = def.matcher;
    }
    const list = hooks[def.event] ??= [];
    list.push(entry);
  }
  claudeSettings.hooks = Object.keys(hooks).length > 0 ? hooks : undefined;
  await saveClaudeSettings(claudeSettings);
  return null;
}
function stripManagedHooksFromSettings(claudeSettings) {
  const hooks = claudeSettings.hooks ?? {};
  if (!hasManagedHooks(hooks)) {
    return false;
  }
  stripManagedHooks(hooks);
  claudeSettings.hooks = Object.keys(hooks).length > 0 ? hooks : undefined;
  return true;
}
export {
  stripManagedHooksFromSettings,
  syncWidgetHooks
};
