import { ChangeEvent, FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageTransition } from "@/components/common/PageTransition";
import { Navbar } from "@/components/layout/Navbar";
import { productCategories } from "@/data/catalog";
import { ProductRequestFrequency, submitProductRequestInSupabase } from "@/lib/supabase";

const frequencyOptions: Array<{ value: ProductRequestFrequency; label: string }> = [
  { value: "weekly", label: "Weekly needed" },
  { value: "monthly", label: "Monthly needed" },
  { value: "occasionally", label: "Occasionally needed" },
  { value: "one_time", label: "One-time needed" },
];

export function ProductRequestPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [productName, setProductName] = useState(initialQuery);
  const [petCategory, setPetCategory] = useState<string>(productCategories[0] ?? "Dog");
  const [brand, setBrand] = useState("");
  const [weightOrSize, setWeightOrSize] = useState("");
  const [neededFrequency, setNeededFrequency] = useState<ProductRequestFrequency>("monthly");
  const [details, setDetails] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setImageFile(null);
      setImagePreview("");
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleClearImage = (): void => {
    setImageFile(null);
    setImagePreview("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError("");

    if (productName.trim().length < 2) {
      setError("Please enter the product name.");
      return;
    }

    if (details.trim().length < 5) {
      setError("Please describe the product details (flavor, pack size, or requirements).");
      return;
    }

    setSubmitting(true);
    try {
      await submitProductRequestInSupabase({
        productName,
        petCategory,
        brand,
        weightOrSize,
        neededFrequency,
        details,
        whatsappNumber,
        imageFile,
      });
      setSubmitted(true);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Unable to submit your product request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition className="min-h-screen bg-page">
      <Navbar />
      <main className="mx-auto max-w-2xl px-3 pt-4 pb-24 md:px-6 md:py-8">
        <div className="mb-4">
          <Link to="/customer/home" className="text-sm font-semibold text-brand-700 hover:underline">
            ← Back to Shop
          </Link>
        </div>

        <section className="card p-6 md:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
            Product Request
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-ink md:text-3xl">
            Couldn&apos;t find what you need? 🐾
          </h1>
          <p className="mt-2 text-sm text-muted">
            Tell us the product details (and optionally attach a photo) — we&apos;ll source it for you and notify you on WhatsApp.
          </p>

          {submitted ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <p className="text-3xl">✅</p>
              <h2 className="mt-2 text-lg font-extrabold text-emerald-900">
                Request Submitted!
              </h2>
              <p className="mt-1 text-sm text-emerald-800">
                We&apos;ve received your request for <span className="font-bold">{productName}</span>.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link to="/requested-products" className="btn-primary px-5 py-2.5 text-sm">
                  View Requested Products
                </Link>
                <Link to="/customer/home" className="btn-secondary px-5 py-2.5 text-sm">
                  Back to Shop
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setProductName("");
                    setBrand("");
                    setWeightOrSize("");
                    setDetails("");
                    handleClearImage();
                  }}
                  className="btn-secondary px-5 py-2.5 text-sm"
                >
                  Request Another Product
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="field">
                <span>Product Name *</span>
                <input
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="input"
                  placeholder="e.g., Royal Canin Maxi Puppy 4kg"
                  required
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field">
                  <span>Pet Category</span>
                  <select
                    value={petCategory}
                    onChange={(e) => setPetCategory(e.target.value)}
                    className="input"
                  >
                    {productCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label className="field">
                  <span>Brand (optional)</span>
                  <input
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="input"
                    placeholder="e.g., Royal Canin, Pedigree, Whiskas"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field">
                  <span>Weight / Pack Size (optional)</span>
                  <input
                    value={weightOrSize}
                    onChange={(e) => setWeightOrSize(e.target.value)}
                    className="input"
                    placeholder="e.g., 1.5 kg, 12 pouches"
                  />
                </label>

                <label className="field">
                  <span>WhatsApp Number (optional)</span>
                  <input
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="input"
                    type="tel"
                    inputMode="numeric"
                    placeholder="10-digit WhatsApp number"
                  />
                </label>
              </div>

              <div className="field">
                <span>How often do you need this product?</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {frequencyOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setNeededFrequency(option.value)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        neededFrequency === option.value
                          ? "border-brand-400 bg-brand-50 text-brand-800 shadow-glow-sm"
                          : "border-gray-200 bg-white text-muted hover:border-brand-200 hover:text-ink"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span>Product Details *</span>
                <textarea
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  className="input min-h-[110px] py-2.5"
                  placeholder="Describe flavor, age/life stage, quantity, or any specific requirement..."
                  required
                />
              </label>

              <div className="field">
                <span>Product Image (optional)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="block w-full text-sm text-muted file:mr-4 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
                />
                {imagePreview ? (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={imagePreview}
                      alt="Product preview"
                      className="h-20 w-20 rounded-xl border border-gray-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove image
                    </button>
                  </div>
                ) : null}
              </div>

              {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full justify-center py-3 text-base disabled:opacity-60"
              >
                {submitting ? "Submitting Request…" : "Submit Product Request"}
              </button>
            </form>
          )}
        </section>
      </main>
    </PageTransition>
  );
}
