import { useId, type InputHTMLAttributes } from "react";

interface FloatingInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "placeholder"> {
  label: string;
  error?: string;
}

export function FloatingInput({
  label,
  error,
  className = "",
  id,
  ...rest
}: FloatingInputProps): JSX.Element {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className="w-full space-y-1">
      <div className="relative">
        <input
          id={inputId}
          placeholder=" "
          className={`peer w-full rounded-xl border bg-white px-3.5 pb-2 pt-5 text-base text-ink outline-none transition-all duration-150 sm:text-sm ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
              : "border-gray-200 hover:border-brand-300 focus:border-brand-400 focus:ring-2 focus:ring-brand-200/50"
          } ${className}`}
          {...rest}
        />
        <label
          htmlFor={inputId}
          className={`pointer-events-none absolute left-3.5 top-3.5 origin-left text-sm transition-all duration-150 ease-out peer-placeholder-shown:translate-y-0 peer-placeholder-shown:scale-100 peer-focus:-translate-y-2.5 peer-focus:scale-75 peer-[:not(:placeholder-shown)]:-translate-y-2.5 peer-[:not(:placeholder-shown)]:scale-75 ${
            error ? "text-rose-600" : "text-muted peer-focus:text-brand-700"
          }`}
        >
          {label}
        </label>
      </div>
      {error && <p className="px-1 text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
