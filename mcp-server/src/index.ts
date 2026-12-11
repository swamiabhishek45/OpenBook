#!/usr/bin/env node
/** OpenBook MCP server (stdio transport). */
import "./stdio-guard.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ZodError } from "zod";
import { config } from "./config.js";
import { getAdapter } from "./adapters/index.js";
import {
  workspaceToolDefinitions,
  handleWorkspaceTools,
} from "./tools/workspace.tools.js";
import {
  documentToolDefinitions,
  handleDocumentTools,
} from "./tools/document.tools.js";
import {
  ingestionToolDefinitions,
  handleIngestionTools,
} from "./tools/ingestion.tools.js";
import {
  artifactToolDefinitions,
  handleArtifactTools,
} from "./tools/artifact.tools.js";
import type { OpenBookAdapter } from "./adapters/adapter.interface.js";

type ToolHandler = (
  name: string,
  args: unknown,
  adapter: OpenBookAdapter
) => Promise<{ content: Array<{ type: string; text: string }> }>;

const toolGroups: Array<{ definitions: Array<{ name: string }>; handler: ToolHandler }> = [
  { definitions: workspaceToolDefinitions, handler: handleWorkspaceTools },
  { definitions: documentToolDefinitions, handler: handleDocumentTools },
  { definitions: ingestionToolDefinitions, handler: handleIngestionTools },
  { definitions: artifactToolDefinitions, handler: handleArtifactTools },
];

const handlersByName = new Map<string, ToolHandler>();
for (const group of toolGroups) {
  for (const def of group.definitions) {
    handlersByName.set(def.name, group.handler);
  }
}

const allTools = toolGroups.flatMap((g) => g.definitions);

const server = new Server(
  { name: "openbook", version: "1.0.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "OpenBook is a research notebook. Start with list_workspaces to find a workspace ID, " +
      "then list_documents / search_documents to read its sources, add_document_source to ingest " +
      "new material, and the generate_* / create_flashcards tools to build learning artifacts.",
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: allTools as any,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  const handler = handlersByName.get(name);

  if (!handler) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
    };
  }

  try {
    return (await handler(name, args, getAdapter())) as any;
  } catch (err) {
    const message =
      err instanceof ZodError
        ? `Invalid arguments for ${name}: ${err.issues
            .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
            .join("; ")}`
        : err instanceof Error
          ? err.message
          : String(err);
    console.error(`[MCP] Tool ${name} failed:`, err);
    return {
      isError: true,
      content: [{ type: "text", text: message }],
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(
    `[MCP] OpenBook MCP server running on stdio (mode: ${config.mode}, tools: ${allTools.length})`
  );
}

main().catch((err) => {
  console.error("[MCP] Fatal error:", err);
  process.exit(1);
});
