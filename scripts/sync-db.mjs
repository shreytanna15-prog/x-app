import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config();

const { Client } = pg;
const migrationFilePath = path.resolve(process.cwd(), "supabase/sync-stale-migrations.sql");

async function main() {
  console.log("==================================================");
  console.log(" Supabase Database Sync Script");
  console.log("==================================================\n");

  if (!fs.existsSync(migrationFilePath)) {
    console.error(`Error: Migration file not found at ${migrationFilePath}`);
    process.exit(1);
  }

  const sqlContent = fs.readFileSync(migrationFilePath, "utf8");

  // Attempt connection options:
  // 1. DATABASE_URL if present
  // 2. Direct host / pooler from env
  const connectionString = process.env.DATABASE_URL;
  const host = process.env.SUPABASE_DB_HOST || "db.dslbbaytvwhdkslpbzjq.supabase.co";
  const password = process.env.SUPABASE_DB_PASSWORD;
  const user = process.env.SUPABASE_DB_USER || "postgres";
  const database = process.env.SUPABASE_DB_NAME || "postgres";
  const port = Number(process.env.SUPABASE_DB_PORT) || 5432;

  let client = null;

  if (connectionString) {
    console.log("Connecting using DATABASE_URL...");
    client = new Client({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
  } else if (password) {
    console.log(`Connecting to ${host}:${port} as ${user}...`);
    client = new Client({
      host,
      port,
      user,
      password,
      database,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 10000,
    });
  } else {
    printManualInstructions();
    return;
  }

  try {
    await client.connect();
    console.log("Connected to database successfully!");
    console.log("Executing supabase/sync-stale-migrations.sql...");

    await client.query(sqlContent);
    console.log("\n SUCCESS: All migrations applied successfully!");
    await client.end();
  } catch (err) {
    console.warn(`\n Direct database connection failed: ${err.message}`);
    if (client) {
      try {
        await client.end();
      } catch (_) {}
    }
    printManualInstructions();
  }
}

function printManualInstructions() {
  console.log("\n--------------------------------------------------");
  console.log(" MANUAL MIGRATION INSTRUCTIONS");
  console.log("--------------------------------------------------");
  console.log("Because Supabase free-tier direct hosts use IPv6 and local networks");
  console.log("often route IPv4 only, you can run this migration directly in the");
  console.log("Supabase Dashboard SQL Editor in 2 quick steps:\n");
  console.log("1. Open your Supabase Dashboard:");
  console.log(`   https://supabase.com/dashboard/project/dslbbaytvwhdkslpbzjq/sql/new\n`);
  console.log("2. Open the file in this repository:");
  console.log(`   ${migrationFilePath}`);
  console.log("   Copy all contents, paste into the SQL editor, and click 'Run'.\n");
  console.log("Alternative:");
  console.log("You can add DATABASE_URL (Supabase Transaction Pooler connection string) to your .env:");
  console.log("DATABASE_URL=postgresql://postgres.dslbbaytvwhdkslpbzjq:[PASSWORD]@aws-0-[region].pooler.supabase.com:6543/postgres");
  console.log("and re-run: npm run db:sync");
  console.log("--------------------------------------------------\n");
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
