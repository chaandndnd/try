import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

// The fonts are npm packages (Fontsource), so they are bundled with the app
// and work with no internet connection.

export const metadata: Metadata = {
  title: { default: `${APP_NAME} ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description:
    "Track the food in your kitchen, get reminders before it expires, find recipes that use it up, and see how much waste and money you save.",
};

export const viewport: Viewport = {
  themeColor: "#f6f3e8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
