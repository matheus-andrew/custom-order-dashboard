"use client";

import { ActionForm } from "@/components/action-form";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { signOutAction } from "@/app/(auth)/actions";

import Link from "@/components/app-link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import {
  BarChart3,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CalendarDays,
  LayoutDashboard,
  Layers,
  PackageOpen,
  ReceiptText,
  Settings,
  Users,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { useEndSession } from "@/components/session-resource-provider";
import type { MemberRole } from "@/lib/business-context";
import styles from "./app-shell.module.css";

const sidebarStorageKey = "project-ledger-sidebar-collapsed";
const sidebarChangeEvent = "project-ledger-sidebar-change";

const ownerMenuNavigation = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dasbor" },
  { href: "/calendar", icon: CalendarDays, label: "Kalender" },
  { href: "/clients", icon: Users, label: "Klien" },
  { href: "/projects", icon: BriefcaseBusiness, label: "Proyek" },
  { href: "/decisions", icon: Zap, label: "Keputusan" },
];

const staffMenuNavigation = [
  { href: "/calendar", icon: CalendarDays, label: "Kalender" },
  { href: "/clients", icon: Users, label: "Klien" },
  { href: "/projects", icon: BriefcaseBusiness, label: "Proyek" },
  { href: "/decisions", icon: Zap, label: "Keputusan" },
];

const managementNavigation = [
  { href: "/materials", icon: PackageOpen, label: "Bahan" },
  { href: "/payments", icon: CircleDollarSign, label: "Pembayaran" },
  { href: "/expenses", icon: ReceiptText, label: "Pengeluaran" },
];

const ownerNavigation = [
  { href: "/reports", icon: BarChart3, label: "Laporan" },
];

const settingsNavigation = { href: "/settings", icon: Settings, label: "Pengaturan" };

function WarmNavigation({ role }: { role: MemberRole }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const routes = ["/calendar", "/projects", "/clients", "/decisions", "/materials", "/payments", "/expenses", ...(role === "owner" ? ["/dashboard", "/reports"] : [])];
    const timers = routes.map((route, index) => window.setTimeout(() => {
      const warm = () => {
        if (!cancelled) router.prefetch(route, { kind: PrefetchKind.AUTO, onInvalidate: warm });
      };
      warm();
    }, 500 + index * 800));
    return () => {
      cancelled = true;
      timers.forEach(window.clearTimeout);
    };
  }, [role, router]);
  return null;
}

function matchesRoute(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MobileNavigation({ pathname, role }: { pathname: string; role: MemberRole }) {
  const groups = [
    { label: "Menu Utama", icon: LayoutDashboard, links: role === "owner" ? ownerMenuNavigation : staffMenuNavigation },
    { label: "Manajemen", icon: Layers, links: managementNavigation },
    { label: "Sistem", icon: Settings, links: role === "owner" ? [...ownerNavigation, settingsNavigation] : [settingsNavigation] },
  ];
  const [open, setOpen] = useState<number | null>(null);
  const navigation = useRef<HTMLElement>(null);
  const triggers = useRef<Array<HTMLButtonElement | null>>([]);
  const activeGroup = groups.findIndex(group => group.links.some(link => matchesRoute(pathname, link.href)));
  const current = open === null ? null : groups[open];

  useEffect(() => {
    if (open === null) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !navigation.current?.contains(event.target)) setOpen(null);
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !navigation.current?.getClientRects().length || open === null) return;
      setOpen(null);
      if (navigation.current.contains(document.activeElement)) triggers.current[open]?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissWithEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissWithEscape);
    };
  }, [open]);

  return (
    <nav ref={navigation} className={styles.mobileNavigation} aria-label="Navigasi ruang kerja">
      <div id="mobile-navigation-links" className={styles.submenu} data-group={open} hidden={!current}>
        {groups.map((group, index) => (
          <div key={group.label} hidden={open !== index} className={styles.childLinks} aria-label={group.label} role="group">
            {group.links.map(({ href, icon: Icon, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={matchesRoute(pathname, href) ? "page" : undefined}
                className={styles.navControl}
                onClick={() => setOpen(null)}
              >
                <Icon size={20} aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className={styles.groups}>
        {groups.map(({ label, icon: Icon }, index) => (
          <button
            key={label}
            ref={element => { triggers.current[index] = element; }}
            type="button"
            className={styles.navControl}
            aria-controls="mobile-navigation-links"
            aria-expanded={open === index}
            data-active={(open ?? activeGroup) === index}
            onClick={() => {
              const next = open === index ? null : index;
              setOpen(next);
              if (next !== null) {
                requestAnimationFrame(() => {
                  const submenu = navigation.current?.querySelector("#mobile-navigation-links");
                  const link = submenu?.querySelector<HTMLElement>('[aria-current="page"]') ?? submenu?.querySelector("a");
                  link?.focus({ preventScroll: true });
                });
              }
            }}
          >
            <Icon size={21} aria-hidden />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function NavigationItem({
  href,
  icon: Icon,
  label,
  collapsed,
}: {
  collapsed: boolean;
  href: string;
  icon: React.ComponentType<{ "aria-hidden"?: boolean; size?: number }>;
  label: string;
}) {
  const pathname = usePathname();
  const isActive = matchesRoute(pathname, href);

  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={`nav-item ${isActive ? "nav-item-active" : ""}`}
      href={href}
      title={collapsed ? label : undefined}
    >
      <Icon aria-hidden size={22} />
      <span className="nav-item-label">{label}</span>
    </Link>
  );
}

function getPageTitle(pathname: string) {
  if (pathname.startsWith("/calendar")) {
    return "Kalender Atelier";
  }

  if (pathname.startsWith("/decisions")) {
    return "Keputusan";
  }

  if (pathname.startsWith("/clients")) {
    return "Klien";
  }

  if (pathname.startsWith("/projects")) {
    return "Proyek";
  }

  if (pathname.startsWith("/materials")) {
    return "Bahan & Stock";
  }

  if (pathname.startsWith("/payments")) {
    return "Pembayaran";
  }

  if (pathname.startsWith("/expenses")) {
    return "Pengeluaran";
  }

  if (pathname.startsWith("/reports")) {
    return "Laporan";
  }

  if (pathname.startsWith("/settings")) {
    return "Pengaturan";
  }

  return "Dashboard";
}

function getStoredSidebarState() {
  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(sidebarStorageKey) === "true";
}

function getServerSidebarState() {
  return false;
}

function subscribeToSidebarUpdates(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(sidebarChangeEvent, callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(sidebarChangeEvent, callback);
  };
}

export function AppShell({
  businessName,
  businessPhoto,
  children,
  role,
  userName,
}: {
  businessName: string;
  businessPhoto: string | null;
  children: React.ReactNode;
  role: MemberRole;
  userName: string | null;
}) {
  const pathname = usePathname();
  const endSession = useEndSession();
  const isCollapsed = useSyncExternalStore(
    subscribeToSidebarUpdates,
    getStoredSidebarState,
    getServerSidebarState,
  );
  const menuNavigation =
    role === "owner" ? ownerMenuNavigation : staffMenuNavigation;
  const pageTitle = useMemo(() => getPageTitle(pathname), [pathname]);

  function toggleSidebar() {
    const nextValue = !isCollapsed;
    window.localStorage.setItem(sidebarStorageKey, String(nextValue));
    window.dispatchEvent(new Event(sidebarChangeEvent));
  }

  if (pathname === "/settings") return <>{children}</>;

  return (
    <div className={`app-shell ${isCollapsed ? "app-shell-collapsed" : ""}`}>
      <WarmNavigation role={role} />
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            {businessPhoto ? <Image alt="" height={36} src={businessPhoto} unoptimized width={36} /> : <Zap size={22} />}
          </span>
          <div>
            <strong title={businessName}>{businessName}</strong>
            <span title={userName ?? undefined}>{userName ?? (role === "owner" ? "Pemilik" : "Staf")}</span>
          </div>
        </div>

        <button
          aria-label={isCollapsed ? "Buka sidebar" : "Tutup sidebar"}
          aria-expanded={!isCollapsed}
          className="sidebar-toggle"
          onClick={toggleSidebar}
          type="button"
        >
          {isCollapsed ? (
            <ChevronRight aria-hidden size={18} />
          ) : (
            <ChevronLeft aria-hidden size={18} />
          )}
        </button>

        <nav className="nav-section" aria-label="Menu utama">
          <span className="nav-label">MENU UTAMA</span>
          {menuNavigation.map((item) => (
            <NavigationItem key={item.href} collapsed={isCollapsed} {...item} />
          ))}
        </nav>

        <nav className="nav-section" aria-label="Manajemen">
          <span className="nav-label">MANAJEMEN</span>
          {managementNavigation.map((item) => (
            <NavigationItem key={item.href} collapsed={isCollapsed} {...item} />
          ))}
        </nav>

        <nav className="nav-section" aria-label="Laporan dan sistem">
          <span className="nav-label">SISTEM</span>
          {role === "owner" && ownerNavigation.map((item) => (
            <NavigationItem key={item.href} collapsed={isCollapsed} {...item} />
          ))}
          <NavigationItem collapsed={isCollapsed} {...settingsNavigation} />
        </nav>
      </aside>
      <main className="main-area">
        <header className="app-topbar">
          <p className={`workspace-location ${styles.desktopLocation}`}><span>{businessName}</span><ChevronRight size={14} aria-hidden />{pageTitle}</p>
          <div className={styles.mobileBusiness}>
            <span className="brand-mark" aria-hidden>
              {businessPhoto ? <Image alt="" height={36} src={businessPhoto} unoptimized width={36} /> : <Zap size={20} />}
            </span>
            <strong>{businessName}</strong>
          </div>
          <div className="topbar-actions">
            <ThemeToggle compact />
            <ActionForm action={signOutAction} blocking={false}>
              <PendingSubmitButton className="button-secondary" onClick={endSession} pendingLabel="Keluar…">Keluar</PendingSubmitButton>
            </ActionForm>
          </div>
        </header>
        {children}
      </main>
      <MobileNavigation key={pathname} pathname={pathname} role={role} />
    </div>
  );
}
