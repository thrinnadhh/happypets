import { ReactNode } from "react";

export type FilterOption = {
  value: string;
  label: string;
};

export type FilterSelectConfig = {
  id: string;
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
};

export type AdminFilterBarProps = {
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  filters?: FilterSelectConfig[];
  sortValue?: string;
  sortOptions?: FilterOption[];
  onSortChange?: (value: string) => void;
  extra?: ReactNode;
  shownCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  onClear: () => void;
};

export function AdminFilterBar({
  searchValue,
  searchPlaceholder = "Search…",
  onSearchChange,
  filters = [],
  sortValue,
  sortOptions,
  onSortChange,
  extra,
  shownCount,
  totalCount,
  hasActiveFilters,
  onClear,
}: AdminFilterBarProps): JSX.Element {
  return (
    <div className="space-y-2.5 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
      <div className="flex flex-wrap items-end gap-2.5">
        {onSearchChange !== undefined ? (
          <label className="min-w-[200px] flex-1">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
              Search
            </span>
            <input
              type="search"
              value={searchValue ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="input w-full py-1.5 text-sm"
            />
          </label>
        ) : null}

        {filters.map((filter) => (
          <label key={filter.id} className="min-w-[140px]">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
              {filter.label}
            </span>
            <select
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              className="input w-full py-1.5 text-sm"
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        ))}

        {sortOptions && sortOptions.length > 0 && onSortChange ? (
          <label className="min-w-[160px]">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
              Sort by
            </span>
            <select
              value={sortValue ?? sortOptions[0].value}
              onChange={(e) => onSortChange(e.target.value)}
              className="input w-full py-1.5 text-sm"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {extra}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          Showing <strong className="text-ink">{shownCount}</strong> of{" "}
          <strong className="text-ink">{totalCount}</strong>
        </span>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onClear}
            className="font-semibold text-brand-700 hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
