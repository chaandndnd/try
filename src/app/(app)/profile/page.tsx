import type { Metadata } from "next";
import { NameForm, PasswordForm } from "@/components/insights/profile-forms";
import { LogoutButton } from "@/components/layout/logout-button";
import { DemoBadge } from "@/components/shared/demo-badge";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/dates";
import { getAccountFacts } from "@/server/insights/profile";

export const metadata: Metadata = { title: "Profile and Settings" };

// Profile: change your name, change your password, see the facts of the
// account, and log out. The forms call PATCH /api/profile and
// POST /api/profile/password; this page only reads.

/**
 * The letters in the round avatar: "Asha Sharma" -> "AS". Same rule as the
 * sidebar's avatar (first letters of the first two words), so the two match.
 */
function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase());
  return letters.join("") || "?";
}

export default async function ProfilePage() {
  const user = await requireUser();
  const account = await getAccountFacts(user.id);

  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title="Your account"
        description="Your name, your password, and a way out. Everything is stored on this computer only."
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <SectionCard title="Your name" description="How the app greets you.">
            {/* The key resets the form's text box whenever the saved name changes. */}
            <NameForm key={account.name} currentName={account.name} isDemo={account.isDemo} />
          </SectionCard>

          <SectionCard
            title="Change password"
            description="You need your current password. Changing it signs you out everywhere else."
          >
            <PasswordForm isDemo={account.isDemo} />
          </SectionCard>
        </div>

        <SectionCard title="Account" contentClassName="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <span
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-sage font-heading text-lg font-medium text-forest"
              aria-hidden="true"
            >
              {initials(account.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-lg leading-snug" data-testid="account-name">
                {account.name}
              </p>
              <p className="truncate text-sm text-muted-foreground" data-testid="account-email">
                {account.email}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-border text-sm">
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Member since</dt>
              <dd className="font-medium">{formatDate(account.memberSince)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Food items added</dt>
              <dd className="font-medium tabular-nums">{account.itemsAdded}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Eaten and wasted records</dt>
              <dd className="font-medium tabular-nums">{account.recordsMade}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Account type</dt>
              <dd className="font-medium">{account.isDemo ? "Demo account" : "Personal account"}</dd>
            </div>
          </dl>

          {account.isDemo ? <DemoBadge /> : null}

          <div className="border-t border-border pt-5">
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              Logging out ends this session on the server, so the next person at this computer has to log in.
            </p>
            <LogoutButton variant="outline" size="default" />
          </div>
        </SectionCard>
      </div>
    </>
  );
}
