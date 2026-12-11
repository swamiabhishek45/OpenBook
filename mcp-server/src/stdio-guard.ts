/**
 * stdout carries the MCP JSON-RPC stream, so nothing else may write to it.
 * The OpenBook server modules loaded in direct mode log with console.log, so
 * every console method that targets stdout is routed to stderr.
 *
 * Imported first from index.ts: ES modules evaluate in import order, so this
 * runs before any other module.
 */
for (const method of ["log", "info", "debug"] as const) {
  console[method] = (...args: unknown[]) => console.error(...args);
}

export {};
