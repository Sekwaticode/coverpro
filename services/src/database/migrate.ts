import "dotenv/config";
import "../config/network.js";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { createDatabase } from "./client.js";

// Uses the app's own Neon client; drizzle-kit migrate exits silently when it cannot connect.
// Neon wants schema changes on its direct connection: the same address without "-pooler".
const url = new URL(process.env.DATABASE_URL!);
url.hostname = url.hostname.replace("-pooler.", ".");

try {
  await migrate(createDatabase(url.href), { migrationsFolder: "./drizzle" });
  console.log("Migrations applied successfully.");
  process.exit(0);
} catch (error) {
  console.error("Migration failed:", error);
  process.exit(1);
}
