"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiClientError, api, errorMessage } from "@/lib/api-client";

// The two forms on the Profile page.
//
//   <NameForm>      PATCH /api/profile            { name }
//   <PasswordForm>  POST  /api/profile/password   { currentPassword, newPassword }
//
// Both follow the app's form pattern: the server validates, and each message
// it sends back is shown under the field it belongs to.

/**
 * Show why a save failed, in the right place:
 *   - 403: the server refuses the change itself (the demo account). The
 *     message is shown in the form, where it stays.
 *   - per-field messages: each one goes under its own field.
 *   - anything else: a toast.
 */
function showFailure(
  error: unknown,
  setErrors: (errors: Record<string, string>) => void,
  setFormError: (message: string | null) => void,
) {
  if (error instanceof ApiClientError && error.status === 403) {
    setFormError(error.message);
  } else if (error instanceof ApiClientError && Object.keys(error.fields).length > 0) {
    setErrors(error.fields);
  } else {
    toast.error(errorMessage(error));
  }
}

/** The note shown at the top of a form the demo account cannot use. */
function DemoNote({ children, testId }: { children: string; testId: string }) {
  return (
    <p className="rounded-2xl bg-oat/60 px-4 py-3 text-sm leading-relaxed text-[#5c3d0c]" data-testid={testId}>
      {children}
    </p>
  );
}

/** A refusal from the server that belongs to no single field. */
function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-2xl bg-[#f6e3de] px-4 py-3 text-sm font-medium text-[#7a2a22]">
      {message}
    </p>
  );
}

export function NameForm({ currentName, isDemo = false }: { currentName: string; isDemo?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(currentName);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      await api("/api/profile", { method: "PATCH", body: { name } });
      toast.success("Name updated");
      router.refresh(); // the sidebar and the Dashboard greeting show the name
    } catch (error) {
      showFailure(error, setErrors, setFormError);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {isDemo ? (
        <DemoNote testId="demo-name-note">
          This is the demo account, shared by everyone who tries the app. Its name cannot be changed. Register your
          own account to try this form.
        </DemoNote>
      ) : null}
      <FormError message={formError} />
      <FormField label="Your name" htmlFor="profile-name" error={errors.name} hint="Shown in the sidebar and on your Dashboard.">
        <Input
          id="profile-name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors({});
          }}
          aria-invalid={!!errors.name}
          required
        />
      </FormField>
      <div>
        <Button type="submit" disabled={pending || name.trim() === currentName}>
          {pending ? "Saving…" : "Save name"}
        </Button>
      </div>
    </form>
  );
}

const EMPTY_PASSWORDS = { currentPassword: "", newPassword: "", confirmPassword: "" };

export function PasswordForm({ isDemo = false }: { isDemo?: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function update(field: keyof typeof EMPTY_PASSWORDS, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // The only check made in the browser: the two new passwords must match.
    // Everything else (current password, length) is checked by the server.
    if (values.newPassword !== values.confirmPassword) {
      setErrors({ confirmPassword: "The two new passwords do not match" });
      return;
    }
    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      await api("/api/profile/password", {
        method: "POST",
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      });
      setValues(EMPTY_PASSWORDS);
      toast.success("Password changed. Other devices have been signed out.");
      router.refresh();
    } catch (error) {
      showFailure(error, setErrors, setFormError);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {isDemo ? (
        <DemoNote testId="demo-password-note">
          This is the demo account. Its password cannot be changed, so the sign-in details shown on the login page
          keep working. Register your own account to try this form.
        </DemoNote>
      ) : null}
      <FormError message={formError} />
      <FormField label="Current password" htmlFor="current-password" error={errors.currentPassword}>
        <Input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={(event) => update("currentPassword", event.target.value)}
          aria-invalid={!!errors.currentPassword}
          required
        />
      </FormField>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <FormField label="New password" htmlFor="new-password" error={errors.newPassword} hint="At least 8 characters.">
          <Input
            id="new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            value={values.newPassword}
            onChange={(event) => update("newPassword", event.target.value)}
            aria-invalid={!!errors.newPassword}
            required
          />
        </FormField>
        <FormField label="Confirm new password" htmlFor="confirm-password" error={errors.confirmPassword}>
          <Input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={values.confirmPassword}
            onChange={(event) => update("confirmPassword", event.target.value)}
            aria-invalid={!!errors.confirmPassword}
            required
          />
        </FormField>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Changing…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
