import { Suspense } from "react";
import SettingsClient from "./settings-client";

export default function SettingsPage() {
  return <Suspense fallback={<p role="status">Memuat pengaturan…</p>}><SettingsClient /></Suspense>;
}
