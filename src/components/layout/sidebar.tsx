"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useTotalUnread } from "@/hooks/use-total-unread";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import {
  ChevronsLeft,
  Crown,
  LogOut,
  MessageSquare,
  Settings,
  Shield,
  User,
  UserCog,
  UsersRound,
  X,
} from "lucide-react";
import { NAV_SECTIONS } from "@/components/layout/nav-items";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";
import type { AccountRole } from "@/lib/auth/roles";

// Per-role chip metadata used in the sidebar's account strip + the
// Members tab roster. Keeping this near both consumers in a single
// place avoids drift between the two surfaces — when a designer
// wants to recolour "agent" rows, this is the one diff.
const ROLE_CHIP: Record<
  AccountRole,
  { icon: typeof Crown; labelKey: string; className: string }
> = {
  owner: {
    icon: Crown,
    labelKey: "roleOwner",
    // Amber: scarce, immutable, "the boss" — gets visual emphasis.
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  admin: {
    icon: Shield,
    labelKey: "roleAdmin",
    // Primary-tinted: significant but not as scarce as owner.
    className:
      "border-primary/40 bg-primary/10 text-primary",
  },
  agent: {
    icon: UserCog,
    labelKey: "roleAgent",
    // Neutral slate: the operational default.
    className:
      "border-border bg-muted text-foreground",
  },
  viewer: {
    icon: User,
    labelKey: "roleViewer",
    // Muted slate: read-only role; visually quieter than agent.
    className:
      "border-border bg-card text-muted-foreground",
  },
};
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface SidebarProps {
  /** Controlled on mobile by the Header's hamburger button. Ignored on lg+. */
  open?: boolean;
  onClose?: () => void;
}

import { useTranslations } from "next-intl";

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();
  const { profile, profileLoading, account, accountRole, signOut } = useAuth();
  const totalUnread = useTotalUnread();
  const unreadNotifications = useUnreadNotifications();
  const { collapsed, toggle } = useSidebarCollapsed();
  // Only surface the account-name strip when it actually carries
  // information. A solo user's personal account is named after them
  // (the 017 signup trigger seeds it from `full_name`), so showing it
  // here would just duplicate the user name in the footer below. Once
  // the account is renamed or the user joins a shared account, the
  // name diverges and the strip becomes meaningful — that's the signal
  // we gate on. Wait for the profile fetch to settle first, otherwise
  // the strip flashes in once the row resolves (a layout jump).
  const showAccountStrip =
    !profileLoading &&
    !!account?.name &&
    account.name !== profile?.full_name;

  // Close the drawer when route changes — users opened it to navigate,
  // so once they pick a destination the drawer should get out of the way.
  useEffect(() => {
    onClose?.();
    // Only pathname drives this — onClose identity doesn't need to re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Lock body scroll and allow Escape to close while the drawer is open on
  // mobile. No-ops on desktop because the sidebar isn't positioned there.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop — only exists on mobile and only when open. Clicking
          it closes the drawer. Hidden from lg+ since the sidebar is
          part of the main flex row there. */}
      <button
        type="button"
        aria-label={t("closeMenu")}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-black/40 transition-opacity lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          // A detached black panel. Mobile: a drawer that slides in.
          "sidebar-panel on-dark float fixed inset-y-3 left-3 z-40 flex w-[248px] flex-col rounded-[18px] border border-sidebar-border bg-sidebar text-sidebar-foreground",
          "transition-[transform,width] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none",
          open ? "translate-x-0" : "-translate-x-[110%]",
          // Desktop: part of the row, always visible, optionally an icon rail.
          "lg:static lg:my-3 lg:ml-3 lg:w-(--sidebar-w) lg:shrink-0 lg:translate-x-0",
        )}
        aria-label={t("primaryNav")}
      >
        {/* Logo row. On mobile we put a close button here; on desktop the
            close button is hidden since the sidebar is always-visible. */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-4 short:h-14 lg:rail:justify-center lg:rail:px-0">
          <Link href="/dashboard" aria-label={t("title")} className="flex min-w-0 items-center gap-2.5">
            <div className="bubble flex h-9 w-9 shrink-0 items-center justify-center bg-primary text-primary-foreground">
              <MessageSquare className="h-4 w-4" />
            </div>
            <span className="font-heading text-[15px] leading-tight font-semibold text-foreground lg:rail:hidden">
              {t("title")}
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main navigation */}
        <nav className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 pt-1 pb-4 short:space-y-1.5 short:pb-2 [scrollbar-width:none]">
          {NAV_SECTIONS.map((section) => (
            <div key={section.titleKey}>
              <div className="px-3 pb-1.5 text-xs font-medium text-muted-foreground lg:rail:hidden short:sr-only">
                {t(section.titleKey)}
              </div>
              <div className="mx-auto mb-2 hidden h-px w-6 bg-sidebar-border lg:rail:block short:mb-1.5" />
              <ul className="flex flex-col gap-0.5 short:gap-0">
                {section.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href));

                  // The inbox count hides while you are in the inbox. The
                  // notifications count stays: it is cleared by marking them
                  // read, not by opening the page.
                  const count =
                    item.href === "/inbox" && !isActive
                      ? totalUnread
                      : item.href === "/notifications"
                        ? unreadNotifications
                        : 0;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        // The rail hides the label, so name it on hover.
                        title={collapsed ? t(item.labelKey) : undefined}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "relative flex h-10 items-center gap-3 px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset short:h-8 pointer-coarse:h-11 lg:rail:justify-center lg:rail:px-0",
                          isActive
                            ? "bubble bg-primary font-medium text-primary-foreground focus-visible:ring-primary-foreground"
                            : "rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <item.icon className="size-[18px] shrink-0" />
                        <span className="flex-1 truncate lg:rail:sr-only">
                          {t(item.labelKey)}
                        </span>
                        {item.beta && (
                          <span
                            className={cn(
                              "rounded-[5px] border px-1.5 py-0.5 text-[10px] leading-none font-medium lg:rail:hidden",
                              isActive ? "border-primary-foreground/30" : "border-border",
                            )}
                          >
                            {t("beta")}
                          </span>
                        )}
                        {count > 0 && (
                          <span
                            aria-label={t(
                              item.href === "/inbox"
                                ? "unreadConversations"
                                : "unreadNotifications",
                              { count },
                            )}
                            className={cn(
                              "grid h-5 min-w-5 place-items-center rounded-[6px] px-1.5 text-[11px] font-semibold tabular-nums",
                              "lg:rail:absolute lg:rail:top-1 lg:rail:right-1 lg:rail:h-4 lg:rail:min-w-4 lg:rail:px-1 lg:rail:text-[10px]",
                              isActive
                                ? "bg-primary-foreground text-primary"
                                : "bg-primary text-primary-foreground",
                            )}
                          >
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* User section */}
        <div className="shrink-0 border-t border-border p-3 short:py-2">
          {/* Account name display — surfaced only when the account
              name differs from the user's own name (see
              `showAccountStrip`). For a default solo account the two
              match, so we hide it to avoid duplicating the user name
              below; for renamed or shared accounts it tells the user
              which account they're acting in. */}
          {showAccountStrip && account?.name ? (
            <div className="mb-2 flex items-center gap-2 px-1.5 text-xs short:mb-1 lg:rail:hidden text-muted-foreground">
              <UsersRound className="size-3.5 shrink-0" />
              {/* `title=` exposes the full name on hover when it
                  gets truncated (long account names + narrow
                  sidebars). Cheap a11y win. */}
              <span className="truncate" title={account.name}>
                {account.name}
              </span>
              {accountRole ? (
                // Always render the chip — owners used to be
                // invisible here, which made them indistinguishable
                // from admins at a glance. Now everyone sees their
                // role (with a colour cue) regardless of tier.
                (() => {
                  const meta = ROLE_CHIP[accountRole];
                  const Icon = meta.icon;
                  return (
                    <span
                      className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[11px] font-medium ${meta.className}`}
                    >
                      <Icon className="size-3" />
                      {t(meta.labelKey as string)}
                    </span>
                  );
                })()
              ) : null}
            </div>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-muted focus:outline-none focus-visible:bg-muted data-popup-open:bg-muted lg:rail:justify-center">
              <Avatar className="size-9 shrink-0">
                {profile?.avatar_url ? (
                  <AvatarImage
                    src={profile.avatar_url}
                    alt={profile.full_name ?? t("defaultAvatar")}
                  />
                ) : null}
                <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                  {profile?.full_name?.charAt(0)?.toUpperCase() ??
                    profile?.email?.charAt(0)?.toUpperCase() ??
                    "U"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 lg:rail:hidden">
                <p className="truncate text-sm font-medium text-foreground">
                  {profile?.full_name ?? t("defaultUser")}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {profile?.email ?? ""}
                </p>
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              side="top"
              sideOffset={6}
              className="min-w-56 bg-popover text-popover-foreground ring-border"
            >
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=profile"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <User className="size-4" />
                {t("menuProfile")}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=whatsapp"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <Settings className="size-4" />
                {t("menuSettings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                onClick={signOut}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <LogOut className="size-4" />
                {t("menuSignOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            onClick={toggle}
            aria-label={t(collapsed ? "expand" : "collapse")}
            aria-expanded={!collapsed}
            className="mt-1 hidden h-10 w-full short:mt-0 short:h-8 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:flex lg:rail:justify-center lg:rail:px-0"
          >
            <ChevronsLeft className="size-4 transition-transform rail:rotate-180" />
            <span className="rail:hidden">{t("collapse")}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
