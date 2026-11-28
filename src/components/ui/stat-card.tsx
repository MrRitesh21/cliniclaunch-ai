import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

export interface StatCardProps {
  title: string;
  value: string | number;
  icon?: ReactNode;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  description?: string;
  loading?: boolean;
  className?: string;
}

export function StatCard({
  title,
  value,
  icon,
  trend,
  trendValue,
  description,
  loading,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <Card className={cn("p-5 space-y-3", className)}>
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="size-9 rounded-lg" />
        </div>
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-3 w-32" />
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "p-5 group hover:border-black/[0.12] dark:hover:border-white/[0.16] hover:shadow-[0_6px_20px_rgba(0,0,0,0.05)] transition-all duration-200",
        className,
      )}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[13px] font-medium text-muted-foreground tracking-tight">{title}</h3>
        {icon && (
          <div className="size-9 rounded-xl bg-secondary text-foreground/80 flex items-center justify-center border border-black/[0.04] dark:border-white/[0.06]">
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2">
        <div className="text-2xl md:text-[28px] font-display font-semibold tabular-nums tracking-[-0.025em] text-foreground">
          {value}
        </div>
      </div>

      {(trendValue || description) && (
        <div className="mt-3 flex items-center gap-2 text-xs">
          {trend && (
            <div
              className={cn(
                "flex items-center font-medium",
                trend === "up" && "text-success",
                trend === "down" && "text-destructive",
                trend === "neutral" && "text-muted-foreground",
              )}
            >
              {trend === "up" && <TrendingUp className="size-3.5 mr-1" />}
              {trend === "down" && <TrendingDown className="size-3.5 mr-1" />}
              {trend === "neutral" && <Minus className="size-3.5 mr-1" />}
              {trendValue}
            </div>
          )}
          {description && <span className="text-muted-foreground truncate">{description}</span>}
        </div>
      )}
    </Card>
  );
}
