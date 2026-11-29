import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-[84px] w-full rounded-xl border border-input bg-[#f2f8fc] dark:bg-[#10203e] px-3.5 py-2.5 text-base text-foreground shadow-[0_1px_2px_rgba(15,30,60,0.03)] transition-all placeholder:text-muted-foreground/65 focus-visible:outline-none focus-visible:border-[#0f1e3c]/50 focus-visible:ring-4 focus-visible:ring-sage/25 dark:focus-visible:border-[#b8d5e6]/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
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
