import { Skeleton } from "@/components/ui/skeleton";

// Shown while a page under (app)/ is loading its data.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="mb-3 h-4 w-24 rounded-full" />
      <Skeleton className="mb-8 h-10 w-72 max-w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-32 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-72 rounded-3xl" />
    </div>
  );
}
