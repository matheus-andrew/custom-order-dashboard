export type LocalListOption = { label: string; value: string };

export function LocalListToolbar({
  countLabel,
  displayCount,
  filter,
  filterLabel,
  filterOptions,
  onFilterChange,
  onQueryChange,
  onReset,
  onSortChange,
  query,
  queryLabel,
  queryPlaceholder,
  resetDisabled = true,
  sort,
  sortLabel,
  sortOptions,
  totalCount,
}: {
  countLabel: string;
  displayCount: number;
  filter?: string;
  filterLabel?: string;
  filterOptions?: LocalListOption[];
  onFilterChange?: (value: string) => void;
  onQueryChange: (value: string) => void;
  onReset?: () => void;
  onSortChange?: (value: string) => void;
  query: string;
  queryLabel: string;
  queryPlaceholder: string;
  resetDisabled?: boolean;
  sort?: string;
  sortLabel?: string;
  sortOptions?: LocalListOption[];
  totalCount: number;
}) {
  return (
    <div className="local-list-toolbar" role="group" aria-label={`Pencarian dan filter ${countLabel}`}>
      <label className="local-list-control local-list-search">
        <span>{queryLabel}</span>
        <input
          className="input"
          onChange={(event) => onQueryChange(event.currentTarget.value)}
          placeholder={queryPlaceholder}
          type="search"
          value={query}
        />
      </label>
      {filterLabel && filterOptions && onFilterChange ? (
        <label className="local-list-control">
          <span>{filterLabel}</span>
          <select className="select" onChange={(event) => onFilterChange(event.currentTarget.value)} value={filter}>
            {filterOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ) : null}
      {sortLabel && sortOptions && onSortChange ? (
        <label className="local-list-control">
          <span>{sortLabel}</span>
          <select className="select" onChange={(event) => onSortChange(event.currentTarget.value)} value={sort}>
            {sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ) : null}
      <p aria-live="polite" className="muted local-list-count">
        {totalCount === 0 ? `Tidak ada ${countLabel}` : `${displayCount} dari ${totalCount} ${countLabel}`}
      </p>
      {onReset ? (
        <button className="button-secondary local-list-reset" disabled={resetDisabled} onClick={onReset} type="button">
          Atur ulang
        </button>
      ) : null}
    </div>
  );
}
