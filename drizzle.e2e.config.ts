import { defineConfig } from "drizzle-kit";
import { readE2eDatabaseUrl } from "./scripts/e2e-database.mts";

if (process.env.KOYORI_E2E !== "1") {
    throw new Error("Set KOYORI_E2E=1 for E2E migrations");
}

export default defineConfig({
    dialect: "postgresql",
    schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
    out: "./drizzle",
    dbCredentials: { url: readE2eDatabaseUrl() },
});
