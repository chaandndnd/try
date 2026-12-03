import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo size="lg" />
      <h1 className="mt-10 text-4xl">Nothing on this shelf</h1>
      <p className="mt-3 max-w-sm text-muted-foreground">
        The page you asked for does not exist, or it belongs to someone else.
      </p>
      <Button asChild size="lg" className="mt-8">
        <Link href="/dashboard">Back to the dashboard</Link>
      </Button>
    </main>
  );
}
