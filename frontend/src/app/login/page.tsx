"use client";

import React, { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, LockKeyhole } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { SkeletonForm } from "@/components/shared/loading";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicConfig } from "@/lib/env";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const registered = searchParams.get("registered");
  const reason = searchParams.get("reason");
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    urlError
      ? "Session could not be established. Please sign in with your email and password."
      : reason === "auth_required"
      ? "Please sign in to access your protected investigator workspace."
      : null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || submittingRef.current) return;
    setErrorMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg("Email and password are required.");
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { apiUrl } = getPublicConfig();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("invalid login credentials")) {
          setErrorMsg("Invalid email or password.");
        } else if (lower.includes("email not confirmed")) {
          setErrorMsg(
            "Sign-in was rejected because Supabase 'Confirm email' is still active for this unconfirmed account. Disable 'Confirm email' in Supabase Auth settings or confirm this test account."
          );
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      if (data.session?.access_token) {
        // Ensure associated user profile & preferences exist on first sign-in
        await fetch(`${apiUrl.replace(/\/$/, "")}/api/v1/auth/me`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
        }).catch(() => null);
      }

      const safeNext =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/dashboard";
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to reach authentication service."
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {registered === "1" && !errorMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-positive)]/40 bg-[var(--status-positive-bg)] p-3.5 text-[14px] text-[var(--text-primary)]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
          <span>Account created successfully. Please sign in.</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-3.5 text-[14px] text-[var(--text-primary)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" />
          <span>{errorMsg}</span>
        </div>
      )}

      <Input
        label="Email Address"
        type="email"
        autoComplete="email"
        required
        placeholder="analyst@organization.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <div className="space-y-1">
        <Input
          label="Password"
          type="password"
          enablePasswordToggle
          autoComplete="current-password"
          required
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-[14px] text-[var(--accent-primary-text)] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      <Button type="submit" className="w-full" loading={loading} disabled={loading}>
        {!loading && <LockKeyhole className="h-3.5 w-3.5" />}
        {loading ? "Signing in..." : "Sign In"}
      </Button>

      <div className="border-t border-[var(--border-subtle)] pt-4 text-center text-[14px] text-[var(--text-secondary)]">
        New investigator?{" "}
        <Link
          href="/register"
          className="font-medium text-[var(--accent-primary-text)] hover:underline"
        >
          Create Account
        </Link>
      </div>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign In"
      subtitle="Access your FraudGraph AI financial intelligence workspace."
    >
      <Suspense fallback={<SkeletonForm fields={2} />}>
        <LoginFormContent />
      </Suspense>
    </AuthShell>
  );
}
