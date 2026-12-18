import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "flex min-h-11 w-full rounded-[10px] border border-border bg-card px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors",
          "hover:border-muted-foreground/50 focus-visible:border-primary",
          "disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60",
          "aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:outline-destructive",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
