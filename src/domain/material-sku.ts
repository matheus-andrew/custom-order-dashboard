export type MaterialSkuDetails = {
  color?: string | null;
  name: string;
  skuCode?: string | null;
  widthCm?: number | string | null;
};

export function formatMaterialSku({
  color,
  name,
  skuCode,
  widthCm,
}: MaterialSkuDetails) {
  return [
    name,
    color ? `warna ${color}` : null,
    skuCode ? `code ${skuCode}` : null,
    widthCm ? `lebar ${Number(widthCm)} cm` : null,
  ]
    .filter(Boolean)
    .join(" / ");
}
