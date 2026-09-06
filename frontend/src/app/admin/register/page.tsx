"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Public staff self-register disabled — use seller apply flow */
export default function AdminRegisterRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/staff/apply");
  }, [router]);
  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-mute">
      در حال هدایت به درخواست سوپرفروشنده…
    </div>
  );
}
