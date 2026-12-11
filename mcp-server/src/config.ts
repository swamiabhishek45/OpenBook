import path from "node:path";
import fs from "node:fs";
import dotenv from "dotenv";

// 1. Try local mcp-server/.env
const localEnvPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
}

// 2. Fall back to server/.env if DATABASE_URL or other key vars are missing
const serverEnvPath = path.resolve(process.cwd(), "../server/.env");
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath, override: false });
}

// Also check relative to __dirname / current file when running from different CWDs
const fallbackServerEnvPath = path.resolve(
  new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
  "../../server/.env"
);
if (fs.existsSync(fallbackServerEnvPath)) {
  dotenv.config({ path: fallbackServerEnvPath, override: false });
}

export const config = {
  mode: (process.env.OPENBOOK_MODE?.toLowerCase() === "api" ? "api" : "direct") as "direct" | "api",
  apiUrl: process.env.OPENBOOK_API_URL || "http://localhost:8081",
  apiKey: process.env.OPENBOOK_API_KEY || "",
  userId: process.env.OPENBOOK_USER_ID || "",
  databaseUrl: process.env.DATABASE_URL || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  pineconeApiKey: process.env.PINECONE_API_KEY || "",
  tavilyApiKey: process.env.TAVILY_API_KEY || "",
};
