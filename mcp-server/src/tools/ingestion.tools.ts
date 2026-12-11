import { z } from "zod";
import type { OpenBookAdapter } from "../adapters/adapter.interface.js";

export const addDocumentSourceSchema = z.object({
  workspaceId: z.string().describe("Target workspace ID"),
  type: z
    .enum(["url", "text", "youtube"])
    .describe("Type of source: 'url' (web page), 'text' (markdown/note), or 'youtube' (video)"),
  contentOrUrl: z
    .string()
    .min(1)
    .describe("The text content (for 'text') or the HTTP URL (for 'url'/'youtube')"),
  title: z
    .string()
    .optional()
    .describe("Optional title for the source document"),
});

export const searchResearchSourcesSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe("Natural language research query to find live web resources and citations"),
  searchDepth: z
    .enum(["basic", "advanced"])
    .optional()
    .default("basic")
    .describe("Search depth ('basic' for fast results, 'advanced' for deeper research)"),
});

export const ingestionToolDefinitions = [
  {
    name: "add_document_source",
    description:
      "Ingests a new document source (web page URL, YouTube video, or raw text note) into a workspace and processes it (extracts text, chunks, and creates vector embeddings for RAG).",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: {
          type: "string",
          description: "Target workspace ID",
        },
        type: {
          type: "string",
          enum: ["url", "text", "youtube"],
          description: "Source format: 'url', 'text', or 'youtube'",
        },
        contentOrUrl: {
          type: "string",
          description: "Raw text content or the web/YouTube URL",
        },
        title: {
          type: "string",
          description: "Optional descriptive title",
        },
      },
      required: ["workspaceId", "type", "contentOrUrl"],
    },
  },
  {
    name: "search_research_sources",
    description:
      "Discovers live external research material, web articles, and citations using Tavily web search to augment workspace notes.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Research topic or query to search for on the live web",
        },
        searchDepth: {
          type: "string",
          enum: ["basic", "advanced"],
          description: "Depth of the search (default: 'basic')",
        },
      },
      required: ["query"],
    },
  },
];

export async function handleIngestionTools(
  name: string,
  args: any,
  adapter: OpenBookAdapter
) {
  if (name === "add_document_source") {
    const parsed = addDocumentSourceSchema.parse(args);
    const result = await adapter.addDocumentSource(
      parsed.workspaceId,
      parsed.type,
      parsed.contentOrUrl,
      parsed.title
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              message: "Document source added successfully",
              source: result,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === "search_research_sources") {
    const parsed = searchResearchSourcesSchema.parse(args);
    const results = await adapter.searchResearchSources(
      parsed.query,
      parsed.searchDepth
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              query: parsed.query,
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

  throw new Error(`Unknown ingestion tool: ${name}`);
}
