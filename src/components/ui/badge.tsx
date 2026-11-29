import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-sage text-sage-foreground font-semibold",
        secondary:
          "border-[#0f1e3c]/12 bg-[#b8d5e6]/80 text-[#0f1e3c] dark:bg-secondary dark:text-secondary-foreground",
        navy:
          "border-transparent bg-[#0f1e3c] text-[#eef6fa] dark:bg-[#b8d5e6] dark:text-[#0f1e3c]",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border-[#0f1e3c]/18 text-foreground bg-[#eef6fa]/85 dark:bg-surface",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
