import { useState } from "react";

export function Accordion({
  title,
  defaultOpen = false,
  className = "",
  children,
}: {
  title: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`card overflow-hidden ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="pressable flex w-full items-center justify-between gap-3 p-4 text-left text-sm font-extrabold text-ink sm:p-5 sm:text-base"
      >
        <span className="min-w-0">{title}</span>
        <span
          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 transition-transform duration-200 ${
            open ? "rotate-180" : "rotate-0"
          }`}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
      <div className="accordion-content" data-open={open ? "true" : "false"}>
        <div className="accordion-inner">
          <div className="border-t border-gray-100 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
