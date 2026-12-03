import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <p className="eyebrow mb-2">Get started</p>
      <h1 className="mb-2 text-4xl">Create your account</h1>
      <p className="mb-8 text-muted-foreground">It takes a minute. Your data stays on this computer.</p>
      <AuthForm mode="register" />
    </>
  );
}
