// src/utils/powerline-theme-index.ts
function assignPowerlineThemeSlots(widgets, startSlot = 0, isShown = () => true) {
  let previousVisibleWidget = null;
  let nextSlot = startSlot;
  const slots = widgets.map((widget, index) => {
    if (widget.type === "separator" || widget.type === "flex-separator") {
      previousVisibleWidget = null;
      return null;
    }
    if (!isShown(index)) {
      if (!widget.merge) {
        previousVisibleWidget = null;
      }
      return null;
    }
    if (!previousVisibleWidget?.merge) {
      nextSlot++;
    }
    previousVisibleWidget = widget;
    return nextSlot - 1;
  });
  return { slots, nextSlot };
}
function countPowerlineThemeSlots(entries) {
  return assignPowerlineThemeSlots(entries.map((entry) => entry.widget), 0, (index) => Boolean(entries[index]?.content)).nextSlot;
}
function advanceGlobalPowerlineThemeIndex(currentIndex, entries) {
  return currentIndex + countPowerlineThemeSlots(entries);
}

// src/utils/separator-index.ts
function hasRenderedContent(widgetIndex, preRenderedWidgets) {
  return preRenderedWidgets ? Boolean(preRenderedWidgets[widgetIndex]?.content) : true;
}
function advanceSeparatorSlots(state, widget, rendered) {
  if (widget.type === "separator") {
    return state.hasPreviousRenderableWidget ? { ...state, previousRenderableWidgetMergesWithNext: false } : state;
  }
  if (widget.type === "flex-separator") {
    return { ...state, hasPreviousRenderableWidget: false, previousRenderableWidgetMergesWithNext: false };
  }
  if (!rendered) {
    return widget.merge ? state : { ...state, previousRenderableWidgetMergesWithNext: false };
  }
  return {
    count: state.hasPreviousRenderableWidget && !state.previousRenderableWidgetMergesWithNext ? state.count + 1 : state.count,
    hasPreviousRenderableWidget: true,
    previousRenderableWidgetMergesWithNext: Boolean(widget.merge)
  };
}
function countSeparatorSlots(widgets, preRenderedWidgets) {
  let state = { count: 0, hasPreviousRenderableWidget: false, previousRenderableWidgetMergesWithNext: false };
  for (let i = 0;i < widgets.length; i++) {
    const widget = widgets[i];
    if (widget) {
      state = advanceSeparatorSlots(state, widget, hasRenderedContent(i, preRenderedWidgets));
    }
  }
  return state.count;
}
function advanceGlobalSeparatorIndex(currentIndex, widgets, preRenderedWidgets) {
  return currentIndex + countSeparatorSlots(widgets, preRenderedWidgets);
}

export { assignPowerlineThemeSlots, advanceGlobalPowerlineThemeIndex, advanceGlobalSeparatorIndex };
