/**
 * Imports members from the BKMS export.
 *
 *   npm run import:members -- data/members.xlsx [--dry-run] [--reset-passwords]
 *
 * Columns: bkms_id, first_name, last_name, center, role (optional, default
 * player; "ref" works for referee), password (optional), shirt_size
 * (optional, for the smruti bhet checklist).
 * Players without a password get PLAYER_PASSWORD from the environment. Staff
 * without one get STAFF_PASSWORD if it is set; otherwise they need their own.
 *
 * Safe to run again: existing members get their name, center and role
 * updated; passwords are only set for new members unless --reset-passwords.
 */
import { bkmsEmail } from "../src/lib/auth";
import { adminClient, fail, listAuthUsers, loadEnvLocal, parseArgs, printRowErrors, readRows, selectAll } from "./lib/io";
import { MIN_PASSWORD_LENGTH, parseMembers, type MemberRow } from "./lib/rows";

type ProfileRow = { id: string; bkms_id: string; first_name: string; last_name: string; center: string; role: string };

async function main() {
  const { file, flags } = parseArgs(process.argv.slice(2));
  const dryRun = flags.has("--dry-run");
  const resetPasswords = flags.has("--reset-passwords");
  if (!file) fail("Usage: npm run import:members -- <members.xlsx|.csv> [--dry-run] [--reset-passwords]");

  loadEnvLocal();
  const staffPassword = process.env.STAFF_PASSWORD ?? "";
  if (staffPassword && staffPassword.length < MIN_PASSWORD_LENGTH) {
    fail(`STAFF_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const { members, errors } = parseMembers(await readRows(file!), { sharedStaffPassword: Boolean(staffPassword) });
  if (errors.length) {
    printRowErrors(errors);
    process.exit(1);
  }
  if (!members.length) fail("No members found in the file.");

  const playerPassword = process.env.PLAYER_PASSWORD ?? "";
  const needsShared = members.some((m) => !m.password && m.role === "player");
  if (needsShared && playerPassword.length < MIN_PASSWORD_LENGTH) {
    fail(
      `Some players have no password, so PLAYER_PASSWORD must be set (at least ${MIN_PASSWORD_LENGTH} characters).\n` +
        "Example: PLAYER_PASSWORD='...' npm run import:members -- data/members.xlsx",
    );
  }
  const passwordFor = (m: MemberRow) => m.password ?? (m.role === "player" ? playerPassword : staffPassword);

  const supabase = adminClient();
  const profiles = new Map(
    (await selectAll<ProfileRow>(supabase, "profiles", "id, bkms_id, first_name, last_name, center, role")).map((p) => [
      p.bkms_id,
      p,
    ]),
  );
  const authUsers = await listAuthUsers(supabase);
  const sizes = new Map(
    (await selectAll<{ profile_id: string | null; shirt_size: string | null }>(supabase, "smruti_bhet", "profile_id, shirt_size"))
      .filter((r) => r.profile_id)
      .map((r) => [r.profile_id!, r.shirt_size]),
  );
  // Shirt sizes go on the member's smruti bhet row (made automatically for every profile).
  let sizesSet = 0;
  const saveSize = async (profileId: string, m: MemberRow) => {
    if (!m.shirtSize || sizes.get(profileId) === m.shirtSize) return;
    if (!dryRun) {
      const { error } = await supabase
        .from("smruti_bhet")
        .upsert({ profile_id: profileId, shirt_size: m.shirtSize }, { onConflict: "profile_id" });
      if (error) throw new Error(`shirt size: ${error.message}`);
    }
    sizesSet++;
  };

  const summary = { created: 0, updated: 0, unchanged: 0, passwordsReset: 0, failed: 0 };
  const failures: string[] = [];

  for (const m of members) {
    const email = bkmsEmail(m.bkmsId);
    const fields = { bkms_id: m.bkmsId, first_name: m.firstName, last_name: m.lastName, center: m.center, role: m.role };
    const existing = profiles.get(m.bkmsId);
    const label = `${m.bkmsId} (${m.firstName} ${m.lastName}, row ${m.line})`;

    try {
      if (existing) {
        const changed =
          existing.first_name !== m.firstName ||
          existing.last_name !== m.lastName ||
          existing.center !== m.center ||
          existing.role !== m.role;
        if (changed) {
          if (!dryRun) {
            const { error } = await supabase.from("profiles").update(fields).eq("id", existing.id);
            if (error) throw new Error(error.message);
          }
          summary.updated++;
        } else {
          summary.unchanged++;
        }
        if (resetPasswords) {
          if (!dryRun) {
            const { error } = await supabase.auth.admin.updateUserById(existing.id, { password: passwordFor(m) });
            if (error) throw new Error(error.message);
          }
          summary.passwordsReset++;
        }
        await saveSize(existing.id, m);
        continue;
      }

      // New member. An auth user may already exist from an interrupted earlier run.
      let userId = authUsers.get(email)?.id ?? null;
      if (dryRun) {
        summary.created++;
        if (m.shirtSize) sizesSet++;
        continue;
      }
      let createdHere = false;
      if (!userId) {
        const { data, error } = await supabase.auth.admin.createUser({
          email,
          password: passwordFor(m),
          email_confirm: true,
          user_metadata: { bkms_id: m.bkmsId },
        });
        if (error || !data.user) throw new Error(error?.message ?? "no user returned");
        userId = data.user.id;
        createdHere = true;
      } else if (resetPasswords) {
        await supabase.auth.admin.updateUserById(userId, { password: passwordFor(m) });
      }

      const { error } = await supabase.from("profiles").upsert({ id: userId, ...fields });
      if (error) {
        if (createdHere) await supabase.auth.admin.deleteUser(userId);
        throw new Error(error.message);
      }
      await saveSize(userId, m);
      summary.created++;
    } catch (e) {
      summary.failed++;
      failures.push(`${label}: ${(e as Error).message}`);
    }
  }

  console.log(`\n${dryRun ? "Dry run (nothing written)" : "Import finished"}: ${members.length} rows`);
  console.log(`  ${dryRun ? "would create" : "created"}:   ${summary.created}`);
  console.log(`  ${dryRun ? "would update" : "updated"}:   ${summary.updated}`);
  console.log(`  unchanged: ${summary.unchanged}`);
  if (sizesSet) console.log(`  ${dryRun ? "would set" : "set"} shirt sizes: ${sizesSet}`);
  if (resetPasswords) console.log(`  ${dryRun ? "would reset" : "passwords reset"}: ${summary.passwordsReset}`);
  if (failures.length) {
    console.error(`  failed:    ${summary.failed}`);
    failures.forEach((f) => console.error(`    ${f}`));
    process.exit(1);
  }
}

main().catch((e) => fail((e as Error).message));
