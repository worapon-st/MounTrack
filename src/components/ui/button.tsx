import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const button = cva(
  "press group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-primary text-primary-foreground hover:bg-primary/88",
        outline: "border-border bg-background text-foreground hover:bg-accent",
        ghost: "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
        destructive: "border-border bg-background text-destructive hover:bg-destructive/12",
      },
      size: {
        md: "h-8.5 px-3 text-ui",
        sm: "h-7 gap-1.5 px-2.5 text-meta",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof button>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(button({ variant, size }), className)} {...props} />;
}
