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

/**
 * Talks to a running OpenBook server over HTTP, as a signed-in user.
 *
 * Authentication uses the user's Better Auth session: set OPENBOOK_SESSION_COOKIE
 * to the Cookie header of a signed-in browser request (or OPENBOOK_API_KEY to a
 * session token if the server enables Better Auth's bearer plugin).
 *
 * The server's routes return bare JSON objects/arrays, and artifact generation
 * is asynchronous there: created artifacts come back PENDING and are polled
 * until they finish.
 */
export class ApiAdapter implements OpenBookAdapter {
  private baseUrl = config.apiUrl.replace(/\/$/, "");

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers || {});
    headers.set("Content-Type", "application/json");
    if (config.sessionCookie) headers.set("Cookie", config.sessionCookie);
    if (config.apiKey) headers.set("Authorization", `Bearer ${config.apiKey}`);

    const res = await fetch(`${this.baseUrl}${endpoint}`, { ...options, headers });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const hint =
        res.status === 401
          ? " (set OPENBOOK_SESSION_COOKIE to a signed-in session cookie)"
          : "";
      throw new Error(
        `OpenBook API ${options.method || "GET"} ${endpoint} failed (${res.status})${hint}: ${body}`
      );
    }
    return res.json() as Promise<T>;
  }

  async listWorkspaces(): Promise<WorkspaceSummary[]> {
    const workspaces = await this.request<any[]>("/api/workspaces");
    return workspaces.map((w) => ({
      id: w.id,
      title: w.title,
      description: w.description ?? null,
      defaultModel: w.defaultModel,
      sourceCount: w._count?.sources ?? w.sourceCount ?? w.sources?.length ?? 0,
      artifactCount: w._count?.artifacts ?? w.artifactCount ?? w.artifacts?.length ?? 0,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
    }));
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceDetail> {
    const [w, sources, artifacts] = await Promise.all([
      this.request<any>(`/api/workspaces/${workspaceId}`),
      this.request<any[]>(`/api/workspaces/${workspaceId}/sources`),
      this.request<any[]>(`/api/workspaces/${workspaceId}/artifacts`),
    ]);
    return {
      id: w.id,
      title: w.title,
      description: w.description ?? null,
      defaultModel: w.defaultModel,
      sourceCount: sources.length,
      artifactCount: artifacts.length,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
      sources: sources.map((s) => ({
        id: s.id,
        title: s.title,
        type: s.type,
        status: s.status,
        url: s.url ?? null,
        createdAt: s.createdAt,
      })),
      artifacts: artifacts.map((a) => ({
        id: a.id,
        title: a.title,
        type: a.type,
        status: a.status,
        createdAt: a.createdAt,
      })),
    };
  }

  async listDocuments(workspaceId: string): Promise<DocumentSummary[]> {
    const sources = await this.request<any[]>(`/api/workspaces/${workspaceId}/sources`);
    return sources.map((s) => ({
      id: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      type: s.type,
      status: s.status,
      url: s.url ?? null,
      chunkCount: s._count?.chunks ?? s.chunkCount ?? 0,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
  }

  /** Sources are only routable under their workspace, so find it if not given. */
  private async findSourceWorkspace(sourceId: string): Promise<string> {
    for (const w of await this.listWorkspaces()) {
      const sources = await this.request<any[]>(`/api/workspaces/${w.id}/sources`);
      if (sources.some((s) => s.id === sourceId)) return w.id;
    }
    throw new Error(`Document / Source with ID ${sourceId} not found.`);
  }

  async getDocument(
    sourceId: string,
    includeFullContent: boolean = true,
    workspaceId?: string
  ): Promise<DocumentDetail> {
    const wsId = workspaceId || (await this.findSourceWorkspace(sourceId));
    const base = `/api/workspaces/${wsId}/sources/${sourceId}`;
    const [s, chunksRes] = await Promise.all([
      this.request<any>(base),
      this.request<any>(`${base}/chunks`).catch(() => []),
    ]);
    const chunks: any[] = Array.isArray(chunksRes) ? chunksRes : chunksRes?.chunks ?? [];
    return {
      id: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      type: s.type,
      status: s.status,
      url: s.url ?? null,
      content: includeFullContent ? s.content : undefined,
      metadata: s.metadata ?? null,
      chunkCount: chunks.length,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      chunks: chunks.map((c) => ({
        id: c.id,
        index: c.index,
        content: c.content,
        tokenCount: c.tokenCount ?? null,
        page: c.metadata?.page,
      })),
    };
  }

  async searchDocuments(): Promise<DocumentSearchResult[]> {
    throw new Error(
      "search_documents is not available in API mode: the OpenBook server has no search endpoint. " +
        "Use direct mode (OPENBOOK_MODE=direct) for semantic search."
    );
  }

  async addDocumentSource(
    workspaceId: string,
    type: "url" | "text" | "youtube",
    contentOrUrl: string,
    title?: string
  ): Promise<{ sourceId: string; status: string; title: string }> {
    const base = `/api/workspaces/${workspaceId}/sources`;
    const [endpoint, body] =
      type === "text"
        ? [
            base,
            {
              type: "TEXT",
              title: title?.trim() || contentOrUrl.trim().split("\n")[0].slice(0, 80) || "Note",
              content: contentOrUrl,
            },
          ]
        : [
            `${base}/import/${type === "url" ? "website" : "youtube"}`,
            { url: contentOrUrl, ...(title ? { title } : {}) },
          ];

    const source = await this.request<any>(endpoint, {
      method: "POST",
      body: JSON.stringify(body),
    });
    // The server processes the source in the background; status starts PENDING.
    return { sourceId: source.id, status: source.status, title: source.title };
  }

  async searchResearchSources(): Promise<ResearchSourceResult[]> {
    throw new Error(
      "search_research_sources is not available in API mode: the OpenBook server has no web search endpoint. " +
        "Use direct mode (OPENBOOK_MODE=direct) with TAVILY_API_KEY set."
    );
  }

  /** Creates an artifact and waits (up to ~3 min) for background generation. */
  private async createArtifact(
    workspaceId: string,
    type: string,
    sourceIds?: string[]
  ): Promise<ArtifactResult> {
    const base = `/api/workspaces/${workspaceId}/artifacts`;
    let artifact = await this.request<any>(base, {
      method: "POST",
      body: JSON.stringify({ type, ...(sourceIds?.length ? { sourceIds } : {}) }),
    });

    const deadline = Date.now() + 180_000;
    while (
      (artifact.status === "PENDING" || artifact.status === "PROCESSING") &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 3000));
      artifact = await this.request<any>(`${base}/${artifact.id}`);
    }
    return toArtifact(artifact);
  }

  // The HTTP API accepts only { type, title, sourceIds }: focus prompts, card
  // counts, difficulty and quiz topics are direct-mode features.
  generateSummary(workspaceId: string, sourceIds?: string[]) {
    return this.createArtifact(workspaceId, "SUMMARY", sourceIds);
  }

  createFlashcards(workspaceId: string) {
    return this.createArtifact(workspaceId, "FLASHCARDS");
  }

  generateQuiz(workspaceId: string) {
    return this.createArtifact(workspaceId, "QUIZ");
  }

  generateMindmap(workspaceId: string) {
    return this.createArtifact(workspaceId, "MINDMAP");
  }

  generateTakeaways(workspaceId: string, sourceIds?: string[]) {
    return this.createArtifact(workspaceId, "TAKEAWAYS", sourceIds);
  }

  async listArtifacts(workspaceId: string): Promise<ArtifactResult[]> {
    const artifacts = await this.request<any[]>(`/api/workspaces/${workspaceId}/artifacts`);
    return artifacts.map(toArtifact);
  }
}

function toArtifact(a: any): ArtifactResult {
  return {
    id: a.id,
    workspaceId: a.workspaceId,
    type: a.type,
    title: a.title,
    status: a.status,
    content: a.content ?? null,
    sourceIds: a.sourceIds ?? [],
  };
}
