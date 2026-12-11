import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "../AuthShell";
import { LoginForm } from "../AuthForms";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Your people are waiting in your Spaces.">
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
