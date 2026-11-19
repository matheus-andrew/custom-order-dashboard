export function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    currency: "IDR",
    maximumFractionDigits: 0,
    style: "currency",
  }).format(value);
}

export function parseRupiahInput(
  value: FormDataEntryValue | number | null | undefined,
) {
  if (typeof value === "number") {
    return value;
  }

  const digits = value?.toString().replace(/\D/g, "") ?? "";

  return digits ? Number(digits) : 0;
}

export function parseOptionalRupiahInput(
  value: FormDataEntryValue | number | null | undefined,
) {
  if (typeof value === "number") {
    return value;
  }

  const digits = value?.toString().replace(/\D/g, "") ?? "";

  return digits ? Number(digits) : undefined;
}

export function formatPercent(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
    style: "percent",
  }).format(value / 100);
}
