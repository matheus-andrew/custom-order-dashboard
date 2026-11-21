function splitTimestamp(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)$/i.exec(value);
  if (!match) return { wholeSecond: Number.NaN, fraction: "" };
  const zone = match[3].toUpperCase();
  const normalizedZone = zone === "Z"
    ? zone
    : /^[+-]\d{2}$/.test(zone)
      ? `${zone}:00`
      : /^[+-]\d{4}$/.test(zone)
        ? `${zone.slice(0, 3)}:${zone.slice(3)}`
        : zone;
  return {
    wholeSecond: Date.parse(`${match[1].replace(" ", "T")}${normalizedZone}`),
    fraction: match[2] ?? "",
  };
}

export function compareVersionTimestamps(left: string, right: string) {
  const leftParts = splitTimestamp(left);
  const rightParts = splitTimestamp(right);
  if (!Number.isFinite(leftParts.wholeSecond) || !Number.isFinite(rightParts.wholeSecond)) return 0;
  if (leftParts.wholeSecond !== rightParts.wholeSecond) {
    return leftParts.wholeSecond < rightParts.wholeSecond ? -1 : 1;
  }

  const precision = Math.max(leftParts.fraction.length, rightParts.fraction.length);
  const leftFraction = leftParts.fraction.padEnd(precision, "0");
  const rightFraction = rightParts.fraction.padEnd(precision, "0");
  return leftFraction === rightFraction ? 0 : leftFraction < rightFraction ? -1 : 1;
}
