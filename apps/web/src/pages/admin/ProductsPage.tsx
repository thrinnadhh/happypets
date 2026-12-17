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
                          <div className="space-y-1.5 min-w-[180px]">
                            <input
                              value={quickDraft.name}
                              onChange={(e) => setQuickDraft({ ...quickDraft, name: e.target.value })}
                              className="input py-1 text-xs"
                              placeholder="Product name"
                            />
                            <input
                              value={quickDraft.brand}
                              onChange={(e) => setQuickDraft({ ...quickDraft, brand: e.target.value })}
                              className="input py-1 text-xs"
                              placeholder="Brand"
                            />
                          </div>
                        ) : (
                          <div>
                            <p className="font-semibold text-ink">{product.name}</p>
                            <p className="text-xs text-slate-500">{product.brand}</p>
                          </div>
                        ),
                    },
                    {
                      key: "category",
                      title: "Category",
                      render: (product) => getCategoryLabel(product.category),
                    },
                    {
                      key: "lifeStage",
                      title: "Stage",
                      render: (product) => product.lifeStage || "—",
                    },
                    {
                      key: "productType",
                      title: "Product Type",
                      render: (product) => product.productType,
                    },
                    {
                      key: "displaySection",
                      title: "Display Section",
                      render: (product) =>
                        product.displaySection === "Home" ? "Home" : displaySectionLabels[product.displaySection],
                    },
                    {
                      key: "position",
                      title: "Position",
                      render: (product) => product.position,
                    },
                    {
                      key: "tags",
                      title: "Tags",
                      render: (product) =>
                        product.tags?.length
                          ? product.tags.map((tag) => productTagLabels[tag]).join(", ")
                          : "None",
                    },
                    {
                      key: "shops",
                      title: "Fulfillment Shops",
                      render: (product) =>
                        product.shopInventories?.length
                          ? product.shopInventories.map((inventory) => `${inventory.shopName} (${inventory.stockQuantity})`).join(", ")
                          : "Primary shop only",
                    },
                    {
                      key: "quantity",
                      title: "Quantity",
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
                          product.quantity
                        ),
                    },
                    {
                      key: "price",
                      title: "Price / Discount",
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
                          `${formatInr(product.price)}${product.discount ? ` (-${product.discount}%)` : ""}`
                        ),
                    },
                    {
                      key: "weight",
                      title: "Pack",
                      render: (product) =>
                        quickEditId === product.id && quickDraft ? (
                          <input
                            value={quickDraft.weight}
                            onChange={(e) => setQuickDraft({ ...quickDraft, weight: e.target.value })}
                            className="input w-24 py-1 text-xs"
                          />
                        ) : (
                          `${product.weight} • ${product.packetCount}`
                        ),
                    },
                    {
                      key: "sample",
                      title: "Sample",
                      render: (product) => (product.isSample ? "Yes" : "No"),
                    },
                    {
                      key: "actions",
                      title: "Actions",
                      render: (product) =>
                        quickEditId === product.id ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={savingQuick}
                              onClick={() => void saveQuickEdit(product)}
                              className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              {savingQuick ? "Saving…" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickEditId(null);
                                setQuickDraft(null);
                              }}
                              className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => startQuickEdit(product)}
                              className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"
                            >
                              Quick Edit
                            </button>
                            <button
                              onClick={() => {
                                setEditingProduct(product);
                                setOpen(true);
                              }}
                              className="rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold text-brand-700"
                            >
                              Full Edit
                            </button>
                            <button
                              onClick={() => {
                                void deleteProduct(product.id);
                              }}
                              className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-600"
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
