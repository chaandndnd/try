import { FlaskConical } from "lucide-react";

// Shown while the seeded demo account is signed in, so sample data is never
// mistaken for a real household's records.

export function DemoBadge() {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-oat/60 px-3 py-2 text-xs leading-snug text-[#5c3d0c]">
      <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-semibold">Demo data.</strong> This account holds sample records for
        demonstrations.
      </span>
    </div>
  );
}
