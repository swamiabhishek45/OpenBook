import { z } from "zod";
import type { OpenBookAdapter } from "../adapters/adapter.interface.js";

const sourceIdsSchema = z
  .array(z.string().min(1))
  .optional()
  .describe("Optional subset of source IDs to use; defaults to all READY sources");

export const generateSummarySchema = z.object({
  workspaceId: z.string().min(1),
  sourceIds: sourceIdsSchema,
  focusPrompt: z.string().optional(),
});

export const createFlashcardsSchema = z.object({
  workspaceId: z.string().min(1),
  count: z.number().int().min(1).max(50).optional().default(10),
  difficulty: z
    .enum(["beginner", "intermediate", "advanced"])
    .optional()
    .default("intermediate"),
});

export const generateQuizSchema = z.object({
  workspaceId: z.string().min(1),
  topic: z.string().optional(),
  questionCount: z.number().int().min(1).max(30).optional().default(5),
});

export const workspaceOnlySchema = z.object({
  workspaceId: z.string().min(1),
});

export const generateTakeawaysSchema = z.object({
  workspaceId: z.string().min(1),
  sourceIds: sourceIdsSchema,
});

const workspaceIdProp = {
  type: "string",
  description: "Workspace ID whose READY sources are used as material",
};

const sourceIdsProp = {
  type: "array",
  items: { type: "string" },
  description: "Optional subset of source IDs (default: all READY sources)",
};

export const artifactToolDefinitions = [
  {
    name: "generate_summary",
    description:
      "Generates a markdown summary of a workspace's ready sources (optionally a subset, optionally focused on a prompt) and saves it as a SUMMARY learning artifact.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: workspaceIdProp,
        sourceIds: sourceIdsProp,
        focusPrompt: {
          type: "string",
          description: "Optional angle or question the summary should focus on",
        },
      },
      required: ["workspaceId"],
    },
  },
  {
    name: "create_flashcards",
    description:
      "Creates a flashcard deck from a workspace's ready sources and saves it as a FLASHCARDS learning artifact.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: workspaceIdProp,
        count: {
          type: "number",
          description: "Target number of flashcards (1-50, default: 10)",
        },
        difficulty: {
          type: "string",
          enum: ["beginner", "intermediate", "advanced"],
          description: "Difficulty level (default: 'intermediate')",
        },
      },
      required: ["workspaceId"],
    },
  },
  {
    name: "generate_quiz",
    description:
      "Generates a multiple-choice quiz from a workspace's ready sources and saves it as a QUIZ learning artifact.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: workspaceIdProp,
        topic: {
          type: "string",
          description: "Optional topic to focus the questions on",
        },
        questionCount: {
          type: "number",
          description: "Target number of questions (1-30, default: 5)",
        },
      },
      required: ["workspaceId"],
    },
  },
  {
    name: "generate_mindmap",
    description:
      "Generates a hierarchical mind map of the concepts in a workspace's ready sources and saves it as a MINDMAP learning artifact.",
    inputSchema: {
      type: "object",
      properties: { workspaceId: workspaceIdProp },
      required: ["workspaceId"],
    },
  },
  {
    name: "generate_takeaways",
    description:
      "Extracts the key takeaways from a workspace's ready sources and saves them as a TAKEAWAYS learning artifact.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceId: workspaceIdProp,
        sourceIds: sourceIdsProp,
      },
      required: ["workspaceId"],
    },
  },
  {
    name: "list_artifacts",
    description:
      "Lists the learning artifacts (summaries, quizzes, flashcards, mind maps, takeaways, reports, podcasts) generated in a workspace, including their content.",
    inputSchema: {
      type: "object",
      properties: { workspaceId: workspaceIdProp },
      required: ["workspaceId"],
    },
  },
];

function json(value: unknown) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

export async function handleArtifactTools(
  name: string,
  args: any,
  adapter: OpenBookAdapter
) {
  switch (name) {
    case "generate_summary": {
      const p = generateSummarySchema.parse(args);
      return json({
        artifact: await adapter.generateSummary(p.workspaceId, p.sourceIds, p.focusPrompt),
      });
    }
    case "create_flashcards": {
      const p = createFlashcardsSchema.parse(args);
      return json({
        artifact: await adapter.createFlashcards(p.workspaceId, p.count, p.difficulty),
      });
    }
    case "generate_quiz": {
      const p = generateQuizSchema.parse(args);
      return json({
        artifact: await adapter.generateQuiz(p.workspaceId, p.topic, p.questionCount),
      });
    }
    case "generate_mindmap": {
      const p = workspaceOnlySchema.parse(args);
      return json({ artifact: await adapter.generateMindmap(p.workspaceId) });
    }
    case "generate_takeaways": {
      const p = generateTakeawaysSchema.parse(args);
      return json({
        artifact: await adapter.generateTakeaways(p.workspaceId, p.sourceIds),
      });
    }
    case "list_artifacts": {
      const p = workspaceOnlySchema.parse(args);
      const artifacts = await adapter.listArtifacts(p.workspaceId);
      return json({ workspaceId: p.workspaceId, count: artifacts.length, artifacts });
    }
  }
  throw new Error(`Unknown artifact tool: ${name}`);
}
