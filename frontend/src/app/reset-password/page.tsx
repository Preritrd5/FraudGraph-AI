"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const submittingRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg(null);
    if (password.length < 8) {
      setErrorMsg("New password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        return;
      }
      setCompleted(true);
      redirectTimerRef.current = setTimeout(() => {
        router.push("/settings");
        router.refresh();
      }, 1200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to update password."
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Complete Password Reset"
      subtitle="Set a new password for your active recovery session."
    >
      {completed ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-positive)]/40 bg-[var(--status-positive-bg)] p-4 text-[14px]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
          <p className="text-[var(--text-primary)]">
            Password updated successfully. Redirecting to your workspace...
          </p>
        </div>
      ) : (
        <form onSubmit={handleUpdatePassword} className="space-y-4" noValidate>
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
            label="New Password"
            type="password"
            enablePasswordToggle
            autoComplete="new-password"
            required
            helperText="Minimum 8 characters."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <Input
            label="Confirm New Password"
            type="password"
            enablePasswordToggle
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          <Button type="submit" className="w-full" loading={loading}>
            <KeyRound className="h-3.5 w-3.5" />
            Update Password
          </Button>

          <div className="border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-secondary)]">
            <Link href="/login" className="text-[var(--accent-primary-text)] hover:underline">
              Return to Sign In
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
