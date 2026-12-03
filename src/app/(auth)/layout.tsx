import { Leaf } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/session";
import { APP_TAGLINE } from "@/lib/constants";
import { BRAND_PHOTOS } from "@/lib/food-images";

// Shared frame for /login and /register: the form on the left, a photo panel
// on the right (large screens only).

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  // Someone who is already signed in has no use for these pages.
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-cream"
      >
        Skip to content
      </a>
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">
          <main id="main" className="w-full max-w-sm">
            {children}
          </main>
        </div>
        <p className="text-xs text-muted-foreground">A college semester project. Runs entirely on this computer.</p>
      </div>

      <div className="relative hidden p-4 lg:block">
        <div className="relative h-full overflow-hidden rounded-[2.25rem] bg-forest">
          {BRAND_PHOTOS.auth ? (
            <Image
              src={BRAND_PHOTOS.auth}
              alt=""
              fill
              priority
              sizes="50vw"
              className="object-cover opacity-90"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-forest/90 via-forest/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-10 text-cream">
            <span className="mb-5 flex size-11 items-center justify-center rounded-full bg-cream/15">
              <Leaf className="size-5" aria-hidden="true" />
            </span>
            <p className="font-heading text-4xl leading-tight font-medium">{APP_TAGLINE}</p>
            <p className="mt-3 max-w-md text-cream/85">
              Know what is in your kitchen, use it before the date on the pack, and watch your waste go down.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
