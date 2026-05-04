"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  CircleDollarSign,
  LayoutDashboard,
  PackageOpen,
  ReceiptText,
  Settings,
  Users,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import type { MemberRole } from "@/lib/business-context";

const ownerMenuNavigation = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dasbor" },
  { href: "/clients", icon: Users, label: "Klien" },
  { href: "/projects", icon: BriefcaseBusiness, label: "Proyek" },
];

const staffMenuNavigation = [
  { href: "/clients", icon: Users, label: "Klien" },
  { href: "/projects", icon: BriefcaseBusiness, label: "Proyek" },
];

const managementNavigation = [
  { href: "/materials", icon: PackageOpen, label: "Bahan" },
  { href: "/payments", icon: CircleDollarSign, label: "Pembayaran" },
  { href: "/expenses", icon: ReceiptText, label: "Pengeluaran" },
];

const ownerNavigation = [
  { href: "/reports", icon: BarChart3, label: "Laporan" },
  { href: "/settings", icon: Settings, label: "Pengaturan" },
];

function NavigationItem({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ComponentType<{ "aria-hidden"?: boolean; size?: number }>;
  label: string;
}) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link className={`nav-item ${isActive ? "nav-item-active" : ""}`} href={href}>
      <Icon aria-hidden size={30} />
      {label}
    </Link>
  );
}

export function AppShell({
  businessName,
  children,
  role,
}: {
  businessName: string;
  children: React.ReactNode;
  role: MemberRole;
}) {
  const menuNavigation =
    role === "owner" ? ownerMenuNavigation : staffMenuNavigation;
  const roleLabel = role === "owner" ? "Owner" : "Staff";
  const roleDescription =
    role === "owner" ? "Profit dashboard aktif" : "Workflow operasional";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">PL</span>
          <div>
            <strong>Project Ledger</strong>
            <span>{businessName}</span>
          </div>
        </div>

        <nav className="nav-section" aria-label="Menu utama">
          <span className="nav-label">MENU UTAMA</span>
          {menuNavigation.map((item) => (
            <NavigationItem key={item.href} {...item} />
          ))}
        </nav>

        <nav className="nav-section" aria-label="Manajemen">
          <span className="nav-label">MANAJEMEN</span>
          {managementNavigation.map((item) => (
            <NavigationItem key={item.href} {...item} />
          ))}
        </nav>

        {role === "owner" ? (
          <nav className="nav-section" aria-label="Laporan dan sistem">
            <span className="nav-label">SISTEM</span>
            {ownerNavigation.map((item) => (
              <NavigationItem key={item.href} {...item} />
            ))}
          </nav>
        ) : null}

        <div className="sidebar-user">
          <span className="avatar">{roleLabel.charAt(0)}</span>
          <div>
            <strong>{roleLabel}</strong>
            <p>{roleDescription}</p>
          </div>
        </div>

        <ThemeToggle />
      </aside>
      <main className="main-area">{children}</main>
    </div>
  );
}
