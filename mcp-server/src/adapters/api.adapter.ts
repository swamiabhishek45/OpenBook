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

export class ApiAdapter implements OpenBookAdapter {
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = config.apiUrl.replace(/\/$/, "");
    this.apiKey = config.apiKey;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = new Headers(options.headers || {});
    headers.set("Content-Type", "application/json");
    if (this.apiKey) {
      headers.set("Authorization", `Bearer ${this.apiKey}`);
    }

    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(
        `OpenBook API request to ${endpoint} failed (${res.status} ${res.statusText}): ${errBody}`
      );
    }
    return res.json() as Promise<T>;
  }

  async listWorkspaces(): Promise<WorkspaceSummary[]> {
    const data = await this.request<{ workspaces: any[] }>("/api/workspaces");
    return (data.workspaces || []).map((w: any) => ({
      id: w.id,
      title: w.title,
      description: w.description,
      defaultModel: w.defaultModel,
      sourceCount: w.sourceCount ?? w.sources?.length ?? 0,
      artifactCount: w.artifactCount ?? w.artifacts?.length ?? 0,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
    }));
  }

  async getWorkspace(workspaceId: string): Promise<WorkspaceDetail> {
    const data = await this.request<{ workspace: any }>(`/api/workspaces/${workspaceId}`);
    const w = data.workspace;
    return {
      id: w.id,
      title: w.title,
      description: w.description,
      defaultModel: w.defaultModel,
      sourceCount: w.sources?.length ?? 0,
      artifactCount: w.artifacts?.length ?? 0,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
      sources: (w.sources || []).map((s: any) => ({
        id: s.id,
        title: s.title,
        type: s.type,
        status: s.status,
        url: s.url,
        createdAt: s.createdAt,
      })),
      artifacts: (w.artifacts || []).map((a: any) => ({
        id: a.id,
        title: a.title,
        type: a.type,
        status: a.status,
        createdAt: a.createdAt,
      })),
    };
  }

  async listDocuments(workspaceId: string): Promise<DocumentSummary[]> {
    const data = await this.request<{ sources: any[] }>(
      `/api/workspaces/${workspaceId}/sources`
    );
    return (data.sources || []).map((s: any) => ({
      id: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      type: s.type,
      status: s.status,
      url: s.url,
      chunkCount: s._count?.chunks ?? s.chunks?.length ?? 0,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
  }

  async getDocument(
    sourceId: string,
    includeFullContent: boolean = true
  ): Promise<DocumentDetail> {
    const data = await this.request<{ source: any }>(
      `/api/sources/${sourceId}`
    ).catch(async () => {
      // Fallback workspace route if top-level source route doesn't exist
      return this.request<{ source: any }>(`/api/workspaces/current/sources/${sourceId}`);
    });

    const s = data.source;
    return {
      id: s.id,
      workspaceId: s.workspaceId,
      title: s.title,
      type: s.type,
      status: s.status,
      url: s.url,
      content: includeFullContent ? s.content : undefined,
      metadata: s.metadata,
      chunkCount: s._count?.chunks ?? s.chunks?.length ?? 0,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      chunks: s.chunks,
    };
  }

  async searchDocuments(
    query: string,
    workspaceId?: string,
    limit: number = 8
  ): Promise<DocumentSearchResult[]> {
    const endpoint = workspaceId
      ? `/api/workspaces/${workspaceId}/search`
      : `/api/search`;

    const data = await this.request<{ results: any[] }>(endpoint, {
      method: "POST",
      body: JSON.stringify({ query, limit }),
    }).catch(async () => {
      // Fallback to chat context retrieval
      return { results: [] };
    });

    return data.results || [];
  }

  async addDocumentSource(
    workspaceId: string,
    type: "url" | "text" | "youtube",
    contentOrUrl: string,
    title?: string
  ): Promise<{ sourceId: string; status: string; title: string }> {
    let endpoint = `/api/workspaces/${workspaceId}/sources`;
    let body: any = {};

    if (type === "text") {
      body = { title: title || "Note", content: contentOrUrl, type: "TEXT" };
    } else if (type === "url") {
      endpoint = `/api/workspaces/${workspaceId}/sources/import/website`;
      body = { url: contentOrUrl };
    } else if (type === "youtube") {
      endpoint = `/api/workspaces/${workspaceId}/sources/import/youtube`;
      body = { url: contentOrUrl };
    }

    const data = await this.request<{ source: any }>(endpoint, {
      method: "POST",
      body: JSON.stringify(body),
    });

    return {
      sourceId: data.source.id,
      status: data.source.status,
      title: data.source.title,
    };
  }

  async searchResearchSources(
    query: string,
    searchDepth: "basic" | "advanced" = "basic"
  ): Promise<ResearchSourceResult[]> {
    const data = await this.request<{ results: any[] }>(
      "/api/research/search",
      {
        method: "POST",
        body: JSON.stringify({ query, searchDepth }),
      }
    );
    return data.results || [];
  }

  async generateSummary(
    workspaceId: string,
    sourceIds?: string[],
    focusPrompt?: string
  ): Promise<ArtifactResult> {
    const data = await this.request<{ artifact: any }>(
      `/api/workspaces/${workspaceId}/artifacts`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "SUMMARY",
          sourceIds,
          prompt: focusPrompt,
        }),
      }
    );
    return data.artifact;
  }

  async createFlashcards(
    workspaceId: string,
    count: number = 10,
    difficulty: "beginner" | "intermediate" | "advanced" = "intermediate"
  ): Promise<ArtifactResult> {
    const data = await this.request<{ artifact: any }>(
      `/api/workspaces/${workspaceId}/artifacts`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "FLASHCARDS",
          count,
          difficulty,
        }),
      }
    );
    return data.artifact;
  }

  async generateQuiz(
    workspaceId: string,
    topic?: string,
    questionCount: number = 5
  ): Promise<ArtifactResult> {
    const data = await this.request<{ artifact: any }>(
      `/api/workspaces/${workspaceId}/artifacts`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "QUIZ",
          topic,
          questionCount,
        }),
      }
    );
    return data.artifact;
  }

  async generateMindmap(workspaceId: string): Promise<ArtifactResult> {
    const data = await this.request<{ artifact: any }>(
      `/api/workspaces/${workspaceId}/artifacts`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "MINDMAP",
        }),
      }
    );
    return data.artifact;
  }

  async generateTakeaways(
    workspaceId: string,
    sourceIds?: string[]
  ): Promise<ArtifactResult> {
    const data = await this.request<{ artifact: any }>(
      `/api/workspaces/${workspaceId}/artifacts`,
      {
        method: "POST",
        body: JSON.stringify({
          type: "TAKEAWAYS",
          sourceIds,
        }),
      }
    );
    return data.artifact;
  }

  async listArtifacts(workspaceId: string): Promise<ArtifactResult[]> {
    const data = await this.request<{ artifacts: any[] }>(
      `/api/workspaces/${workspaceId}/artifacts`
    );
    return data.artifacts || [];
  }
}
