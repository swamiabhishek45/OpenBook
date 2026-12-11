import { config } from "../config.js";
import type { OpenBookAdapter } from "./adapter.interface.js";
import { DirectAdapter } from "./direct.adapter.js";
import { ApiAdapter } from "./api.adapter.js";

let adapterInstance: OpenBookAdapter | null = null;

export function getAdapter(): OpenBookAdapter {
  if (!adapterInstance) {
    if (config.mode === "api") {
      console.error("[MCP] Initializing OpenBook API Adapter (remote HTTP mode)...");
      adapterInstance = new ApiAdapter();
    } else {
      console.error("[MCP] Initializing OpenBook Direct Adapter (database / in-process mode)...");
      adapterInstance = new DirectAdapter();
    }
  }
  return adapterInstance;
}

export * from "./adapter.interface.js";
export * from "./direct.adapter.js";
export * from "./api.adapter.js";
