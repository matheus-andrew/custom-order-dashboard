import { Suspense } from "react";
import MaterialsClient from "./materials-client";

export default function MaterialsPage() {
  return <Suspense fallback={<p role="status">Memuat bahan…</p>}><MaterialsClient /></Suspense>;
}
