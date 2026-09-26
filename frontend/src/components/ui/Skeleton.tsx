import { cn } from "@/lib/client/cn";

export function Skeleton({
  className,
  width,
}: {
  className?: string;
  width?: string | number;
}) {
  return <div className={cn("skeleton", className)} style={{ width }} />;
}

export function SkeletonText({
  lines = 1,
  className,
  lastWidth = "60%",
}: {
  lines?: number;
  className?: string;
  lastWidth?: string;
}) {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={cn("h-3.5", className)}
          width={i === lines - 1 && lines > 1 ? lastWidth : "100%"}
        />
      ))}
    </div>
  );
}

export function StatCardSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="glass rounded-2xl p-5 space-y-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="glass rounded-2xl p-2" aria-hidden="true">
      <div className="border-b border-white/5 px-4 py-3 flex gap-6">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-3 w-24" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="border-b border-white/5 px-4 py-4 flex gap-6">
          {Array.from({ length: cols }).map((_, j) => (
            <Skeleton key={j} className="h-3 w-24" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("glass rounded-2xl p-6 space-y-4", className)} aria-hidden="true">
      <div className="flex items-center gap-3">
        <Skeleton className="w-9 h-9 rounded-xl" />
        <div className="flex-1">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24 mt-2" />
        </div>
      </div>
      <SkeletonText lines={4} />
    </div>
  );
}