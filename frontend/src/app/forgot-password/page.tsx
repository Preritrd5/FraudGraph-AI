"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Input } from "@/components/ui/Input";
import { Button, buttonVariants } from "@/components/ui/Button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicConfig } from "@/lib/env";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const submittingRef = useRef(false);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg(null);
    if (!email.trim()) {
      setErrorMsg("Enter the email address associated with your account.");
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { appUrl } = getPublicConfig();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password`,
      });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setSent(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to send password reset request."
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Password Reset Request"
      subtitle="Receive a secure Supabase recovery link to update your password."
    >
      {sent ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-positive)]/40 bg-[var(--status-positive-bg)] p-3.5 text-[14px]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
            <p className="text-[var(--text-secondary)] leading-relaxed">
              If an account exists for{" "}
              <span className="font-mono text-[var(--text-primary)]">{email}</span>,
              Supabase has dispatched a password recovery link.
            </p>
          </div>
          <Link
            href="/login"
            className={buttonVariants({ variant: "outline", className: "w-full" })}
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-3.5 text-[14px]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Input
            label="Account Email"
            type="email"
            autoComplete="email"
            required
            placeholder="analyst@organization.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Button type="submit" className="w-full" loading={loading}>
            <Mail className="h-3.5 w-3.5" />
            Send Recovery Link
          </Button>

          <div className="border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-secondary)]">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-medium text-[var(--accent-primary-text)] hover:underline"
            >
              Return to Sign In
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
