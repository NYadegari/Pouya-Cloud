"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function StaffIndexPage() {
  const router = useRouter();
  useEffect(() => {
    (async () => {
      try {
        const me = await api.adminMe();
        router.replace(me?.admin?.panelPath || "/staff/login");
      } catch {
        router.replace("/staff/login");
      }
    })();
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-mute">
      در حال هدایت…
    </div>
  );
}
