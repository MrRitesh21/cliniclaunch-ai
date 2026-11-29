import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#2F7F6F] text-white font-semibold",
        secondary:
          "border-[#B8D5E6]/70 bg-[#DCEBF4] text-[#0F1E3C] dark:bg-secondary dark:text-secondary-foreground",
        sage:
          "border-[#829B83]/45 bg-[#E3EBE3] text-[#2E7D5B] dark:bg-sage-tint dark:text-foreground",
        navy:
          "border-transparent bg-[#0F1E3C] text-white dark:bg-[#DCEBF4] dark:text-[#0F1E3C]",
        destructive:
          "border-transparent bg-[#D64545] text-white hover:bg-[#b83737]",
        outline: "border-[#B8D5E6] text-[#0F1E3C] bg-white dark:border-border dark:bg-card dark:text-foreground",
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
