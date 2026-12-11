import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "../AuthShell";
import { SignupForm } from "../AuthForms";

export const metadata: Metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <AuthShell title="Make your Hasbia" subtitle="One account, as many Spaces as you have people.">
      <Suspense fallback={<FormSkeleton rows={3} />}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
