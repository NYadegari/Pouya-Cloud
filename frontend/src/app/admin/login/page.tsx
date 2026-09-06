"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Legacy /admin/login → /staff/login */
export default function AdminLoginRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/staff/login");
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-mute">
      در حال هدایت به ورود کارکنان…
    </div>
  );
}
