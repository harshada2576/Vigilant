"use client";

import * as React from "react";
import { matrixService } from "@/services/matrixService";
import { AuthError, Field, SubmitButton } from "@/components/auth/fields";
import { AuthShell } from "@/components/auth/AuthShell";

export default function RegisterPage() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;

    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await matrixService.register(email, password);
      window.location.href = "/dashboard";
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create account. Please contact your system administrator.");
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create account"
      subtitle="A new identity on this homeserver."
      footerLinkText="Already have an account?"
      footerLinkHref="/login"
      footerLinkLabel="Sign in"
    >
      <AuthError message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field id="register-username" label="Username" hint="This becomes your Matrix ID on this server." autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
        <Field id="register-password" label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
        <Field id="register-confirm-password" label="Confirm password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required disabled={loading} />
        <SubmitButton loading={loading} busyLabel="Creating account…">Create account</SubmitButton>
      </form>
    </AuthShell>
  );
}
