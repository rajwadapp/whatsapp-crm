"use client";

import { useSyncExternalStore } from "react";

import { SIDEBAR_STORAGE_KEY } from "@/lib/themes";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-sidebar"],
  });
  return () => observer.disconnect();
}

/**
 * Desktop icon-rail state. The `data-sidebar` attribute on <html> is the
 * truth: the boot script in layout.tsx sets it before first paint, and the
 * CSS `rail:` variant reads it.
 */
export function useSidebarCollapsed() {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.sidebar === "collapsed",
    () => false,
  );

  const toggle = () => {
    if (collapsed) delete document.documentElement.dataset.sidebar;
    else document.documentElement.dataset.sidebar = "collapsed";
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "expanded" : "collapsed");
    } catch {
      // Private browsing: the choice just lasts for this page.
    }
  };

  return { collapsed, toggle };
}
