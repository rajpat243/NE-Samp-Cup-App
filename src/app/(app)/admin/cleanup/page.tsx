import { Suspense } from "react";
import { CleanupTool } from "@/components/admin/CleanupTool";
import { AdminSkeleton, AdminsOnly, Section } from "@/components/admin/shared";
import { getAdminContext } from "@/lib/data/admin";

export const metadata = { title: "Cleanup · Admin" };

async function Cleanup() {
  const ctx = await getAdminContext();
  if (!ctx) return <AdminsOnly />;
  return (
    <Section title="Delete test accounts">
      <p className="text-sm text-muted">
        Removes sign in accounts, profiles and team spots for the BKMS IDs you paste. Use it to clear the test referee,
        scorekeeper and player before the real import. Accounts with recorded stats or finalized games can&apos;t be
        deleted; remove those plays first. You can&apos;t delete yourself or the last admin.
      </p>
      <CleanupTool />
    </Section>
  );
}

export default function CleanupPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Cleanup />
    </Suspense>
  );
}
