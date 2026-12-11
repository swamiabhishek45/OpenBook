import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { config } from "../config.js";
import type { OpenBookAdapter } from "./adapter.interface.js";
import type {
  WorkspaceSummary,
  WorkspaceDetail,
  DocumentSummary,
  DocumentDetail,
  DocumentSearchResult,
  ResearchSourceResult,
  ArtifactResult,
} from "../types.js";

// Helper to resolve server dist modules
function getServerModuleUrl(relativePath: string): string {
  // Try several candidate root locations
  const candidates = [
    path.resolve(process.cwd(), "server/dist", relativePath),
    path.resolve(process.cwd(), "../server/dist", relativePath),
    path.resolve(
      fileURLToPath(import.meta.url),
      "../../../../server/dist",
      relativePath
    ),
  ];

  for (const candidate of candidates) {
    try {
      return pathToFileURL(candidate).href;
    } catch {
      // Continue
    }
  }
  return pathToFileURL(candidates[0]).href;
}

// Module cache
let dbModule: any = null;
let ragModule: any = null;
let artifactModule: any = null;
let sourceModule: any = null;
let runnerModule: any = null;
let tavilyModule: any = null;

async function getModules() {
  if (!dbModule) {
    dbModule = await import(getServerModuleUrl("lib/db.js"));
  }
  if (!ragModule) {
    ragModule = await import(getServerModuleUrl("lib/rag/retrieve.js"));
  }
  if (!artifactModule) {
    artifactModule = await import(
      getServerModuleUrl("services/artifact-generation.services.js")
    );
  }
  if (!sourceModule) {
    sourceModule = await import(
      getServerModuleUrl("services/source.services.js")
    );
  }
  if (!runnerModule) {
    runnerModule = await import(
      getServerModuleUrl("services/source-processing-runner.js")
    );
  }
  if (!tavilyModule) {
    try {
      tavilyModule = await import(
        getServerModuleUrl("lib/sources/tavily.js")
      );
    } catch (e) {
      console.error("[MCP Direct Adapter] Tavily module notice:", e);
    }
  }

  return {
    prisma: dbModule.default,
    retrieveWorkspaceCandidates: ragModule.retrieveWorkspaceCandidates,
    retrieveWorkspaceContext: ragModule.retrieveWorkspaceContext,
    gatherSourceContext: artifactModule.gatherSourceContext,
    generateArtifactContent: artifactModule.generateArtifactContent,
    processSourceById: runnerModule.processSourceById,
    searchWeb: tavilyModule?.searchWeb,
  };
}

export class DirectAdapter implements OpenBookAdapter {
  async listWorkspaces(): Promise<WorkspaceSummary[]> {
    const { prisma } = await getModules();

    const workspaces = await prisma.workspace.findMany({
      where: config.userId ? { userId: config.userId } : undefined,
      include: {
        _count: {
          select: {
            sources: true,
            artifacts: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return workspaces.map((w: any) => ({
      id: w.id,
      title: w.title,
      description: w.description,
      defaultModel: w.defaultModel,
      sourceCount: w._count.sources,
      artifactCount: w._count.artifacts,
      createdAt: w.createdAt.toISOString(),
      updatedAt: w.updatedAt.toISOString(),
    }));
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceDetail> {
    const { prisma } = await getModules();

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        sources: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            url: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        artifacts: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: {
            sources: true,
            artifacts: true,
          },
        },
      },
    });

    if (!workspace) {
      throw new Error(`Workspace with ID ${workspaceId} not found.`);
    }

    return {
      id: workspace.id,
      title: workspace.title,
      description: workspace.description,
      defaultModel: workspace.defaultModel,
      sourceCount: workspace._count.sources,
      artifactCount: workspace._count.artifacts,
      createdAt: workspace.createdAt.toISOString(),
      updatedAt: workspace.updatedAt.toISOString(),
      sources: workspace.sources.map((s: any) => ({
        id: s.id,
        title: s.title,
        type: s.type,
        status: s.status,
        url: s.url,
        createdAt: s.createdAt.toISOString(),
      })),
      artifacts: workspace.artifacts.map((a: any) => ({
        id: a.id,
        title: a.title,
        type: a.type,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  async listDocuments(workspaceId: string): Promise<DocumentSummary[]> {
    const { prisma } = await getModules();

    const sources = await prisma.source.findMany({
      where: { workspaceId },
      include: {
        _count: {
          select: { chunks: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return sources.map((s: any) => ({
      id: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      type: s.type,
      status: s.status,
      url: s.url,
      chunkCount: s._count.chunks,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async getDocument(
    sourceId: string,
    includeFullContent: boolean = true
  ): Promise<DocumentDetail> {
    const { prisma } = await getModules();

    const source = await prisma.source.findUnique({
      where: { id: sourceId },
      include: {
        chunks: {
          orderBy: { index: "asc" },
        },
        _count: {
          select: { chunks: true },
        },
      },
    });

    if (!source) {
      throw new Error(`Document / Source with ID ${sourceId} not found.`);
    }

    return {
      id: source.id,
      workspaceId: source.workspaceId,
      title: source.title,
      type: source.type,
      status: source.status,
      url: source.url,
      content: includeFullContent ? source.content : undefined,
      metadata: source.metadata as Record<string, unknown> | null,
      chunkCount: source._count.chunks,
      createdAt: source.createdAt.toISOString(),
      updatedAt: source.updatedAt.toISOString(),
      chunks: source.chunks.map((c: any) => ({
        id: c.id,
        index: c.index,
        content: c.content,
        tokenCount: c.tokenCount,
        page: (c.metadata as any)?.page,
      })),
    };
  }

  async searchDocuments(
    query: string,
    workspaceId?: string,
    limit: number = 8
  ): Promise<DocumentSearchResult[]> {
    const { retrieveWorkspaceCandidates, prisma } = await getModules();

    if (workspaceId) {
      const candidates = await retrieveWorkspaceCandidates(
        workspaceId,
        query,
        limit
      );

      return candidates.slice(0, limit).map((c: any) => ({
        chunkId: c.chunkId,
        chunkIndex: c.chunkIndex,
        sourceId: c.sourceId,
        sourceTitle: c.sourceTitle,
        sourceType: c.sourceType,
        page: c.page,
        text: c.text,
        score: c.score,
      }));
    }

    // If workspaceId is not specified, search across all chunks matching keywords or recent
    const chunks = await prisma.sourceChunk.findMany({
      where: {
        content: {
          contains: query,
          mode: "insensitive",
        },
      },
      include: {
        source: {
          select: {
            title: true,
            type: true,
            workspaceId: true,
          },
        },
      },
      take: limit,
      orderBy: { createdAt: "desc" },
    });

    return chunks.map((c: any) => ({
      chunkId: c.id,
      chunkIndex: c.index,
      sourceId: c.sourceId,
      sourceTitle: c.source.title,
      sourceType: c.source.type,
      page: (c.metadata as any)?.page,
      text: c.content,
      score: 1.0,
    }));
  }

  async addDocumentSource(
    workspaceId: string,
    type: "url" | "text" | "youtube",
    contentOrUrl: string,
    title?: string
  ): Promise<{ sourceId: string; status: string; title: string }> {
    const { prisma, processSourceById } = await getModules();

    let sourceType: "TEXT" | "WEBSITE" | "YOUTUBE" = "TEXT";
    let sourceContent: string | null = null;
    let sourceUrl: string | null = null;
    let computedTitle = title || "Untitled Source";

    if (type === "text") {
      sourceType = "TEXT";
      sourceContent = contentOrUrl;
      computedTitle = title || (contentOrUrl.slice(0, 35) + "...");
    } else if (type === "youtube") {
      sourceType = "YOUTUBE";
      sourceUrl = contentOrUrl;
      computedTitle = title || `YouTube: ${contentOrUrl}`;
    } else if (type === "url") {
      sourceType = "WEBSITE";
      sourceUrl = contentOrUrl;
      computedTitle = title || `Web: ${contentOrUrl}`;
    }

    const source = await prisma.source.create({
      data: {
        workspaceId,
        type: sourceType,
        title: computedTitle,
        content: sourceContent,
        url: sourceUrl,
        status: "PENDING",
      },
    });

    // Run extraction, chunking, and vector indexing pipeline directly
    try {
      await processSourceById(source.id);
    } catch (err) {
      console.error(`[MCP] Pipeline processing error for source ${source.id}:`, err);
    }

    const updated = await prisma.source.findUnique({
      where: { id: source.id },
      select: { id: true, status: true, title: true },
    });

    return {
      sourceId: source.id,
      status: updated?.status || "PROCESSING",
      title: updated?.title || computedTitle,
    };
  }

  async searchResearchSources(
    query: string,
    searchDepth: "basic" | "advanced" = "basic"
  ): Promise<ResearchSourceResult[]> {
    const { searchWeb } = await getModules();

    if (!searchWeb) {
      throw new Error("Web research search requires Tavily API key configuration.");
    }

    const response = await searchWeb(query);

    return (response.results || []).map((r: any) => ({
      title: r.title,
      url: r.url,
      snippet: r.content,
      score: r.score,
    }));
  }

  async generateSummary(
    workspaceId: string,
    sourceIds?: string[],
    focusPrompt?: string
  ): Promise<ArtifactResult> {
    const { prisma, gatherSourceContext, generateArtifactContent } =
      await getModules();

    const { text, sourceIds: usedIds } = await gatherSourceContext(
      workspaceId,
      sourceIds
    );

    const promptText = focusPrompt
      ? `${text}\n\n[USER FOCUS PROMPT]: ${focusPrompt}`
      : text;

    const content = await generateArtifactContent("SUMMARY", promptText);

    const artifact = await prisma.learningArtifact.create({
      data: {
        workspaceId,
        type: "SUMMARY",
        title: `Summary - ${new Date().toLocaleDateString()}`,
        content: content as any,
        sourceIds: usedIds,
        status: "READY",
      },
    });

    return {
      id: artifact.id,
      workspaceId,
      type: "SUMMARY",
      title: artifact.title,
      status: "READY",
      content,
      sourceIds: usedIds,
    };
  }

  async createFlashcards(
    workspaceId: string,
    count: number = 10,
    difficulty: "beginner" | "intermediate" | "advanced" = "intermediate"
  ): Promise<ArtifactResult> {
    const { prisma, gatherSourceContext, generateArtifactContent } =
      await getModules();

    const { text, sourceIds: usedIds } = await gatherSourceContext(workspaceId);

    const promptText = `${text}\n\nTarget count: ${count} flashcards. Difficulty level: ${difficulty}.`;

    const content = await generateArtifactContent("FLASHCARDS", promptText);

    const artifact = await prisma.learningArtifact.create({
      data: {
        workspaceId,
        type: "FLASHCARDS",
        title: `Flashcards (${difficulty}) - ${new Date().toLocaleDateString()}`,
        content: content as any,
        sourceIds: usedIds,
        status: "READY",
      },
    });

    return {
      id: artifact.id,
      workspaceId,
      type: "FLASHCARDS",
      title: artifact.title,
      status: "READY",
      content,
      sourceIds: usedIds,
    };
  }

  async generateQuiz(
    workspaceId: string,
    topic?: string,
    questionCount: number = 5
  ): Promise<ArtifactResult> {
    const { prisma, gatherSourceContext, generateArtifactContent } =
      await getModules();

    const { text, sourceIds: usedIds } = await gatherSourceContext(workspaceId);

    const promptText = topic
      ? `${text}\n\nFocus Topic: ${topic}\nTarget question count: ${questionCount}.`
      : `${text}\nTarget question count: ${questionCount}.`;

    const content = await generateArtifactContent("QUIZ", promptText);

    const artifact = await prisma.learningArtifact.create({
      data: {
        workspaceId,
        type: "QUIZ",
        title: topic ? `Quiz: ${topic}` : `Quiz - ${new Date().toLocaleDateString()}`,
        content: content as any,
        sourceIds: usedIds,
        status: "READY",
      },
    });

    return {
      id: artifact.id,
      workspaceId,
      type: "QUIZ",
      title: artifact.title,
      status: "READY",
      content,
      sourceIds: usedIds,
    };
  }

  async generateMindmap(workspaceId: string): Promise<ArtifactResult> {
    const { prisma, gatherSourceContext, generateArtifactContent } =
      await getModules();

    const { text, sourceIds: usedIds } = await gatherSourceContext(workspaceId);

    const content = await generateArtifactContent("MINDMAP", text);

    const artifact = await prisma.learningArtifact.create({
      data: {
        workspaceId,
        type: "MINDMAP",
        title: `Mind Map - ${new Date().toLocaleDateString()}`,
        content: content as any,
        sourceIds: usedIds,
        status: "READY",
      },
    });

    return {
      id: artifact.id,
      workspaceId,
      type: "MINDMAP",
      title: artifact.title,
      status: "READY",
      content,
      sourceIds: usedIds,
    };
  }

  async generateTakeaways(
    workspaceId: string,
    sourceIds?: string[]
  ): Promise<ArtifactResult> {
    const { prisma, gatherSourceContext, generateArtifactContent } =
      await getModules();

    const { text, sourceIds: usedIds } = await gatherSourceContext(
      workspaceId,
      sourceIds
    );

    const content = await generateArtifactContent("TAKEAWAYS", text);

    const artifact = await prisma.learningArtifact.create({
      data: {
        workspaceId,
        type: "TAKEAWAYS",
        title: `Key Takeaways - ${new Date().toLocaleDateString()}`,
        content: content as any,
        sourceIds: usedIds,
        status: "READY",
      },
    });

    return {
      id: artifact.id,
      workspaceId,
      type: "TAKEAWAYS",
      title: artifact.title,
      status: "READY",
      content,
      sourceIds: usedIds,
    };
  }

  async listArtifacts(workspaceId: string): Promise<ArtifactResult[]> {
    const { prisma } = await getModules();

    const artifacts = await prisma.learningArtifact.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    });

    return artifacts.map((a: any) => ({
      id: a.id,
      workspaceId: a.workspaceId,
      type: a.type,
      title: a.title,
      status: a.status,
      content: a.content,
      sourceIds: a.sourceIds,
    }));
  }
}
