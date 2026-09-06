"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import StaffDashboard from "@/components/StaffDashboard";
import { isShopRole, roleFromSlug } from "@/lib/staffRoutes";

export default function ShopStaffPanelPage() {
  const params = useParams();
  const router = useRouter();
  const shopId = String(params.shopId || "");
  const roleSlug = String(params.role || "");
  const role = roleFromSlug(roleSlug);

  useEffect(() => {
    if (!role || !isShopRole(role) || !shopId) {
      router.replace("/staff/login");
    }
  }, [role, shopId, router]);

  if (!role || !isShopRole(role) || !shopId) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-mute">
        در حال هدایت…
      </div>
    );
  }

  return <StaffDashboard expectedRole={role} expectedShopId={shopId} />;
}
