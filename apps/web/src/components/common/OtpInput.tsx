import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  ariaLabel = "One-time password",
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  disabled?: boolean;
  ariaLabel?: string;
}): JSX.Element {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const updateAt = (index: number, char: string): void => {
    const cleaned = char.replace(/\D/g, "");
    if (!cleaned) {
      const nextArr = [...digits];
      nextArr[index] = "";
      onChange(nextArr.join(""));
      return;
    }

    if (cleaned.length > 1) {
      const merged = (value.slice(0, index) + cleaned).slice(0, length);
      onChange(merged);
      const focusIdx = Math.min(length - 1, merged.length);
      refs.current[focusIdx]?.focus();
      return;
    }

    const nextArr = [...digits];
    nextArr[index] = cleaned;
    onChange(nextArr.join(""));
    if (index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
      const nextArr = [...digits];
      nextArr[index - 1] = "";
      onChange(nextArr.join(""));
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    refs.current[Math.min(length - 1, pasted.length - 1)]?.focus();
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2" role="group" aria-label={ariaLabel}>
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          maxLength={idx === 0 ? length : 1}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${idx + 1} of ${length}`}
          onChange={(e) => updateAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 w-10 rounded-xl border border-gray-200 bg-white text-center text-base font-extrabold text-ink outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-200/60 disabled:opacity-50 sm:h-12 sm:w-11 sm:text-lg"
        />
      ))}
    </div>
  );
}
