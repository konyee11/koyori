import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { resolveRuntimeDatabaseUrl } from "@/db/runtime-connection";

const connectionString = resolveRuntimeDatabaseUrl(process.env);

const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    enableChannelBinding: process.env.VERCEL === "1",
});

pool.on("error", () => {
    console.error("[DB] Unexpected error on idle database connection");
});

export const db = drizzle({ client: pool });
