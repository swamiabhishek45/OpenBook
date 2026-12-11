import { z } from "zod";
import type { OpenBookAdapter } from "../adapters/adapter.interface.js";

export const getWorkspaceSchema = z.object({
  workspaceId: z.string().describe("The unique ID of the workspace to inspect"),
});

export const workspaceToolDefinitions = [
  {
    name: "list_workspaces",
    description:
      "Lists all OpenBook workspaces for the user, including workspace IDs, titles, descriptions, and source/artifact counts.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "get_workspace",
    description:
      "Retrieves full details of a specific OpenBook workspace, including its attached documents/sources and generated learning artifacts.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: {
          type: "string",
          description: "The unique ID of the workspace to retrieve",
        },
      },
      required: ["workspaceId"],
    },
  },
];

export async function handleWorkspaceTools(
  name: string,
  args: any,
  adapter: OpenBookAdapter
) {
  if (name === "list_workspaces") {
    const workspaces = await adapter.listWorkspaces();
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ workspaces }, null, 2),
        },
      ],
    };
  }

  if (name === "get_workspace") {
    const parsed = getWorkspaceSchema.parse(args);
    const workspace = await adapter.getWorkspace(parsed.workspaceId);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ workspace }, null, 2),
        },
      ],
    };
  }

  throw new Error(`Unknown workspace tool: ${name}`);
}
