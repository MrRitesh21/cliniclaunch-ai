import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium cursor-pointer transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#2F7F6F] text-white font-semibold shadow-xs hover:bg-[#256659] dark:bg-[#379280] dark:hover:bg-[#2F7F6F]",
        destructive: "bg-[#D64545] text-white shadow-xs hover:bg-[#b83737]",
        outline:
          "border border-[#B8D5E6] bg-white text-[#0F1E3C] hover:bg-[#DCEBF4]/60 dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-secondary/80",
        secondary:
          "bg-[#0F1E3C] text-white font-medium shadow-xs hover:bg-[#172B52] dark:bg-[#DCEBF4] dark:text-[#0F1E3C] dark:hover:bg-[#B8D5E6]",
        ghost: "text-[#0F1E3C] hover:bg-[#DCEBF4]/70 dark:text-foreground dark:hover:bg-white/10",
        link: "text-[#2F7F6F] hover:text-[#256659] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2",
        xs: "h-7 rounded-full px-2.5 text-xs",
        sm: "h-8 rounded-full px-3.5 text-xs",
        lg: "h-11 rounded-full px-7",
        icon: "h-9 w-9 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
