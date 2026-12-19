"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, UserPlus } from "lucide-react";
import { AuthShell } from "@/components/layout/AuthShell";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicConfig } from "@/lib/env";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || submittingRef.current) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setErrorMsg("Full name is required.");
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setErrorMsg("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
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
      const { apiUrl } = getPublicConfig();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: cleanName,
            full_name: cleanName,
          },
        },
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("already registered") || lower.includes("already exists")) {
          setErrorMsg("An account with this email already exists. Please sign in.");
        } else {
          setErrorMsg(error.message);
        }
        return;
      }

      // When email confirmation is active, Supabase returns a user with empty identities on duplicate signup.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg("An account with this email already exists. Please sign in.");
        return;
      }

      if (data.session) {
        // Ensure associated user_profiles + user_preferences row exist alongside DB trigger
        await fetch(`${apiUrl.replace(/\/$/, "")}/api/v1/auth/me`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
        }).catch(() => null);

        // Enforce CREATE ACCOUNT -> SIGN IN -> INTELLIGENCE DASHBOARD flow
        await supabase.auth.signOut();
        setSuccessMsg("Account created successfully. Please sign in.");
        router.replace("/login?registered=1");
        router.refresh();
        return;
      }

      // Honest surface if hosted Supabase project still enforces "Confirm email" server-side
      setErrorMsg(
        "Account record was created in Supabase, but immediate sign-in is blocked because Supabase 'Confirm email' is still enabled on the hosted project. Ask the project administrator to disable Authentication -> Sign In / Providers -> Email -> Confirm email."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Registration request failed."
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create Account"
      subtitle="Register with your name, email, and password to access FraudGraph AI."
    >
      <form onSubmit={handleRegister} className="space-y-4" noValidate>
        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[8px] border border-[var(--status-positive)]/40 bg-[var(--status-positive-bg)] p-3.5 text-[14px] text-[var(--text-primary)]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
            <span>{successMsg}</span>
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
          label="Full Name"
          type="text"
          autoComplete="name"
          required
          placeholder="e.g. Ananya Rao"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />

        <Input
          label="Email Address"
          type="email"
          autoComplete="email"
          required
          placeholder="analyst@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          enablePasswordToggle
          autoComplete="new-password"
          required
          helperText="Minimum 8 characters."
          placeholder="Create a strong password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Input
          label="Confirm Password"
          type="password"
          enablePasswordToggle
          autoComplete="new-password"
          required
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <Button type="submit" className="w-full" loading={loading} disabled={loading}>
          {!loading && <UserPlus className="h-3.5 w-3.5" />}
          {loading ? "Creating account..." : "Create Account"}
        </Button>

        <div className="border-t border-[var(--border-subtle)] pt-4 text-center text-xs text-[var(--text-secondary)]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[var(--accent-primary-text)] hover:underline"
          >
            Sign in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
