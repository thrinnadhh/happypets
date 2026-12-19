import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AdminFilterBar } from "@/components/admin/AdminFilterBar";
import { EmptyState } from "@/components/common/EmptyState";
import { FloatingActionButton } from "@/components/common/FloatingActionButton";
import { Loader } from "@/components/common/Loader";
import { PageTransition } from "@/components/common/PageTransition";
import { Sidebar } from "@/components/layout/Sidebar";
import { CsvBulkUploadModal } from "@/components/products/CsvBulkUploadModal";
import { ProductFormModal } from "@/components/products/ProductFormModal";
import { DataTable } from "@/components/tables/DataTable";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog } from "@/contexts/CatalogContext";
import { displaySectionLabels, getCategoryLabel, productCategories, productTagLabels, sortProductsByPosition } from "@/data/catalog";
import { formatInr } from "@/lib/commerce";
import { fetchSelectableShopsFromSupabase } from "@/lib/supabase";
import { adminLinks } from "@/pages/admin/navigation";
import { Product, ProductCategory, ShopLocation } from "@/types";

export function AdminProductsPage(): JSX.Element {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const { products, loading, createProduct, updateProduct, deleteProduct } = useCatalog();
  const [open, setOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [editPickerOpen, setEditPickerOpen] = useState(false);
  const [editPickerQuery, setEditPickerQuery] = useState("");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [availableShops, setAvailableShops] = useState<ShopLocation[]>([]);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [brandFilter, setBrandFilter] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<string>("ALL");
  const [discountFilter, setDiscountFilter] = useState<string>("ALL");
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<string>("position");
  const discountedCount = products.filter((product) => product.discount).length;
  const lowStockCount = products.filter((product) => product.quantity < 20).length;
  const homeCount = products.filter((product) => product.displaySection === "Home").length;
  const taggedCount = products.filter((product) => product.tags?.length).length;
  const sampleCount = products.filter((product) => product.isSample).length;
  const brandOptions = useMemo(() => {
    const unique = Array.from(
      new Set(products.map((p) => p.brand.trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    return [
      { value: "ALL", label: "All Brands" },
      ...unique.map((brand) => ({ value: brand, label: brand })),
    ];
  }, [products]);
  const orderedProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortProductsByPosition(products)
      .filter((product) => {
        if (categoryFilter !== "ALL" && product.category !== categoryFilter) {
          return false;
        }
        if (brandFilter !== "ALL" && product.brand.trim() !== brandFilter) {
          return false;
        }
        if (stockFilter === "IN_STOCK" && product.quantity <= 0) return false;
        if (stockFilter === "LOW_STOCK" && (product.quantity <= 0 || product.quantity >= 20)) return false;
        if (stockFilter === "OUT_OF_STOCK" && product.quantity > 0) return false;
        if (discountFilter === "DISCOUNTED" && !(product.discount && product.discount > 0)) return false;
        if (discountFilter === "REGULAR" && product.discount && product.discount > 0) return false;
        if (sectionFilter === "SAMPLE" && !product.isSample) return false;
        if (sectionFilter !== "ALL" && sectionFilter !== "SAMPLE" && product.displaySection !== sectionFilter) {
          return false;
        }
        if (!query) return true;
        const haystack = [
          product.name,
          product.brand,
          product.category,
          product.productType,
          product.lifeStage,
          product.weight,
          ...(product.tags ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((left, right) => {
        switch (sortBy) {
          case "price_asc":
            return left.price - right.price;
          case "price_desc":
            return right.price - left.price;
          case "stock_asc":
            return left.quantity - right.quantity;
          case "stock_desc":
            return right.quantity - left.quantity;
          case "name_asc":
            return left.name.localeCompare(right.name);
          case "discount_desc":
            return (right.discount ?? 0) - (left.discount ?? 0);
          default:
            if (left.displaySection !== right.displaySection) {
              return left.displaySection.localeCompare(right.displaySection);
            }
            return left.position - right.position;
        }
      });
  }, [brandFilter, categoryFilter, discountFilter, products, searchQuery, sectionFilter, sortBy, stockFilter]);
  const hasProductFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== "ALL" ||
    brandFilter !== "ALL" ||
    stockFilter !== "ALL" ||
    discountFilter !== "ALL" ||
    sectionFilter !== "ALL" ||
    sortBy !== "position";
  const existingBrandsByCategory = useMemo(() => {
    return products.reduce<Record<ProductCategory, string[]>>((accumulator, product) => {
      const current = accumulator[product.category] ?? [];
      if (product.brand.trim() && !current.includes(product.brand.trim())) {
        current.push(product.brand.trim());
      }
      accumulator[product.category] = current.sort((left, right) => left.localeCompare(right));
      return accumulator;
    }, {
      Dog: [],
      Cat: [],
      Fish: [],
      Hamster: [],
      Rabbit: [],
      Birds: [],
      Treats: [],
    });
  }, [products]);

  const pickerMatches = useMemo(() => {
    const q = editPickerQuery.trim().toLowerCase();
    return sortProductsByPosition(products).filter((product) => {
      if (!q) return true;
      return [
        product.name,
        product.brand,
        product.category,
        product.productType,
        product.weight,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [editPickerQuery, products]);

  const handleOpenEditToolbar = (): void => {
    if (searchQuery.trim() && orderedProducts.length === 1) {
      setEditingProduct(orderedProducts[0]);
      setOpen(true);
      return;
    }
    setEditPickerQuery(searchQuery);
    setEditPickerOpen(true);
  };

  useEffect(() => {
    if (!user?.approved) {
      return;
    }

    void fetchSelectableShopsFromSupabase()
      .then(setAvailableShops)
      .catch(() => setAvailableShops([]));
  }, [user?.approved]);

  if (loading) {
    return <Loader label="Loading product manager..." />;
  }

  return (
    <PageTransition className="min-h-screen bg-page">
      <main className="grid w-full gap-5 px-4 py-6 md:px-8 md:py-8 xl:grid-cols-[260px_1fr]">
        <Sidebar title="Product Management" subtitle="Admin" links={adminLinks} />

        <div className="space-y-5">
          {!user?.approved ? (
            <EmptyState
              icon="⏳"
              title="Pending Approval"
              description="Your account is pending approval, so product CRUD is locked."
            />
          ) : (
            <>
              <section className="card p-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Products</p>
                    <h1 className="mt-2 text-3xl font-extrabold text-ink">Manage Product Catalog 📦</h1>
                    <p className="mt-1 max-w-2xl text-sm text-muted">
                      Create, edit, and organise products with Supabase-ready image upload and tag-based highlighting.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleOpenEditToolbar}
                      disabled={!products.length}
                      className="btn-secondary disabled:opacity-50"
                    >
                      ✏️ Edit Product
                    </button>
                    <button
                      type="button"
                      onClick={() => setCsvOpen(true)}
                      className="btn-secondary"
                    >
                      📥 Bulk CSV Upload
                    </button>
                    <button
                      onClick={() => {
                        setEditingProduct(null);
                        setOpen(true);
                      }}
                      className="btn-primary"
                    >
                      + Add Product
                    </button>
                  </div>
                </div>

                <div className="mt-5">
                  <AdminFilterBar
                    searchValue={searchQuery}
                    searchPlaceholder="Search by name, brand, type, stage, weight…"
                    onSearchChange={setSearchQuery}
                    filters={[
                      {
                        id: "category",
                        label: "Category",
                        value: categoryFilter,
                        onChange: setCategoryFilter,
                        options: [
                          { value: "ALL", label: "All Categories" },
                          ...productCategories.map((cat) => ({ value: cat, label: getCategoryLabel(cat) })),
                        ],
                      },
                      {
                        id: "brand",
                        label: "Brand",
                        value: brandFilter,
                        onChange: setBrandFilter,
                        options: brandOptions,
                      },
                      {
                        id: "stock",
                        label: "Stock",
                        value: stockFilter,
                        onChange: setStockFilter,
                        options: [
                          { value: "ALL", label: "All Stock" },
                          { value: "IN_STOCK", label: "In Stock" },
                          { value: "LOW_STOCK", label: "Low Stock (< 20)" },
                          { value: "OUT_OF_STOCK", label: "Out of Stock" },
                        ],
                      },
                      {
                        id: "discount",
                        label: "Discount",
                        value: discountFilter,
                        onChange: setDiscountFilter,
                        options: [
                          { value: "ALL", label: "All Pricing" },
                          { value: "DISCOUNTED", label: "Discounted" },
                          { value: "REGULAR", label: "Regular Price" },
                        ],
                      },
                      {
                        id: "section",
                        label: "Placement",
                        value: sectionFilter,
                        onChange: setSectionFilter,
                        options: [
                          { value: "ALL", label: "All Sections" },
                          { value: "Home", label: "Home" },
                          { value: "Category", label: "Category Only" },
                          { value: "SAMPLE", label: "Samples" },
                        ],
                      },
                    ]}
                    sortValue={sortBy}
                    onSortChange={setSortBy}
                    sortOptions={[
                      { value: "position", label: "Display Position" },
                      { value: "price_asc", label: "Price: Low → High" },
                      { value: "price_desc", label: "Price: High → Low" },
                      { value: "stock_asc", label: "Stock: Low → High" },
                      { value: "stock_desc", label: "Stock: High → Low" },
                      { value: "name_asc", label: "Name: A → Z" },
                      { value: "discount_desc", label: "Discount: High → Low" },
                    ]}
                    shownCount={orderedProducts.length}
                    totalCount={products.length}
                    hasActiveFilters={hasProductFilters}
                    onClear={() => {
                      setSearchQuery("");
                      setCategoryFilter("ALL");
                      setBrandFilter("ALL");
                      setStockFilter("ALL");
                      setDiscountFilter("ALL");
                      setSectionFilter("ALL");
                      setSortBy("position");
                    }}
                  />
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    ["📦", "Products", `${products.length}`],
                    ["🏠", "Home Placements", `${homeCount}`],
                    ["🏷️", "Tagged", `${taggedCount}`],
                    ["💰", "Discounted", `${discountedCount}`],
                    ["⚠️", "Low Stock", `${lowStockCount}`],
                    ["🎁", "Samples", `${sampleCount}`],
                  ].map(([emoji, label, value]) => (
                    <div key={label} className="rounded-xl border border-brand-100 bg-brand-50/40 p-4">
                      <p className="text-xs font-bold uppercase tracking-widest text-muted">{emoji} {label}</p>
                      <p className="mt-2 text-2xl font-extrabold text-ink">{value}</p>
                    </div>
                  ))}
                </div>
              </section>

              {products.length ? (
                <DataTable
                  rows={orderedProducts}
                  columns={[
                    {
                      key: "name",
                      title: "Product",
                      render: (product) => (
                        <div className="flex min-w-[220px] items-center gap-3">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-lg">
                              🐾
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{product.name}</p>
                            <p className="text-xs text-slate-500">
                              {product.brand}
                              {product.weight ? ` · ${product.weight}` : ""}
                              {product.packetCount > 1 ? ` (${product.packetCount} pk)` : ""}
                            </p>
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "category",
                      title: "Category & Type",
                      render: (product) => (
                        <div className="space-y-1 whitespace-nowrap">
                          <span className="inline-block rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-800">
                            {getCategoryLabel(product.category)}
                          </span>
                          <p className="text-xs text-slate-500">
                            {product.productType}
                            {product.lifeStage ? ` · ${product.lifeStage}` : ""}
                          </p>
                        </div>
                      ),
                    },
                    {
                      key: "placement",
                      title: "Placement & Tags",
                      render: (product) => (
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-ink whitespace-nowrap">
                            {product.displaySection === "Home" ? "Home" : displaySectionLabels[product.displaySection]} · #{product.position}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {product.tags?.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                              >
                                {productTagLabels[tag]}
                              </span>
                            ))}
                            {product.isSample ? (
                              <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                                Sample
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "quantity",
                      title: "Stock",
                      render: (product) => (
                        <div className="space-y-1">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              product.quantity < 20
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {product.quantity} in stock
                          </span>
                          {product.shopInventories?.length ? (
                            <p className="text-[11px] text-slate-500">
                              {product.shopInventories.map((i) => `${i.shopName} (${i.stockQuantity})`).join(", ")}
                            </p>
                          ) : null}
                        </div>
                      ),
                    },
                    {
                      key: "price",
                      title: "Price",
                      render: (product) => (
                        <div className="whitespace-nowrap">
                          <p className="font-bold text-ink">{formatInr(product.price)}</p>
                          {product.discount ? (
                            <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              {product.discount}% OFF
                            </span>
                          ) : null}
                        </div>
                      ),
                    },
                  ]}
                />
              ) : (
                <EmptyState
                  title="No products yet"
                  description="Create your first product from the floating add button and it will appear in both the admin table and customer catalog."
                />
              )}
            </>
          )}
        </div>
      </main>

      {user?.approved ? (
        <FloatingActionButton
          label="Create product"
          onClick={() => {
            setEditingProduct(null);
            setOpen(true);
          }}
        />
      ) : null}

      {editPickerOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs">
          <div className="card flex max-h-[85vh] w-full max-w-2xl flex-col gap-4 p-6">
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-xl font-extrabold text-ink">Search &amp; Edit Product</h2>
                <p className="text-xs text-muted">
                  Search by name, brand, category, or weight, then click Edit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditPickerOpen(false)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Close
              </button>
            </div>

            <input
              type="search"
              autoFocus
              value={editPickerQuery}
              onChange={(e) => setEditPickerQuery(e.target.value)}
              placeholder="Search products to edit…"
              className="input bg-white"
            />

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {pickerMatches.length ? (
                pickerMatches.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 hover:border-brand-200 hover:bg-white"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-11 w-11 shrink-0 rounded-lg border border-gray-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-lg">
                          🐾
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">{product.name}</p>
                        <p className="truncate text-xs text-muted">
                          {product.brand} · {getCategoryLabel(product.category)} ·{" "}
                          {formatInr(product.price)} · {product.quantity} in stock
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditPickerOpen(false);
                        setEditingProduct(product);
                        setOpen(true);
                      }}
                      className="btn-primary shrink-0 px-4 py-1.5 text-xs"
                    >
                      Edit
                    </button>
                  </div>
                ))
              ) : (
                <p className="py-8 text-center text-sm text-muted">
                  No products match &ldquo;{editPickerQuery.trim()}&rdquo;.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ProductFormModal
        open={open}
        product={editingProduct}
        availableShops={availableShops}
        existingBrandsByCategory={existingBrandsByCategory}
        onClose={() => setOpen(false)}
        onSave={async (input) => {
          if (editingProduct) {
            await updateProduct(editingProduct.id, input);
            return;
          }

          await createProduct(input);
        }}
        onDelete={async (productId) => {
          await deleteProduct(productId);
        }}
      />

      <CsvBulkUploadModal
        open={csvOpen}
        availableShops={availableShops}
        onClose={() => setCsvOpen(false)}
        onCreateProduct={createProduct}
      />
    </PageTransition>
  );
}
