"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

/** Legacy catalog order URLs redirect to checkout */
export default function LegacyOrderRedirect() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id || "");

  useEffect(() => {
    if (id) router.replace(`/checkout/${id}`);
  }, [id, router]);

  return (
    <p className="p-8 text-center text-sm text-mute">در حال انتقال به پیگیری سفارش…</p>
  );
}
