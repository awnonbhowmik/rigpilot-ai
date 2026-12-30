"use client";

import Link from "next/link";
import { OfflineAccess } from "@/features/offline/access";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  FlaskConical,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { navigation } from "./navigation";
import { ThemeToggle } from "./theme-toggle";
import { useOwnerSessionGuard } from "./owner-session";

const allLinks = navigation.flatMap(({ links }) => links);

export function AppShell({
  children,
  owner = false,
}: {
  children: ReactNode;
  owner?: boolean;
}) {
  useOwnerSessionGuard(owner);
  const pathname = usePathname();
  const catalogPage =
    pathname === "/catalog" || pathname.startsWith("/catalog/");
  const shoppingPage = pathname === "/builder/shopping";
  const ownerArea =
    owner &&
    (catalogPage ||
      shoppingPage ||
      [
        "/dashboard",
        "/builds",
        "/inventory",
        "/purchases",
        "/watchlist",
        "/notifications",
        "/workspace-data",
        "/optimizer",
        "/systems",
        "/upgrade",
        "/ownership",
        "/benchmarks",
        "/deals",
        "/builder/manual",
        "/settings",
      ].includes(pathname));
  const active =
    allLinks.find(({ href }) => href === pathname) ??
    allLinks.find(({ href }) => catalogPage && href === "/catalog") ??
    allLinks.find(({ href }) => shoppingPage && href === "/builder/manual") ??
    allLinks[0];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchDialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const mobileClose = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const visibleLinks = allLinks.filter(({ label }) =>
    label.toLowerCase().includes(query.toLowerCase().trim()),
  );

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchDialog.current?.showModal();
        searchInput.current?.focus();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 821px)");
    mobileClose.current?.focus();

    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMobileOpen(false);
    }
    function handleDrawerKeys(event: KeyboardEvent) {
      if (event.key === "Escape" && !searchDialog.current?.open) {
        event.preventDefault();
        setMobileOpen(false);
        requestAnimationFrame(() => mobileTrigger.current?.focus());
      }
      if (event.key === "Tab" && !searchDialog.current?.open) {
        const controls = sidebar.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        );
        const first = controls?.[0];
        const last = controls?.[controls.length - 1];
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last &&
          first
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", handleDrawerKeys);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", handleDrawerKeys);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [mobileOpen]);

  function closeDrawer() {
    setMobileOpen(false);
    requestAnimationFrame(() => mobileTrigger.current?.focus());
  }

  function openSearch() {
    searchDialog.current?.showModal();
    searchInput.current?.focus();
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {mobileOpen && (
        <button
          type="button"
          className="nav-scrim"
          aria-label="Close navigation"
          tabIndex={-1}
          onClick={closeDrawer}
        />
      )}
      <aside
        ref={sidebar}
        id="app-sidebar"
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen || undefined}
        aria-label={mobileOpen ? "Workspace navigation" : undefined}
        className={mobileOpen ? "sidebar sidebar-open" : "sidebar"}
      >
        <div className="sidebar-top">
          <Link
            className="brand"
            href="/dashboard"
            onClick={closeDrawer}
            aria-label="RigPilot AI dashboard"
          >
            <span className="brand-icon">
              <Cpu size={23} strokeWidth={2.15} />
            </span>
            <span>
              RigPilot <strong>AI</strong>
            </span>
          </Link>
          <Button
            ref={mobileClose}
            type="button"
            variant="ghost"
            size="icon"
            className="mobile-close"
            aria-label="Close navigation"
            onClick={closeDrawer}
          >
            <X size={20} />
          </Button>
        </div>
        <nav aria-label="Main navigation" className="sidebar-nav">
          {navigation.map(({ title, links }) => (
            <div className="nav-group" key={title}>
              <p>{title}</p>
              {links.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="nav-link"
                  aria-current={active.href === href ? "page" : undefined}
                  onClick={mobileOpen ? closeDrawer : undefined}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-demo-icon">
            <FlaskConical size={17} />
          </span>
          <span>
            <strong>{ownerArea ? "Owner workspace" : "Demo workspace"}</strong>
            <small>
              {ownerArea
                ? "Private records"
                : shoppingPage ||
                    pathname.startsWith("/catalog") ||
                    pathname === "/builder/manual"
                  ? "Live prices disabled"
                  : "Sample data only"}
            </small>
          </span>
        </div>
        <OfflineAccess />
      </aside>
      <div className="workspace" inert={mobileOpen}>
        <header className="topbar">
          <div className="topbar-left">
            <Button
              ref={mobileTrigger}
              type="button"
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={21} />
            </Button>
            <span className="breadcrumb-prefix">
              Workspace <ChevronRight size={14} />
            </span>
            <span className="breadcrumb-current">
              {shoppingPage ? "Shopping Plan" : active.label}
            </span>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="search-trigger"
              onClick={openSearch}
              aria-label="Search workspace"
            >
              <Search size={16} />
              <span>Search workspace...</span>
              <kbd>Ctrl K</kbd>
            </button>
            <Badge tone="accent" className="topbar-demo">
              <span className="demo-dot" />{" "}
              {ownerArea ? "Owner mode" : "Demo mode"}
            </Badge>
            <ThemeToggle />
          </div>
        </header>
        <main className="main-content" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
      <dialog
        ref={searchDialog}
        className="search-dialog"
        onClose={() => setQuery("")}
        aria-labelledby="search-title"
      >
        <div className="search-dialog-header">
          <h2 id="search-title">Search workspace</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close search"
            onClick={() => searchDialog.current?.close()}
          >
            <X size={19} />
          </Button>
        </div>
        <input
          ref={searchInput}
          aria-label="Find a page"
          placeholder="Find a page..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="search-results">
          {visibleLinks.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => searchDialog.current?.close()}
            >
              <Icon size={16} /> {label} <ArrowRight size={15} />
            </Link>
          ))}
          {visibleLinks.length === 0 && <p role="status">No matching pages.</p>}
        </div>
      </dialog>
    </div>
  );
}
