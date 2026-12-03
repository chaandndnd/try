"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiClientError, api } from "@/lib/api-client";

// One form for both pages: mode="register" adds the name field.

const DEMO = { email: "demo@gudfood.app", password: "gudfood-demo" };

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const isRegister = mode === "register";

  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);

  function update(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setFormError(null);
    setErrors({});
    try {
      await api(isRegister ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: isRegister ? values : { email: values.email, password: values.password },
      });
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fields);
        // Show the general message only when no single field explains it.
        if (Object.keys(error.fields).length === 0) setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {formError ? (
        <p role="alert" className="rounded-2xl bg-[#f6e3de] px-4 py-3 text-sm font-medium text-[#7a2a22]">
          {formError}
        </p>
      ) : null}

      {isRegister ? (
        <FormField label="Your name" htmlFor="name" error={errors.name}>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            placeholder="Asha Sharma"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            aria-invalid={!!errors.name}
            required
          />
        </FormField>
      ) : null}

      <FormField label="Email" htmlFor="email" error={errors.email}>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={(event) => update("email", event.target.value)}
          aria-invalid={!!errors.email}
          required
        />
      </FormField>

      <FormField
        label="Password"
        htmlFor="password"
        error={errors.password}
        hint={isRegister ? "At least 8 characters." : undefined}
      >
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={isRegister ? "new-password" : "current-password"}
            value={values.password}
            onChange={(event) => update("password", event.target.value)}
            aria-invalid={!!errors.password}
            className="pr-12"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-1 my-auto flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </FormField>

      <Button type="submit" size="lg" disabled={pending} className="mt-1 w-full">
        {pending ? "Please wait…" : isRegister ? "Create account" : "Log in"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {isRegister ? "Already have an account? " : "New to gudfood? "}
        <Link
          href={isRegister ? "/login" : "/register"}
          className="font-semibold text-forest underline-offset-4 hover:underline"
        >
          {isRegister ? "Log in" : "Create an account"}
        </Link>
      </p>

      {!isRegister ? (
        <div className="rounded-2xl border border-dashed border-ink/20 px-4 py-3 text-sm">
          <p className="font-medium">Just looking?</p>
          <p className="mt-0.5 text-muted-foreground">
            A demo account with sample data is included: <span className="font-medium text-ink">{DEMO.email}</span>{" "}
            / <span className="font-medium text-ink">{DEMO.password}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              setValues((current) => ({ ...current, ...DEMO }));
              setErrors({});
              setFormError(null);
            }}
          >
            Fill in demo details
          </Button>
        </div>
      ) : null}
    </form>
  );
}
