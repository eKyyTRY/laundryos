import { Waves } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils/cn";

type LogoProps = {
  className?: string;
  compact?: boolean;
  href?: string;
};

export function Logo({ className, compact = false, href }: LogoProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
        <Waves aria-hidden="true" className="size-5" />
      </span>
      {!compact ? (
        <span className="text-lg font-bold tracking-tight text-foreground">
          Laundry<span className="text-primary">OS</span>
        </span>
      ) : null}
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label="LaundryOS — kembali ke dasbor"
        className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        {content}
      </Link>
    );
  }

  return content;
}
