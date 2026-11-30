import { Suspense } from "react";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { PageTitle } from "@/components/ui";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <PageTitle>Admin</PageTitle>
      {/* The tabs read the URL, which Cache Components needs inside Suspense on dynamic routes. */}
      <Suspense fallback={<div className="h-[42px]" aria-hidden />}>
        <AdminTabs />
      </Suspense>
      {children}
    </div>
  );
}
