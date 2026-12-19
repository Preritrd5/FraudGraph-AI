import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { buttonVariants } from "@/components/ui/Button";

export default function UnauthorizedPage() {
  return (
    <AuthShell
      title="Protected Investigator Route"
      subtitle="Authentication is required to access persistent FraudGraph AI records."
    >
      <div
        role="alert"
        className="flex items-start gap-3 rounded-[12px] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] p-4 text-[14px]"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
        <p className="text-[var(--text-secondary)] leading-relaxed">
          Your session is missing or expired. Sign in with an authenticated
          Supabase investigator account to continue.
        </p>
      </div>
      <div className="flex gap-3">
        <Link href="/login" className={buttonVariants({ className: "flex-1" })}>
          Sign In
        </Link>
        <Link
          href="/"
          className={buttonVariants({ variant: "outline", className: "flex-1" })}
        >
          Home
        </Link>
      </div>
    </AuthShell>
  );
}
