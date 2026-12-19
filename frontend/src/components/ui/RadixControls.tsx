"use client";

import React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/* --- Switch --- */
export function SwitchField({
  checked,
  onCheckedChange,
  label,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const id = React.useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <label
        htmlFor={id}
        className="text-sm text-[var(--text-primary)] cursor-pointer select-none"
      >
        {label}
      </label>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[var(--border-interactive)] transition-colors duration-[var(--motion-micro)] disabled:opacity-50",
          checked ? "bg-[var(--accent-primary)]" : "bg-[var(--bg-secondary)]"
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            "block h-5 w-5 rounded-full transition-transform duration-[var(--motion-micro)]",
            checked
              ? "translate-x-5 bg-[var(--accent-primary-fg)]"
              : "translate-x-0.5 bg-[var(--text-secondary)]"
          )}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}

/* --- Checkbox --- */
export function CheckboxField({
  checked,
  onCheckedChange,
  label,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const id = React.useId();
  return (
    <div className="flex items-center gap-2.5 min-h-[32px]">
      <CheckboxPrimitive.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(Boolean(v))}
        disabled={disabled}
        className="flex h-4 w-4 items-center justify-center rounded-[4px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] data-[state=checked]:bg-[var(--accent-primary)] data-[state=checked]:border-[var(--accent-primary)] cursor-pointer disabled:opacity-50"
      >
        <CheckboxPrimitive.Indicator>
          <Check className="h-3 w-3 text-[var(--accent-primary-fg)] stroke-[2.5]" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <label
        htmlFor={id}
        className="text-sm text-[var(--text-primary)] cursor-pointer select-none"
      >
        {label}
      </label>
    </div>
  );
}

/* --- Radio Group --- */
export function RadioGroupField({
  value,
  onValueChange,
  options,
  ariaLabel,
}: {
  value: string;
  onValueChange: (val: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
}) {
  const groupId = React.useId();
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={onValueChange}
      aria-label={ariaLabel}
      className="flex flex-wrap gap-3"
    >
      {options.map((opt) => {
        const id = `${groupId}-${opt.value}`;
        return (
          <div key={opt.value} className="flex items-center gap-2">
            <RadioGroupPrimitive.Item
              id={id}
              value={opt.value}
              className="flex h-4 w-4 items-center justify-center rounded-full border border-[var(--border-interactive)] bg-[var(--bg-secondary)] data-[state=checked]:border-[var(--accent-primary)] cursor-pointer"
            >
              <RadioGroupPrimitive.Indicator className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            </RadioGroupPrimitive.Item>
            <label
              htmlFor={id}
              className="text-sm text-[var(--text-primary)] cursor-pointer"
            >
              {opt.label}
            </label>
          </div>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}

/* --- Select --- */
export function SelectField({
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  ariaLabel,
}: {
  value: string;
  onValueChange: (val: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  ariaLabel: string;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className="inline-flex h-11 min-h-[44px] w-full items-center justify-between gap-2 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)] hover:border-[var(--text-muted)] cursor-pointer overflow-hidden"
      >
        <span className="truncate">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon className="shrink-0">
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-elevated)]"
        >
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-center rounded-[6px] py-2 pl-8 pr-3 text-[14px] text-[var(--text-primary)] outline-none data-[highlighted]:bg-[var(--bg-elevated)]"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2">
                  <Check className="h-3.5 w-3.5 text-[var(--accent-primary-text)]" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/* --- Tabs --- */
export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-1",
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "rounded-[6px] px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors duration-[var(--motion-micro)] hover:text-[var(--text-primary)] data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:shadow-xs cursor-pointer min-h-[38px]",
        className
      )}
      {...props}
    />
  );
}

export const TabsContent = TabsPrimitive.Content;

/* --- Tooltip --- */
export function TooltipHint({
  content,
  children,
}: {
  content: string;
  children: React.ReactNode;
}) {
  return (
    <TooltipPrimitive.Provider delayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            sideOffset={6}
            className="z-50 max-w-xs rounded-[8px] bg-[var(--tooltip-bg)] px-3 py-2 text-[13px] text-[var(--tooltip-fg)] shadow-[var(--shadow-elevated)]"
          >
            {content}
            <TooltipPrimitive.Arrow className="fill-[var(--tooltip-bg)]" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

/* --- Dropdown Menu --- */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={8}
        className={cn(
          "z-[var(--z-modal)] min-w-[220px] rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)]",
          className
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>) {
  return (
    <DropdownMenuPrimitive.Label
      className={cn("px-2.5 py-1.5 text-[13px] font-medium text-[var(--text-muted)]", className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn("my-1 h-px bg-[var(--border-subtle)]", className)}
      {...props}
    />
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        "flex cursor-pointer select-none items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[14px] font-medium text-[var(--text-primary)] outline-none data-[highlighted]:bg-[var(--nav-hover-bg)]",
        className
      )}
      {...props}
    />
  );
}
