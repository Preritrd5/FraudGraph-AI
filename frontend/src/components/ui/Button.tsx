import React from "react";
import { LoadingSpinner } from "@/components/shared/loading/LoadingSpinner";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-compact";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] active:bg-[var(--accent-primary-active)] border border-transparent font-medium",
  secondary:
    "bg-[var(--accent-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-selected)]/50 border border-[var(--border-primary)] font-medium",
  outline:
    "bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] border border-[var(--border-interactive)] font-medium",
  ghost:
    "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] border border-transparent",
  danger:
    "bg-[var(--status-danger-bg)] text-[var(--status-danger)] hover:opacity-90 border border-[var(--status-danger)]/45 font-medium",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 min-h-[36px] px-3.5 text-[13px] font-medium rounded-[8px] gap-1.5",
  md: "h-[42px] min-h-[42px] px-4 text-[14px] font-medium rounded-[8px] gap-2",
  lg: "h-11 min-h-[44px] px-6 text-[15px] font-medium rounded-[8px] gap-2",
  icon: "h-11 w-11 min-h-[44px] min-w-[44px] rounded-[8px] justify-center",
  "icon-compact": "h-10 w-10 min-h-[40px] min-w-[40px] rounded-[8px] justify-center",
};

export function buttonVariants({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center whitespace-nowrap transition-colors duration-[var(--motion-micro)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed max-md:min-h-[44px]",
    (size === "icon" || size === "icon-compact") && "max-md:min-w-[44px]",
    variantClasses[variant],
    sizeClasses[size],
    className
  );
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={buttonVariants({ variant, size, className })}
        {...props}
      >
        {loading && (
          <LoadingSpinner
            size="sm"
            tone={variant === "primary" ? "button-fg" : "accent"}
            label="Processing action..."
          />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
