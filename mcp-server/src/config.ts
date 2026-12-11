import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Directory of this file: mcp-server/src (tsx) or mcp-server/dist (built).
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(moduleDir, "..");

/** Root of the OpenBook `server/` package (sibling of mcp-server/). */
export const serverRoot = path.resolve(packageRoot, "../server");

// Load order (earlier wins; dotenv never overrides a set variable):
//   1. variables already in the environment (e.g. set by the MCP client config)
//   2. mcp-server/.env
//   3. server/.env  (shares DATABASE_URL, OPENAI_API_KEY, PINECONE_*, TAVILY_API_KEY, ...)
for (const envPath of [
  path.join(packageRoot, ".env"),
  path.join(serverRoot, ".env"),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

export const config = {
  mode: (process.env.OPENBOOK_MODE?.toLowerCase() === "api" ? "api" : "direct") as
    | "direct"
    | "api",
  apiUrl: process.env.OPENBOOK_API_URL || "http://localhost:8081",
  /** Better Auth session token, sent as `Authorization: Bearer` (API mode). */
  apiKey: process.env.OPENBOOK_API_KEY || "",
  /** Raw Cookie header copied from a signed-in browser session (API mode). */
  sessionCookie: process.env.OPENBOOK_SESSION_COOKIE || "",
  /** Restricts direct mode to one user's workspaces. Strongly recommended. */
  userId: process.env.OPENBOOK_USER_ID || "",
  databaseUrl: process.env.DATABASE_URL || "",
};
