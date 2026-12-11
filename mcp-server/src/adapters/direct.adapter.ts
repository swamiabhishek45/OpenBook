import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { config, serverRoot } from "../config.js";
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

// Direct mode runs OpenBook's own compiled server code (server/dist) in-process.
const serverDist = path.join(serverRoot, "dist");

function serverModule(relativePath: string): Promise<any> {
  const file = path.join(serverDist, relativePath);
  if (!fs.existsSync(file)) {
    throw new Error(
      `OpenBook server build not found at ${file}. Run "npm run build" in the server/ folder first.`
    );
  }
  return import(pathToFileURL(file).href);
}

type Modules = {
  prisma: any;
  retrieveWorkspaceCandidates: (workspaceId: string, query: string, k?: number) => Promise<any[]>;
  gatherSourceContext: (
    workspaceId: string,
    sourceIds?: string[]
  ) => Promise<{ text: string; sourceIds: string[] }>;
  generateArtifactContent: (type: string, sourceText: string) => Promise<unknown>;
  processSourceById: (sourceId: string) => Promise<unknown>;
  scrapeWebsite: (url: string) => Promise<{ title?: string; markdown: string; sourceUrl: string }>;
  fetchYoutubeTranscript: (
    url: string
  ) => Promise<{ title?: string; content: string; videoId: string }>;
  buildFaviconUrl: (url: string) => string | null;
  searchWeb: (query: string) => Promise<{ results: any[] }>;
};

let modulesPromise: Promise<Modules> | null = null;

function getModules(): Promise<Modules> {
  if (!modulesPromise) {
    modulesPromise = (async () => {
      if (!config.databaseUrl) {
        throw new Error(
          "DATABASE_URL is not set. Add it to mcp-server/.env or server/.env (or pass it in the MCP client config)."
        );
      }
      const [db, rag, artifact, runner, firecrawl, youtube, favicon, tavily] =
        await Promise.all([
          serverModule("lib/db.js"),
          serverModule("lib/rag/retrieve.js"),
          serverModule("services/artifact-generation.services.js"),
          serverModule("services/source-processing-runner.js"),
          serverModule("lib/sources/firecrawl.js"),
          serverModule("lib/sources/youtube.js"),
          serverModule("lib/sources/favicon.js"),
          serverModule("lib/sources/tavily.js"),
        ]);
      return {
        prisma: db.default,
        retrieveWorkspaceCandidates: rag.retrieveWorkspaceCandidates,
        gatherSourceContext: artifact.gatherSourceContext,
        generateArtifactContent: artifact.generateArtifactContent,
        processSourceById: runner.processSourceById,
        scrapeWebsite: firecrawl.scrapeWebsite,
        fetchYoutubeTranscript: youtube.fetchYoutubeTranscript,
        buildFaviconUrl: favicon.buildFaviconUrl,
        searchWeb: tavily.searchWeb,
      };
    })();
    // Allow a retry after a failed load (e.g. server not built yet).
    modulesPromise.catch(() => {
      modulesPromise = null;
    });
  }
  return modulesPromise;
}

/** Prisma filter that limits workspaces to OPENBOOK_USER_ID when it is set. */
function ownerFilter() {
  return config.userId ? { userId: config.userId } : {};
}

/** Throws unless the workspace exists (and belongs to OPENBOOK_USER_ID, when set). */
async function assertWorkspace(prisma: any, workspaceId: string) {
  const workspace = await prisma.workspace.findFirst({
    where: { id: workspaceId, ...ownerFilter() },
    select: { id: true },
  });
  if (!workspace) {
    throw new Error(`Workspace with ID ${workspaceId} not found.`);
  }
}

export class DirectAdapter implements OpenBookAdapter {
  async listWorkspaces(): Promise<WorkspaceSummary[]> {
    const { prisma } = await getModules();

    const workspaces = await prisma.workspace.findMany({
      where: ownerFilter(),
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

    const workspace = await prisma.workspace.findFirst({
      where: { id: workspaceId, ...ownerFilter() },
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
    await assertWorkspace(prisma, workspaceId);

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
    includeFullContent: boolean = true,
    workspaceId?: string
  ): Promise<DocumentDetail> {
    const { prisma } = await getModules();

    const source = await prisma.source.findFirst({
      where: {
        id: sourceId,
        ...(workspaceId ? { workspaceId } : {}),
        workspace: ownerFilter(),
      },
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
      await assertWorkspace(prisma, workspaceId);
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

    // No workspace given: plain case-insensitive keyword match across all
    // (owned) workspaces. Semantic search needs a workspace's vector namespace.
    const chunks = await prisma.sourceChunk.findMany({
      where: {
        content: {
          contains: query,
          mode: "insensitive",
        },
        source: { workspace: ownerFilter() },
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
  ): Promise<{ sourceId: string; status: string; title: string; error?: string }> {
    const m = await getModules();
    const { prisma } = m;
    await assertWorkspace(prisma, workspaceId);

    // Fetch the text up front, as the server's import routes do: the processing
    // pipeline only chunks and embeds `content`, it does not download URLs.
    let data: {
      type: "TEXT" | "WEBSITE" | "YOUTUBE";
      title: string;
      content: string;
      url: string | null;
      metadata?: Record<string, unknown>;
    };

    if (type === "url") {
      const scraped = await m.scrapeWebsite(contentOrUrl);
      const faviconUrl = m.buildFaviconUrl(scraped.sourceUrl);
      data = {
        type: "WEBSITE",
        title: title || scraped.title || contentOrUrl,
        content: scraped.markdown,
        url: scraped.sourceUrl,
        metadata: {
          importedFrom: scraped.sourceUrl,
          ...(faviconUrl ? { faviconUrl } : {}),
        },
      };
    } else if (type === "youtube") {
      const transcript = await m.fetchYoutubeTranscript(contentOrUrl);
      data = {
        type: "YOUTUBE",
        title: title?.trim() || transcript.title || `YouTube: ${transcript.videoId}`,
        content: transcript.content,
        url: contentOrUrl,
        metadata: { videoId: transcript.videoId, videoTitle: transcript.title },
      };
    } else {
      const firstLine = contentOrUrl.trim().split("\n")[0].slice(0, 80);
      data = {
        type: "TEXT",
        title: title?.trim() || firstLine || "Untitled note",
        content: contentOrUrl,
        url: null,
      };
    }

    const source = await prisma.source.create({
      data: { workspaceId, status: "PENDING", ...data },
    });

    // Extract → chunk → embed, synchronously, so the source is searchable on return.
    let error: string | undefined;
    try {
      await m.processSourceById(source.id);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
      console.error(`[MCP] Processing failed for source ${source.id}:`, err);
    }

    const updated = await prisma.source.findUnique({
      where: { id: source.id },
      select: { status: true, title: true },
    });

    return {
      sourceId: source.id,
      status: updated?.status || "PENDING",
      title: updated?.title || data.title,
      ...(error ? { error } : {}),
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
    await assertWorkspace(prisma, workspaceId);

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
    await assertWorkspace(prisma, workspaceId);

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
    await assertWorkspace(prisma, workspaceId);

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
    await assertWorkspace(prisma, workspaceId);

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
    await assertWorkspace(prisma, workspaceId);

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
    await assertWorkspace(prisma, workspaceId);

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
