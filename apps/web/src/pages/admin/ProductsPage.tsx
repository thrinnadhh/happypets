import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickDraft, setQuickDraft] = useState<{
    name: string;
    brand: string;
    price: number;
    discount: number;
    quantity: number;
    weight: string;
  } | null>(null);
  const [savingQuick, setSavingQuick] = useState(false);
  const [availableShops, setAvailableShops] = useState<ShopLocation[]>([]);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const discountedCount = products.filter((product) => product.discount).length;
  const lowStockCount = products.filter((product) => product.quantity < 20).length;
  const homeCount = products.filter((product) => product.displaySection === "Home").length;
  const taggedCount = products.filter((product) => product.tags?.length).length;
  const sampleCount = products.filter((product) => product.isSample).length;
  const orderedProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortProductsByPosition(products)
      .filter((product) => {
        if (categoryFilter !== "ALL" && product.category !== categoryFilter) {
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
        if (left.displaySection !== right.displaySection) {
          return left.displaySection.localeCompare(right.displaySection);
        }

        return left.position - right.position;
      });
  }, [categoryFilter, products, searchQuery]);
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

  const startQuickEdit = (product: Product): void => {
    setQuickEditId(product.id);
    setQuickDraft({
      name: product.name,
      brand: product.brand,
      price: product.price,
      discount: product.discount ?? 0,
      quantity: product.quantity,
      weight: product.weight,
    });
  };

  const saveQuickEdit = async (product: Product): Promise<void> => {
    if (!quickDraft) return;
    setSavingQuick(true);
    try {
      const nextInventories = product.shopInventories?.length
        ? product.shopInventories.map((inv, idx) =>
            idx === 0 ? { ...inv, stockQuantity: Math.max(0, quickDraft.quantity) } : inv,
          )
        : availableShops[0]
          ? [
              {
                shopId: availableShops[0].id,
                shopName: availableShops[0].name,
                stockQuantity: Math.max(0, quickDraft.quantity),
                isActive: true,
              },
            ]
          : [];

      await updateProduct(product.id, {
        name: quickDraft.name.trim() || product.name,
        brand: quickDraft.brand.trim() || product.brand,
        category: product.category,
        productType: product.productType,
        lifeStage: product.lifeStage,
        displaySection: product.displaySection,
        position: product.position,
        tags: product.tags,
        image: product.image,
        gallery: product.gallery,
        description: product.description,
        price: Math.max(1, quickDraft.price),
        discount: Math.min(90, Math.max(0, quickDraft.discount)),
        quantity: Math.max(0, quickDraft.quantity),
        weight: quickDraft.weight.trim() || product.weight,
        packetCount: product.packetCount,
        isSample: product.isSample,
        manufactureDate: product.manufactureDate,
        expiryDate: product.expiryDate,
        rating: product.rating,
        shopInventories: nextInventories,
      });
      setQuickEditId(null);
      setQuickDraft(null);
    } finally {
      setSavingQuick(false);
    }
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

                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products by name, brand, type, stage, weight…"
                    className="input flex-1 bg-white"
                  />
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="input sm:w-48 bg-white"
                  >
                    <option value="ALL">All Categories</option>
                    {productCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {getCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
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
                      render: (product) =>
                        quickEditId === product.id && quickDraft ? (
                          <div className="min-w-[210px] space-y-1.5">
                            <input
                              value={quickDraft.name}
                              onChange={(e) => setQuickDraft({ ...quickDraft, name: e.target.value })}
                              className="input py-1 text-xs"
                              placeholder="Product name"
                            />
                            <div className="flex gap-1.5">
                              <input
                                value={quickDraft.brand}
                                onChange={(e) => setQuickDraft({ ...quickDraft, brand: e.target.value })}
                                className="input py-1 text-xs"
                                placeholder="Brand"
                              />
                              <input
                                value={quickDraft.weight}
                                onChange={(e) => setQuickDraft({ ...quickDraft, weight: e.target.value })}
                                className="input w-24 py-1 text-xs"
                                placeholder="Pack"
                              />
                            </div>
                          </div>
                        ) : (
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
                      render: (product) =>
                        quickEditId === product.id && quickDraft ? (
                          <input
                            type="number"
                            min={0}
                            value={quickDraft.quantity}
                            onChange={(e) =>
                              setQuickDraft({ ...quickDraft, quantity: Math.max(0, Number(e.target.value)) })
                            }
                            className="input w-20 py-1 text-xs"
                          />
                        ) : (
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
                      render: (product) =>
                        quickEditId === product.id && quickDraft ? (
                          <div className="flex gap-1.5">
                            <input
                              type="number"
                              min={1}
                              value={quickDraft.price}
                              onChange={(e) =>
                                setQuickDraft({ ...quickDraft, price: Math.max(1, Number(e.target.value)) })
                              }
                              className="input w-20 py-1 text-xs"
                              title="Price (INR)"
                            />
                            <input
                              type="number"
                              min={0}
                              max={90}
                              value={quickDraft.discount}
                              onChange={(e) =>
                                setQuickDraft({ ...quickDraft, discount: Math.max(0, Number(e.target.value)) })
                              }
                              className="input w-16 py-1 text-xs"
                              title="Discount %"
                            />
                          </div>
                        ) : (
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
                    {
                      key: "actions",
                      title: "Actions",
                      render: (product) =>
                        quickEditId === product.id ? (
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={savingQuick}
                              onClick={() => void saveQuickEdit(product)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {savingQuick ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickEditId(null);
                                setQuickDraft(null);
                              }}
                              className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-muted hover:bg-gray-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => startQuickEdit(product)}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                            >
                              Quick Edit
                            </button>
                            <button
                              onClick={() => {
                                setEditingProduct(product);
                                setOpen(true);
                              }}
                              className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
                            >
                              Full Edit
                            </button>
                            <button
                              onClick={() => {
                                void deleteProduct(product.id);
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                            >
                              Delete
                            </button>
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
