import { Zap } from "lucide-react";
import Link from "@/components/app-link";
import { ThemeToggle } from "@/components/theme-toggle";

export function PublicHeader({ children }: { children?: React.ReactNode }) {
  return (
    <nav className={children ? "marketing-nav" : "public-header"} aria-label="Navigasi utama">
      <Link href="/" className="public-brand"><Zap size={18} aria-hidden />Project Ledger</Link>
      <div className="public-controls">{children}<ThemeToggle compact /></div>
    </nav>
  );
}
