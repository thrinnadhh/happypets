import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { usePetProfile } from "@/contexts/PetProfileContext";
import {
  fetchCareHub,
  sendCareDocWhatsAppOtp,
  submitCareDocument,
  verifyCareDocWhatsAppOtp,
} from "@/lib/careHub";
import { PET_SPECIES_OPTIONS, type CareDocument, type PetSpecies } from "@/types";

const DOC_CATEGORIES: Array<{ value: CareDocument["category"]; label: string }> = [
  { value: "feeding", label: "Feeding & Nutrition" },
  { value: "fever", label: "Fever & Temperature" },
  { value: "ticks_fleas", label: "Ticks & Fleas" },
  { value: "digestive", label: "Digestive Upset" },
  { value: "skin_coat", label: "Skin & Coat" },
  { value: "ears_eyes", label: "Ears & Eyes" },
  { value: "dehydration", label: "Hydration & Heat" },
  { value: "general", label: "General Care" },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintablePdf(title: string, author: string, category: string, body: string): void {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>${escapeHtml(title)} - HappyPets</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:40px auto;padding:0 24px;color:#0f172a;line-height:1.65;}
      h1{font-size:26px;margin-bottom:6px;}
      .meta{font-size:12px;color:#475569;margin-bottom:24px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;}
      .content{white-space:pre-wrap;font-size:14px;}
      .disclaimer{margin-top:32px;padding:12px;background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;font-size:11px;color:#78350f;}
      @media print{ .no-print{display:none;} }
    </style></head><body>
    <div class="no-print" style="margin-bottom:20px;text-align:right;">
      <button onclick="window.print()" style="padding:8px 16px;font-weight:700;cursor:pointer;">Save / Print as PDF</button>
    </div>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">Author: ${escapeHtml(author)} · Category: ${escapeHtml(category)} · Published on thehappypets.in</div>
    <div class="content">${escapeHtml(body)}</div>
    <div class="disclaimer">Disclaimer: Educational pet care guidance submitted by a WhatsApp-verified contributor. Not a substitute for licensed veterinary diagnosis or emergency care.</div>
  </body></html>`);
  win.document.close();
}

export function CareDocumentsPanel(): JSX.Element {
  const { user, token } = useAuth();
  const { activePet } = usePetProfile();
  const [docs, setDocs] = useState<CareDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Form state
  const [docType, setDocType] = useState<"pdf" | "written">("pdf");
  const [title, setTitle] = useState("");
  const [authorName, setAuthorName] = useState(user?.name ?? "");
  const [category, setCategory] = useState<CareDocument["category"]>("general");
  const [petTypes, setPetTypes] = useState<PetSpecies[]>([activePet?.pet_type ?? "dog"]);
  const [summary, setSummary] = useState("");
  const [bodyContent, setBodyContent] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  // Mandatory WhatsApp OTP verification state
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [uploadProofToken, setUploadProofToken] = useState<string | null>(null);

  // Mandatory Privacy Policy & Responsibility acceptance
  const [acceptedResponsibility, setAcceptedResponsibility] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDocs = async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await fetchCareHub(activePet?.pet_type ?? null);
      setDocs(res.careDocuments ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocs();
  }, [activePet?.pet_type]);

  const handleSendOtp = async (): Promise<void> => {
    setError("");
    setNotice("");
    if (!whatsappPhone.trim()) {
      setError("Enter your WhatsApp phone number first.");
      return;
    }
    setSendingOtp(true);
    try {
      await sendCareDocWhatsAppOtp(whatsappPhone.trim());
      setOtpSent(true);
      setVerifiedPhone(null);
      setUploadProofToken(null);
      setNotice("OTP sent to your WhatsApp number. Enter the code below to verify.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send WhatsApp OTP.");
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (): Promise<void> => {
    setError("");
    setNotice("");
    if (!otpCode.trim()) {
      setError("Enter the OTP code you received on WhatsApp.");
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await verifyCareDocWhatsAppOtp(whatsappPhone.trim(), otpCode.trim());
      setVerifiedPhone(res.phone);
      setUploadProofToken(res.uploadProofToken);
      setNotice(`WhatsApp number verified (${res.phone}). You can now upload or publish your guide.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!uploadProofToken || !verifiedPhone) {
      setError("Please verify your WhatsApp number via OTP before submitting.");
      return;
    }
    if (!acceptedResponsibility) {
      setError(
        "Please tick the checkbox accepting the Privacy Policy and confirming responsibility for your upload.",
      );
      return;
    }
    if (docType === "pdf" && !pdfFile) {
      setError("Please choose a PDF file to upload.");
      return;
    }
    if (docType === "written" && bodyContent.trim().length < 20) {
      setError("Please write at least 20 characters for your guide.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitCareDocument(
        {
          title: title.trim(),
          doc_type: docType,
          category,
          pet_types: petTypes,
          summary: summary.trim(),
          body_content: bodyContent.trim(),
          author_name: authorName.trim(),
          whatsapp_phone: verifiedPhone,
          upload_proof_token: uploadProofToken,
          accepted_privacy_policy: true,
          accepted_responsibility: true,
          file: docType === "pdf" ? pdfFile : null,
        },
        token,
      );
      setNotice(
        result.status === "published"
          ? "Care guide published successfully!"
          : "Submitted! Your guide was verified via WhatsApp OTP and sent for admin review before going live.",
      );
      setTitle("");
      setSummary("");
      setBodyContent("");
      setPdfFile(null);
      setAcceptedResponsibility(false);
      setUploadProofToken(null);
      setVerifiedPhone(null);
      setOtpSent(false);
      setOtpCode("");
      setShowCreate(false);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit care guide.");
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = Boolean(uploadProofToken && acceptedResponsibility && !submitting);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="text-base font-extrabold text-ink">📄 Care Guide PDFs &amp; Written Guides</h3>
          <p className="text-xs text-muted">
            Upload a PDF guide or write your own care document (verified via WhatsApp OTP + responsibility policy).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="btn-primary px-4 py-2 text-xs font-extrabold"
        >
          {showCreate ? "Close Form" : "+ Upload PDF / Write Guide"}
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {/* Upload PDF or Write Guide Form */}
      {showCreate && (
        <form onSubmit={(e) => void handleSubmit(e)} className="card space-y-4 border-brand-200 p-4 sm:p-5">
          <div className="inline-flex w-fit rounded-xl border border-gray-200 bg-gray-50 p-1">
            <button
              type="button"
              onClick={() => setDocType("pdf")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                docType === "pdf" ? "bg-brand-gradient text-ink shadow-glow-sm" : "text-muted"
              }`}
            >
              📎 Upload PDF File
            </button>
            <button
              type="button"
              onClick={() => setDocType("written")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                docType === "written" ? "bg-brand-gradient text-ink shadow-glow-sm" : "text-muted"
              }`}
            >
              ✍️ Write Guide (Save as PDF)
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink">Guide Title *</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Summer Tick Prevention Checklist"
                className="input w-full bg-white text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink">Your Name / Clinic Name *</span>
              <input
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                required
                placeholder="e.g. Dr. Rao / Happy Paws Care"
                className="input w-full bg-white text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-ink">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CareDocument["category"])}
                className="input w-full bg-white text-sm"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-xs font-bold text-ink">Applies to Pets</span>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {PET_SPECIES_OPTIONS.map((sp) => {
                  const active = petTypes.includes(sp.value);
                  return (
                    <button
                      key={sp.value}
                      type="button"
                      onClick={() =>
                        setPetTypes((prev) =>
                          active && prev.length > 1
                            ? prev.filter((x) => x !== sp.value)
                            : active
                              ? prev
                              : [...prev, sp.value],
                        )
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        active ? "border-brand-400 bg-brand-100 text-brand-900" : "border-gray-200 text-muted"
                      }`}
                    >
                      {sp.emoji} {sp.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-ink">Short Summary (optional)</span>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="1-line summary of what this PDF/guide helps with"
              className="input w-full bg-white text-sm"
            />
          </label>

          {docType === "pdf" ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-ink">Select PDF File * (max 10 MB, stored on R2)</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-3 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
              />
              {pdfFile && (
                <p className="text-[11px] font-semibold text-brand-700">
                  Selected: {pdfFile.name} ({(pdfFile.size / 1024 / 1024).toFixed(2)} MB)
                </p>
              )}
            </label>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">Write Your Guide *</span>
                {bodyContent.trim().length >= 20 && (
                  <button
                    type="button"
                    onClick={() => openPrintablePdf(title || "Care Guide", authorName || "Author", category, bodyContent)}
                    className="text-[11px] font-bold text-brand-700 hover:underline"
                  >
                    Preview / Save as PDF ↗
                  </button>
                )}
              </div>
              <textarea
                value={bodyContent}
                onChange={(e) => setBodyContent(e.target.value)}
                rows={7}
                placeholder="Write step-by-step feeding advice, fever checks, tick removal tips, or care notes..."
                className="input w-full bg-white text-sm leading-relaxed"
              />
            </div>
          )}

          {/* Mandatory WhatsApp OTP Verification Step */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-emerald-950">
                  1. Verify Your WhatsApp Number (Required)
                </p>
                <p className="text-[11px] text-emerald-800">
                  Your number is kept private for accountability &amp; never shown publicly.
                </p>
              </div>
              {verifiedPhone && (
                <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white">
                  ✓ Verified ({verifiedPhone})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="tel"
                value={whatsappPhone}
                onChange={(e) => {
                  setWhatsappPhone(e.target.value);
                  if (verifiedPhone) {
                    setVerifiedPhone(null);
                    setUploadProofToken(null);
                  }
                }}
                placeholder="WhatsApp number (e.g. 9876543210)"
                className="input flex-1 min-w-[200px] bg-white text-base sm:text-sm"
              />
              <button
                type="button"
                disabled={sendingOtp}
                onClick={() => void handleSendOtp()}
                className="btn-secondary shrink-0 px-3.5 py-2 text-xs font-bold"
              >
                {sendingOtp ? "Sending…" : otpSent ? "Resend OTP" : "Send WhatsApp OTP"}
              </button>
            </div>

            {otpSent && !verifiedPhone && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 6-digit OTP"
                  className="input w-44 bg-white text-base font-bold tracking-widest sm:text-sm"
                />
                <button
                  type="button"
                  disabled={verifyingOtp}
                  onClick={() => void handleVerifyOtp()}
                  className="btn-primary px-4 py-2 text-xs font-extrabold"
                >
                  {verifyingOtp ? "Verifying…" : "Verify OTP"}
                </button>
              </div>
            )}
          </div>

          {/* Mandatory Privacy Policy & Ownership / Responsibility Checkbox */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            <input
              type="checkbox"
              checked={acceptedResponsibility}
              onChange={(e) => setAcceptedResponsibility(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand-600"
            />
            <span className="leading-relaxed">
              <span className="font-extrabold">2. Privacy Policy &amp; Responsibility Declaration: </span>
              I accept the Privacy Policy and confirm that this PDF/guide is my own original content (or I have full
              permission to share it). I take full responsibility for everything I upload and understand my verified
              WhatsApp number is recorded for accountability.
            </span>
          </label>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="btn-primary w-full py-2.5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? "Submitting…"
              : docType === "pdf"
                ? "Upload Verified PDF Guide"
                : "Submit Verified Written Guide"}
          </button>
        </form>
      )}

      {/* Published Documents List */}
      {loading ? (
        <div className="py-6 text-center text-xs text-muted">Loading care PDFs &amp; guides…</div>
      ) : docs.length === 0 ? (
        <div className="card p-6 text-center text-xs text-muted">
          No published care PDFs yet. Be the first to upload a PDF or write a verified pet care guide!
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {docs.map((doc) => (
            <div key={doc.id} className="card flex flex-col justify-between gap-3 p-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-800">
                    {doc.doc_type === "pdf" ? "PDF Guide" : "Written Guide"}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    ✓ WhatsApp Verified
                  </span>
                </div>
                <p className="text-sm font-extrabold text-ink">{doc.title}</p>
                {doc.summary && <p className="text-xs text-muted">{doc.summary}</p>}
                {doc.doc_type === "written" && doc.body_content && (
                  <p className="line-clamp-3 whitespace-pre-wrap text-xs text-ink/80">{doc.body_content}</p>
                )}
                <p className="text-[11px] text-muted">
                  By <span className="font-semibold text-ink">{doc.author_name}</span> · {doc.category.replace("_", " ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {doc.doc_type === "pdf" && doc.pdf_url ? (
                  <a
                    href={doc.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary px-3.5 py-1.5 text-xs font-bold"
                  >
                    Open / Download PDF ↗
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      openPrintablePdf(doc.title, doc.author_name, doc.category, doc.body_content ?? "")
                    }
                    className="btn-secondary px-3.5 py-1.5 text-xs font-bold"
                  >
                    Read / Save as PDF ↗
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
