import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <p className="eyebrow mb-2">Welcome back</p>
      <h1 className="mb-2 text-4xl">Log in</h1>
      <p className="mb-8 text-muted-foreground">Pick up where your kitchen left off.</p>
      <AuthForm mode="login" />
    </>
  );
}
