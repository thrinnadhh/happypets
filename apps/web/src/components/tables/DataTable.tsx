type Column<T> = {
  key: keyof T | string;
  title: string;
  render: (row: T) => React.ReactNode;
};

export function DataTable<T>({
  columns,
  rows,
}: {
  columns: Column<T>[];
  rows: T[];
}): JSX.Element {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-soft">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {columns.map((column) => (
                <th key={column.title} className="whitespace-nowrap px-4 py-3.5">
                  {column.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm text-slate-700">
            {rows.map((row, index) => (
              <tr
                key={index}
                className="transition-colors hover:bg-brand-50/35"
              >
                {columns.map((column) => (
                  <td key={column.title} className="px-4 py-3.5 align-middle">
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
