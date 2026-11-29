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
          "bg-sage text-sage-foreground font-semibold border border-[#0f1e3c]/12 shadow-[0_1px_2px_rgba(15,30,60,0.08)] hover:bg-[#738d74] dark:hover:bg-[#91aa92]",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-[#0f1e3c]/18 bg-[#f2f8fc]/90 text-[#0f1e3c] hover:bg-[#e1eef6] dark:border-border dark:bg-surface dark:text-foreground dark:hover:bg-secondary/80",
        secondary:
          "bg-[#0f1e3c] text-[#eef6fa] shadow-xs hover:bg-[#172c54] dark:bg-[#b8d5e6] dark:text-[#0f1e3c] dark:hover:bg-[#a6cae0]",
        ghost: "text-foreground hover:bg-[#0f1e3c]/8 dark:hover:bg-white/10",
        link: "text-[#0f1e3c] dark:text-[#b8d5e6] underline-offset-4 hover:underline",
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
