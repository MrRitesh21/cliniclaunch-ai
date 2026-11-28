import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[84px] w-full rounded-xl border border-input bg-surface px-3.5 py-2.5 text-base text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-all placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:border-foreground/45 focus-visible:ring-4 focus-visible:ring-foreground/[0.06] dark:focus-visible:border-white/40 dark:focus-visible:ring-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
