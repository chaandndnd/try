"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

// Shown if a page under (app)/ throws. The details stay in the server log.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="surface">
      <EmptyState
        icon={TriangleAlert}
        title="Something went wrong"
        description="This page could not be shown. Nothing was lost; try again."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
