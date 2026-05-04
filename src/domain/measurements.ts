export const defaultMeasurementFields = [
  { key: "lingkar_dada", label: "Lingkar dada" },
  { key: "pinggang", label: "Pinggang" },
  { key: "pinggul", label: "Pinggul" },
  { key: "bahu", label: "Bahu" },
  { key: "panjang_lengan", label: "Panjang lengan" },
  { key: "panjang_baju", label: "Panjang baju" },
  { key: "panjang_rok_celana", label: "Panjang rok/celana" },
  { key: "leher", label: "Leher" },
] as const;

export type MeasurementKey = (typeof defaultMeasurementFields)[number]["key"];

export type MeasurementValues = Partial<Record<MeasurementKey, string>>;

export function normalizeMeasurementValues(
  values: Record<string, FormDataEntryValue | null | undefined>,
): MeasurementValues {
  return defaultMeasurementFields.reduce<MeasurementValues>((normalized, field) => {
    const value = values[field.key]?.toString().trim();

    if (value) {
      normalized[field.key] = value;
    }

    return normalized;
  }, {});
}

export function formatMeasurementLabel(key: string) {
  return (
    defaultMeasurementFields.find((field) => field.key === key)?.label ??
    key.replaceAll("_", " ")
  );
}
