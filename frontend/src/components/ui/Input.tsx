"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Search, X } from "lucide-react";
import { LoadingSpinner } from "@/components/shared/loading/LoadingSpinner";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  success?: string;
  enablePasswordToggle?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, success, enablePasswordToggle, type, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-msg`;
    const hasMessage = Boolean(error || success || helperText);
    const [showPassword, setShowPassword] = useState(false);
    const isPasswordToggle = type === "password" && Boolean(enablePasswordToggle);
    const effectiveType = isPasswordToggle && showPassword ? "text" : type;

    const inputElement = (
      <input
        ref={ref}
        id={inputId}
        type={effectiveType}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={hasMessage ? messageId : undefined}
        className={cn(
          "h-11 min-h-[44px] w-full rounded-[8px] border bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[15px] leading-[1.45] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-[var(--motion-micro)] disabled:opacity-50 disabled:cursor-not-allowed",
          isPasswordToggle && "pr-11",
          error
            ? "border-[var(--status-danger)]"
            : success
            ? "border-[var(--status-positive)]"
            : "border-[var(--border-interactive)] hover:border-[var(--text-muted)]",
          className
        )}
        {...props}
      />
    );

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-[14px] font-medium text-[var(--text-secondary)]"
          >
            {label}
          </label>
        )}
        {isPasswordToggle ? (
          <div className="relative flex items-center w-full">
            {inputElement}
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        ) : (
          inputElement
        )}
        {hasMessage && (
          <p
            id={messageId}
            className={cn(
              "text-[13px]",
              error
                ? "text-[var(--status-danger)]"
                : success
                ? "text-[var(--status-positive)]"
                : "text-[var(--text-muted)]"
            )}
          >
            {error || success || helperText}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  onClear?: () => void;
  loading?: boolean;
}

export function SearchInput({
  className,
  value,
  onClear,
  loading = false,
  placeholder = "Search...",
  ...props
}: SearchInputProps) {
  const hasValue = typeof value === "string" && value.length > 0;
  return (
    <div className="relative flex items-center w-full">
      <Search
        className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-muted)]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        className={cn(
          "h-11 min-h-[44px] w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] pl-10 pr-10 py-2 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] hover:border-[var(--text-muted)]",
          className
        )}
        {...props}
      />
      {loading ? (
        <span className="pointer-events-none absolute right-2.5 flex items-center">
          <LoadingSpinner size="sm" tone="accent" label="Searching..." />
        </span>
      ) : (
        hasValue &&
        onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="absolute right-2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )
      )}
    </div>
  );
}
