
import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";

loadEnvFile(".env.local");

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
}

export default defineConfig({
    dialect: "postgresql",
    schema: [
        "./src/db/schema.ts",
        "./src/db/auth-schema.ts",
    ],
    out: "./drizzle",
    dbCredentials: {
        url: databaseUrl,
    },
});
