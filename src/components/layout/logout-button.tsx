"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";

export function LogoutButton({
  variant = "ghost",
  size = "sm",
  label = "Log out",
  iconOnly = false,
  className,
}: {
  variant?: "ghost" | "outline" | "secondary";
  size?: "sm" | "default" | "icon-sm";
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? "icon-sm" : size}
      onClick={logout}
      disabled={pending}
      aria-label={label}
      title={label}
      className={className}
    >
      <LogOut aria-hidden="true" />
      {iconOnly ? null : pending ? "Logging out…" : label}
    </Button>
  );
}
