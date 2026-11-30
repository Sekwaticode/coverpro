/**
 * Manages who can sign in to the admin dashboard. Run from services/:
 *
 *   npm run admin -- add you@example.com "Your Name"   create, or reset the password
 *   npm run admin -- disable you@example.com           revoke access immediately
 *   npm run admin -- list
 *
 * Passwords are generated and shown once.
 */
import "dotenv/config";
import "../src/config/network.js";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../src/database/client.js";
import { admin_users } from "../src/database/schema.js";
import { hashPassword } from "../src/modules/admin/admin-auth.service.js";

const main = async () => {
  const [command, rawEmail, name] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();

  if (command === "list") {
    const admins = await db
      .select({
        email: admin_users.email,
        name: admin_users.name,
        disabled: admin_users.disabled_at,
        lastLogin: admin_users.last_login_at,
      })
      .from(admin_users);
    console.table(admins);
    return;
  }

  if (!email?.includes("@")) throw new Error("Give an email address.");

  if (command === "disable") {
    const updated = await db
      .update(admin_users)
      .set({ disabled_at: new Date() })
      .where(eq(admin_users.email, email))
      .returning({ id: admin_users.id });
    if (!updated.length) throw new Error(`No admin with the email ${email}.`);
    console.log(`${email} can no longer sign in.`);
    return;
  }

  if (command === "add") {
    if (!name) throw new Error('Give a name, e.g. npm run admin -- add you@example.com "Your Name"');
    const password = randomBytes(18).toString("base64url");
    const passwordHash = await hashPassword(password);
    await db
      .insert(admin_users)
      .values({ email, name, password_hash: passwordHash })
      .onConflictDoUpdate({
        target: admin_users.email,
        set: {
          name,
          password_hash: passwordHash,
          password_changed_at: new Date(),
          disabled_at: null,
        },
      });
    console.log(`Admin:    ${email}\nPassword: ${password}\n\nShown once. Store it in a password manager.`);
    return;
  }

  throw new Error('Use "add", "disable" or "list".');
};

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
