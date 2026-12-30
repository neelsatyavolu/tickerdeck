"use client";

import Link from "next/link";
import { useEffect, useRef, ViewTransition } from "react";
import { loadListings } from "@/lib/client/symbolIndex";
import { usePathname, useRouter } from "next/navigation";
import { AssistantProvider } from "./Assistant";
import { Icon, Mark } from "./Icon";
import { LivePricesProvider } from "./LivePrices";
import { useGlide } from "./motion";
import { PortfoliosProvider } from "./Portfolios";
import { SymbolSearch } from "./SymbolSearch";
import { DashboardsProvider } from "./Dashboards";
import { WatchlistProvider } from "./Watchlist";
import { FeedBadge } from "./ui";
import { Footer } from "./Footer";

const NAV = [
  { href: "/", label: "Home", on: (p: string) => p === "/" },
  { href: "/portfolios", label: "Portfolios", on: (p: string) => p === "/portfolios" || p.startsWith("/p/") },
  { href: "/d", label: "Dashboards", on: (p: string) => p === "/d" || p.startsWith("/d/") },
  { href: "/watchlist", label: "Watchlist", on: (p: string) => p === "/watchlist" },
  { href: "/news", label: "News", on: (p: string) => p === "/news" },
  { href: "/insights", label: "AI insights", on: (p: string) => p === "/insights" },
];

/** A page arrives from the side its link is on; anything deeper comes from the right. */
const ENTER = { back: "page-back", swap: "page-swap", default: "page-forward" };

function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const bar = useRef<HTMLElement>(null);
  const nav = useGlide<HTMLElement>();
  const at = NAV.findIndex((n) => n.on(pathname));

  // Warm the search index in the background so the first search is instant.
  useEffect(() => {
    const t = setTimeout(() => loadListings().catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, []);

  // The line under the header appears once something is behind it.
  useEffect(() => {
    const onScroll = () => bar.current?.toggleAttribute("data-scrolled", window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // On a phone the links scroll sideways; keep the current one in view.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>("[data-on]");
    const row = nav.current?.parentElement;
    if (link && row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: link.offsetLeft - 24 });
  }, [pathname, nav]);

  const direction = (i: number) => (at === -1 ? "swap" : i < at ? "back" : "forward");
  const inSettings = pathname === "/settings";
  return (
    <header className="topbar" ref={bar}>
      <div className="topbar-inner">
        <Link href="/" className="brand" transitionTypes={["back"]}><Mark />tickerquill</Link>
        <div className="topbar-links">
          <nav className="nav glide" aria-label="Main" ref={nav}>
            {NAV.map((n, i) => (
              <Link key={n.href} href={n.href} transitionTypes={[direction(i)]} aria-current={i === at ? "page" : undefined} data-on={i === at ? "" : undefined}>{n.label}</Link>
            ))}
          </nav>
          <FeedBadge />
        </div>
        <SymbolSearch prefetch onSelect={(s) => s && router.push(`/s/${encodeURIComponent(s)}`)} />
        <Link href="/settings" className="btn btn-icon" aria-label="Settings" title="Settings" aria-current={inSettings ? "page" : undefined}><Icon name="settings" /></Link>
      </div>
    </header>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} default="none" enter={ENTER} exit={ENTER}>
      <main className="page">{children}</main>
    </ViewTransition>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <LivePricesProvider>
      <PortfoliosProvider>
        <WatchlistProvider>
          <DashboardsProvider>
            <AssistantProvider>
              <TopBar />
              <Page>{children}</Page>
              <Footer />
            </AssistantProvider>
          </DashboardsProvider>
        </WatchlistProvider>
      </PortfoliosProvider>
    </LivePricesProvider>
  );
}
