import Link from "next/link";
import { EmptyState } from "@/components/ui/FeedbackStates";
import { buttonVariants } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)] p-6">
      <div className="max-w-md w-full">
        <EmptyState
          title="404 — Route Not Found"
          description="The requested workspace route does not exist in this phase or has moved."
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/" className={buttonVariants({ size: "sm" })}>
                Public Home
              </Link>
              <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open Dashboard
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}
