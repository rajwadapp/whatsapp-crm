"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { useTranslations } from "next-intl";

import { NAV_SECTIONS } from "@/components/layout/nav-items";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const PAGES = NAV_SECTIONS.flatMap((section) => section.items);

/** Top-bar button and Ctrl/⌘+K dialog for jumping between pages. */
export function PageSearch() {
  const t = useTranslations("Header");
  const tNav = useTranslations("Sidebar");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  const show = (next: boolean) => {
    setOpen(next);
    setQuery("");
    setIndex(0);
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const term = query.trim().toLowerCase();
  const matches = PAGES.filter((p) => tNav(p.labelKey).toLowerCase().includes(term));

  const go = (href: string) => {
    show(false);
    router.push(href);
  };

  const onInputKey = (e: KeyboardEvent) => {
    // Enter also confirms a Korean/Japanese composition; leave that alone.
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && matches[index]) {
      e.preventDefault();
      go(matches[index].href);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => show(true)}
        aria-label={t("search")}
        className="flex size-10 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:text-foreground xl:h-9 xl:w-[260px] xl:justify-start xl:border xl:border-border xl:bg-card xl:px-3 xl:hover:border-muted-foreground"
      >
        <Search className="size-[18px] xl:size-4" />
        <span className="hidden flex-1 text-left xl:inline">{t("search")}</span>
        <kbd className="hidden rounded-[5px] border border-border bg-card-2 px-1.5 py-0.5 font-mono text-[11px] leading-none xl:inline">
          Ctrl K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent
          showCloseButton={false}
          className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogTitle className="sr-only">{t("search")}</DialogTitle>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls="page-search-list"
              aria-activedescendant={matches[index] ? `page-search-${index}` : undefined}
              aria-label={t("search")}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={onInputKey}
              placeholder={t("searchPlaceholder")}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul id="page-search-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {matches.map((page, i) => (
              <li
                key={page.href}
                id={`page-search-${i}`}
                role="option"
                aria-selected={i === index}
                onMouseEnter={() => setIndex(i)}
                onClick={() => go(page.href)}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm",
                  i === index && "bg-accent",
                )}
              >
                <page.icon className="size-4 text-muted-foreground" />
                <span className="flex-1">{tNav(page.labelKey)}</span>
                {i === index && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
              </li>
            ))}
          </ul>
          {matches.length === 0 && (
            <p className="px-3 pt-4 pb-8 text-center text-sm text-muted-foreground">{t("searchEmpty")}</p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
