"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

/** Legacy /admin → role-based /staff/... panel */
export default function AdminRedirectPage() {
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
      در حال هدایت به پنل کارکنان…
    </div>
  );
}
