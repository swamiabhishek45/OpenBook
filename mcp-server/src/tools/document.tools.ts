import { z } from "zod";
import type { OpenBookAdapter } from "../adapters/adapter.interface.js";

export const searchDocumentsSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe("Natural language query or keywords to search across documents"),
  workspaceId: z
    .string()
    .optional()
    .describe("Optional workspace ID to restrict the search to"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .default(8)
    .describe("Maximum number of relevant source chunks to return"),
});

export const getDocumentSchema = z.object({
  sourceId: z.string().describe("The unique ID of the document/source"),
  includeFullContent: z
    .boolean()
    .optional()
    .default(true)
    .describe("Whether to include the complete raw text content"),
  workspaceId: z
    .string()
    .optional()
    .describe("Workspace that owns the source (speeds up lookup in API mode)"),
});

export const listDocumentsSchema = z.object({
  workspaceId: z
    .string()
    .describe("The workspace ID whose documents should be listed"),
});

export const documentToolDefinitions = [
  {
    name: "search_documents",
    description:
      "Performs hybrid/semantic vector RAG retrieval across indexed workspace documents and chunks, returning matching passages with scores, source titles, and citation metadata.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query or question to retrieve passages for",
        },
        workspaceId: {
          type: "string",
          description: "Workspace ID to search within (recommended)",
        },
        limit: {
          type: "number",
          description: "Max number of chunks to return (default: 8)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_document",
    description:
      "Retrieves metadata, full text content, and chunk information for a specific document/source by its ID.",
    inputSchema: {
      type: "object",
      properties: {
        sourceId: {
          type: "string",
          description: "Unique ID of the document/source",
        },
        includeFullContent: {
          type: "boolean",
          description: "Whether to return the full text body (default: true)",
        },
        workspaceId: {
          type: "string",
          description: "Optional workspace ID that owns the source",
        },
      },
      required: ["sourceId"],
    },
  },
  {
    name: "list_documents",
    description:
      "Lists all documents and sources (PDFs, YouTube videos, web links, notes) attached to a given workspace, along with their status and chunk count.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: {
          type: "string",
          description: "Unique ID of the workspace",
        },
      },
      required: ["workspaceId"],
    },
  },
];

export async function handleDocumentTools(
  name: string,
  args: any,
  adapter: OpenBookAdapter
) {
  if (name === "search_documents") {
    const parsed = searchDocumentsSchema.parse(args);
    const results = await adapter.searchDocuments(
      parsed.query,
      parsed.workspaceId,
      parsed.limit
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              query: parsed.query,
              workspaceId: parsed.workspaceId,
              count: results.length,
              results,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === "get_document") {
    const parsed = getDocumentSchema.parse(args);
    const document = await adapter.getDocument(
      parsed.sourceId,
      parsed.includeFullContent,
      parsed.workspaceId
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ document }, null, 2),
        },
      ],
    };
  }

  if (name === "list_documents") {
    const parsed = listDocumentsSchema.parse(args);
    const documents = await adapter.listDocuments(parsed.workspaceId);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              workspaceId: parsed.workspaceId,
              count: documents.length,
              documents,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  throw new Error(`Unknown document tool: ${name}`);
}
