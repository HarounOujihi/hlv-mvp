"use client";

import { ChevronDown } from "lucide-react";
import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Id of the control a `<Field>` labels, so `<Input>`/`<Select>`/`<Textarea>` inside it get an associated `<label>`. */
const FieldIdContext = createContext<string | undefined>(undefined);

const field =
  "w-full rounded-xl border-0 bg-white px-3.5 text-base text-ink-900 ring-1 ring-inset ring-ink-200 placeholder:text-ink-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-ink-50 disabled:text-ink-500 aria-invalid:ring-rose-400 sm:text-sm";

export function Input({ className, ...props }: ComponentProps<"input">) {
  const id = useContext(FieldIdContext);
  return <input id={id} className={cn(field, "h-11 sm:h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  const id = useContext(FieldIdContext);
  return <textarea id={id} dir="auto" className={cn(field, "min-h-24 py-2.5", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  const id = useContext(FieldIdContext);
  return (
    <div className="relative">
      <select id={id} className={cn(field, "h-11 appearance-none pe-9 sm:h-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
    </div>
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium text-ink-700", className)} {...props} />;
}

export interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, hint, error, required, children, className }: FieldProps) {
  const auto = useId();
  const id = htmlFor ?? auto;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="ms-0.5 text-accent-600">*</span>}
      </Label>
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : hint ? <p className="text-xs text-ink-500">{hint}</p> : null}
    </div>
  );
}
