"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/FeedbackStates";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)] p-6">
      <div className="max-w-lg w-full space-y-4">
        <ErrorState
          title="Application Boundary Error"
          message={
            error.message ||
            "An unexpected rendering error occurred inside the command center."
          }
          onRetry={reset}
        />
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={() => router.push("/dashboard")}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
