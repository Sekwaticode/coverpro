import { neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from './schema.js';
import ws from "ws";
import net from "node:net";

// Neon (us-east-2) is ~300 ms away from South Africa, longer than Node's default
// 250 ms per-address attempt when racing IPv6/IPv4, which made every attempt time
// out (AggregateError ETIMEDOUT). Give each address more time.
net.setDefaultAutoSelectFamilyAttemptTimeout(2000);

neonConfig.webSocketConstructor = ws;

export const createDatabase = (connectionString: string) => {
  const pool = new Pool({ connectionString });
  // Neon drops idle connections when it restarts or sleeps. The pool opens a new one, but
  // without this listener the error would stop the whole API.
  pool.on("error", (error: Error) => console.error("Idle database connection lost.", error.message));
  return drizzle(pool, { schema });
};

export const db = createDatabase(process.env.DATABASE_URL!);
