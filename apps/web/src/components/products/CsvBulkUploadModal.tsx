import { ChangeEvent, useState } from "react";
import { productCategories } from "@/data/catalog";
import { Product, ProductCategory, ProductTag, ShopLocation } from "@/types";

type ProductInput = Omit<Product, "id" | "soldCount" | "revenue">;

type ParsedCsvRow = {
  rowNumber: number;
  input: ProductInput;
  error?: string;
};

const SAMPLE_CSV = [
  "name,brand,category,product_type,life_stage,price,discount,quantity,weight,packet_count,description,image,display_section,position,tags",
  '"Royal Canin Maxi Adult 4kg",Royal Canin,Dog,Dry Food,Adult,2950,10,20,4 kg,1,"Complete dry food for adult large-breed dogs",https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80,Dog,1,"trending|bestseller"',
  '"Whiskas Tuna Wet Food 12pk",Whiskas,Cat,Wet Food,Adult,540,5,30,12 x 85 g,12,"Delicious tuna gravy pouches for adult cats",https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=600&q=80,Cat,2,"trending"',
].join("\n");

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\r" && next === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (char === "\n" || char === "\r") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function normalizeCategory(raw: string): ProductCategory {
  const lower = raw.trim().toLowerCase();
  const match = productCategories.find((cat) => cat.toLowerCase() === lower);
  return match ?? "Dog";
}

function normalizeTags(raw: string): ProductTag[] {
  const allowed: ProductTag[] = ["trending", "bestseller", "new", "recommended", "treats"];
  return raw
    .split(/[|;,]/)
    .map((v) => v.trim().toLowerCase())
    .filter((v): v is ProductTag => allowed.includes(v as ProductTag));
}

export function CsvBulkUploadModal({
  open,
  availableShops,
  onClose,
  onCreateProduct,
}: {
  open: boolean;
  availableShops: ShopLocation[];
  onClose: () => void;
  onCreateProduct: (input: ProductInput) => Promise<void>;
}): JSX.Element | null {
  const [parsedRows, setParsedRows] = useState<ParsedCsvRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const [resultNotice, setResultNotice] = useState("");

  if (!open) {
    return null;
  }

  const handleDownloadSample = (): void => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "happypets-products-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileSelect = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    setError("");
    setResultNotice("");
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const matrix = parseCsvMatrix(text);
      if (matrix.length < 2) {
        setError("CSV must contain a header row and at least one product row.");
        setParsedRows([]);
        return;
      }

      const headers = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_"));
      const idx = (key: string): number => headers.indexOf(key);
      const val = (r: string[], key: string): string => {
        const i = idx(key);
        return i >= 0 ? (r[i] ?? "").trim() : "";
      };

      const defaultShop = availableShops[0];
      const rows: ParsedCsvRow[] = matrix.slice(1).map((r, i) => {
        const name = val(r, "name");
        const price = Number(val(r, "price"));
        const discount = Math.min(90, Math.max(0, Number(val(r, "discount") || 0)));
        const quantity = Math.max(0, Math.trunc(Number(val(r, "quantity") || 10)));
        const packetCount = Math.max(1, Math.trunc(Number(val(r, "packet_count") || 1)));
        const position = Math.max(1, Math.trunc(Number(val(r, "position") || i + 1)));
        const category = normalizeCategory(val(r, "category") || "Dog");
        const displayRaw = val(r, "display_section");
        const displaySection = displayRaw.toLowerCase() === "home" ? "Home" : normalizeCategory(displayRaw || category);
        const image = val(r, "image") || "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80";

        let rowError: string | undefined;
        if (!name || name.length < 2) rowError = "Missing product name";
        else if (!Number.isFinite(price) || price <= 0) rowError = "Invalid price";

        return {
          rowNumber: i + 2,
          error: rowError,
          input: {
            name,
            brand: val(r, "brand") || "HappyPets",
            category,
            productType: val(r, "product_type") || "Dry Food",
            lifeStage: val(r, "life_stage") || "All Ages",
            price: Number.isFinite(price) ? price : 0,
            discount: Number.isFinite(discount) ? discount : 0,
            quantity,
            weight: val(r, "weight") || "500 g",
            packetCount,
            isSample: false,
            description: val(r, "description") || `${name} for ${category}`,
            image,
            gallery: [image],
            displaySection,
            position,
            tags: normalizeTags(val(r, "tags")),
            rating: 4.8,
            shopInventories: defaultShop
              ? [{ shopId: defaultShop.id, shopName: defaultShop.name, stockQuantity: quantity, isActive: true }]
              : [],
          },
        };
      });

      setParsedRows(rows);
    } catch {
      setError("Unable to parse CSV file.");
      setParsedRows([]);
    }
  };

  const validRows = parsedRows.filter((r) => !r.error);

  const handleImport = async (): Promise<void> => {
    if (!validRows.length) return;
    setImporting(true);
    setError("");
    setResultNotice("");
    setProgress({ done: 0, total: validRows.length });

    let succeeded = 0;
    let failed = 0;
    for (let i = 0; i < validRows.length; i += 1) {
      try {
        await onCreateProduct(validRows[i].input);
        succeeded += 1;
      } catch {
        failed += 1;
      }
      setProgress({ done: i + 1, total: validRows.length });
    }

    setImporting(false);
    setResultNotice(
      `Imported ${succeeded} product${succeeded === 1 ? "" : "s"}${failed ? ` (${failed} failed)` : ""}.`,
    );
    if (succeeded > 0 && failed === 0) {
      setParsedRows([]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
      <div className="card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Bulk Import</p>
            <h2 className="mt-1 text-2xl font-extrabold text-ink">Upload Products via CSV 📥</h2>
            <p className="mt-1 text-xs text-muted">
              Import multiple products at once. Download the template to see all supported columns.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-muted hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleDownloadSample} className="btn-secondary px-4 py-2 text-xs">
            ⬇️ Download Sample CSV
          </button>
          <label className="btn-primary cursor-pointer px-4 py-2 text-xs">
            Choose CSV File
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void handleFileSelect(e)} />
          </label>
        </div>

        {error ? <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p> : null}
        {resultNotice ? (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            ✅ {resultNotice}
          </p>
        ) : null}

        {parsedRows.length ? (
          <div className="mt-5 space-y-3">
            <p className="text-xs font-bold text-ink">
              Preview: {validRows.length} valid / {parsedRows.length} total rows
            </p>
            <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-100">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {parsedRows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 text-muted">{r.rowNumber}</td>
                      <td className="px-3 py-2 font-semibold text-ink">{r.input.name || "—"}</td>
                      <td className="px-3 py-2">{r.input.category}</td>
                      <td className="px-3 py-2">₹{r.input.price}</td>
                      <td className="px-3 py-2">{r.input.quantity}</td>
                      <td className="px-3 py-2">
                        {r.error ? (
                          <span className="font-semibold text-rose-600">{r.error}</span>
                        ) : (
                          <span className="font-semibold text-emerald-700">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {importing ? (
                <span className="text-xs font-semibold text-muted">
                  Importing {progress.done} / {progress.total}…
                </span>
              ) : null}
              <button
                type="button"
                disabled={importing || !validRows.length}
                onClick={() => void handleImport()}
                className="btn-primary px-5 py-2.5 text-xs disabled:opacity-50"
              >
                {importing ? "Importing…" : `Import ${validRows.length} Products`}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
