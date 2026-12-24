// scripts/livekit-token-server.mjs
//
// A standalone Node.js server to generate LiveKit tokens.
// Use this if you cannot run Supabase Edge Functions locally (e.g. no Docker).
//
// RUN: node scripts/livekit-token-server.mjs
//
// It will look for LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in your root .env file.

import dotenv from "dotenv";
import http from "http";
import { AccessToken } from "livekit-server-sdk";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from project root
dotenv.config({ path: join(__dirname, "../.env") });

const PORT = 8082;
const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;

if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
  console.error(
    "ERROR: LIVEKIT_API_KEY or LIVEKIT_API_SECRET not found in .env",
  );
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS, POST");
  res.setHeader("Access-Control-Allow-Headers", "content-type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", async () => {
      try {
        // Accept either space_id (for voice spaces) or call_id (for 1-to-1 calls)
        const { space_id, call_id, user_id } = JSON.parse(body);
        const room = call_id || space_id;

        if (!room || !user_id) {
          res.writeHead(400);
          res.end(
            JSON.stringify({ error: "Missing space_id/call_id or user_id" }),
          );
          return;
        }

        if (!LIVEKIT_URL) {
          res.writeHead(500);
          res.end(JSON.stringify({ error: "LIVEKIT_URL not set in .env" }));
          return;
        }

        console.log(`Generating token for room: ${room}, user: ${user_id}`);

        const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
          identity: user_id,
          ttl: 7200,
        });

        at.addGrant({
          roomJoin: true,
          room: room,
          canPublish: true,
          canSubscribe: true,
        });

        const token = await at.toJwt();

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ token, url: LIVEKIT_URL }));
      } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: err.message }));
      }
    });
  } else {
    res.writeHead(404);
    res.end();
  }
});

server.listen(PORT, () => {
  console.log(`LiveKit Token Server running at http://localhost:${PORT}`);
  console.log(`URL: ${LIVEKIT_URL}`);
});
