function normalizeRole(role: string) {
  return role.trim().toLowerCase();
}

export function picColors(roles: readonly string[]): Map<string, string> {
  const names = [...new Set(roles.map(normalizeRole).filter(Boolean))].sort();
  return new Map(names.map((name, index) => [
    name,
    `hsl(${(index * 137.508) % 360} 65% 47%)`,
  ]));
}

export function picColorForRole(colors: Map<string, string>, role: string | null) {
  return role ? colors.get(normalizeRole(role)) : undefined;
}
