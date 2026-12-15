import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-semibold ring-offset-background transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none disabled:translate-y-0 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "text-primary-foreground bg-gradient-to-b from-primary via-primary to-primary/[0.92] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_4px_0_0_hsl(258_70%_40%),0_6px_14px_-3px_hsl(258_70%_50%/0.45)] hover:-translate-y-[1px] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_5px_0_0_hsl(258_70%_40%),0_10px_18px_-4px_hsl(258_70%_50%/0.55)] active:translate-y-[3px] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.25),0_1px_0_0_hsl(258_70%_40%),0_2px_6px_-2px_hsl(258_70%_50%/0.4)]",
        destructive:
          "text-destructive bg-gradient-to-b from-destructive/20 via-destructive/15 to-destructive/10 border border-destructive/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_3px_0_0_hsl(var(--destructive)/0.35),0_5px_12px_-3px_hsl(var(--destructive)/0.15)] hover:-translate-y-[1px] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.4),0_4px_0_0_hsl(var(--destructive)/0.4),0_8px_16px_-4px_hsl(var(--destructive)/0.2)] active:translate-y-[2px] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.08),0_1px_0_0_hsl(var(--destructive)/0.3),0_2px_6px_-2px_hsl(var(--destructive)/0.12)]",
        outline:
          "border-0 text-foreground bg-gradient-to-b from-card via-card to-muted/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.16),0_4px_0_0_hsl(var(--foreground)/0.18),0_6px_14px_-3px_hsl(var(--foreground)/0.08)] hover:-translate-y-[1px] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2),0_5px_0_0_hsl(var(--foreground)/0.2),0_10px_18px_-4px_hsl(var(--foreground)/0.12)] active:translate-y-[3px] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.12),0_1px_0_0_hsl(var(--foreground)/0.18),0_2px_6px_-2px_hsl(var(--foreground)/0.08)]",
        secondary:
          "text-secondary-foreground bg-gradient-to-b from-secondary via-secondary to-secondary/[0.92] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_4px_0_0_hsl(190_80%_30%),0_6px_14px_-3px_hsl(190_80%_45%/0.45)] hover:-translate-y-[1px] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_5px_0_0_hsl(190_80%_30%),0_10px_18px_-4px_hsl(190_80%_45%/0.55)] active:translate-y-[3px] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.25),0_1px_0_0_hsl(190_80%_30%),0_2px_6px_-2px_hsl(190_80%_45%/0.4)]",
        ghost: "hover:bg-accent hover:text-accent-foreground rounded-full",
        link: "text-primary underline-offset-4 hover:underline rounded-none",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 px-4 text-xs",
        lg: "h-11 px-8 text-base",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8 [&_svg]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
