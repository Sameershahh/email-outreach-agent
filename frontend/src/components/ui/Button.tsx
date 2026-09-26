"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/client/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98] whitespace-nowrap select-none",
  {
    variants: {
      variant: {
        primary:
          "text-white bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-600 shadow-lg shadow-blue-600/25 hover:shadow-blue-600/45 hover:brightness-110",
        secondary:
          "text-slate-200 glass hover:border-white/20 hover:text-white",
        ghost: "text-slate-300 hover:text-white hover:bg-white/5",
        danger:
          "text-white bg-gradient-to-r from-rose-600 to-red-500 shadow-lg shadow-rose-600/25 hover:shadow-rose-600/40 hover:brightness-110",
        outline:
          "text-slate-200 border border-white/10 hover:border-white/25 hover:bg-white/5",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  loading,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}