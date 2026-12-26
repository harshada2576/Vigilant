"use client";

import * as React from "react";
import { matrixService } from "@/services/matrixService";
import { AuthError, Field, SubmitButton } from "@/components/auth/fields";
import { AuthShell } from "@/components/auth/AuthShell";

export default function LoginPage() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");

  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;

    setError("");
    setLoading(true);

    try {
      await matrixService.login(email, password);
      window.location.href = "/dashboard";
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Check your username and password.");
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Use your account on this homeserver."
      footerLinkText="No account yet?"
      footerLinkHref="/register"
      footerLinkLabel="Create one"
    >
      <AuthError message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field id="login-username" label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} />
        <Field id="login-password" label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading} />
        <SubmitButton loading={loading} busyLabel="Signing in…">Sign in</SubmitButton>
        <p className="text-sm text-muted-foreground">Forgotten your password? Your homeserver administrator can reset it.</p>
      </form>
    </AuthShell>
  );
}
