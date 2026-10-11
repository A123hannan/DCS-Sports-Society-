import React from "react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  children,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center font-sans font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]";

  const sizeStyles = {
    sm: "min-h-[38px] px-3.5 py-1.5 text-xs rounded-lg gap-1.5",
    md: "min-h-[44px] px-5 py-2.5 text-sm rounded-xl gap-2",
    lg: "min-h-[48px] px-6 py-3 text-base rounded-xl gap-2.5",
  }[size];

  const variants = {
    primary:
      "bg-primary text-white hover:bg-[#09664E] shadow-sm hover:shadow",
    secondary:
      "bg-primary-soft text-primary hover:bg-[#D4ECE1] border border-primary/20",
    outline:
      "border border-line bg-surface text-ink hover:bg-surface-alt hover:border-muted/40",
    danger:
      "bg-red-600 text-white hover:bg-red-700 shadow-sm",
    ghost:
      "text-ink hover:bg-surface-alt",
  }[variant];

  return (
    <button
      className={`${base} ${sizeStyles} ${variants} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
