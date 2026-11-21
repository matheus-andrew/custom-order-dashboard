export function searchListItems<T>(
  items: T[],
  query: string,
  getSearchValues: (item: T) => Array<string | null | undefined>,
) {
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");

  if (!normalizedQuery) return items;

  return items.filter((item) =>
    getSearchValues(item)
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLocaleLowerCase("id-ID").includes(normalizedQuery)),
  );
}

export function compareLocaleText(left: string, right: string) {
  return left.localeCompare(right, "id-ID", { sensitivity: "base" });
}

export function compareNullableDate(left: string | null | undefined, right: string | null | undefined) {
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  return left.localeCompare(right);
}
