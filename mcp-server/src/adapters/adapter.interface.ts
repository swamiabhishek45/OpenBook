import type {
  WorkspaceSummary,
  WorkspaceDetail,
  DocumentSummary,
  DocumentDetail,
  DocumentSearchResult,
  ResearchSourceResult,
  ArtifactResult,
} from "../types.js";

export interface OpenBookAdapter {
  listWorkspaces(): Promise<WorkspaceSummary[]>;
  getWorkspace(workspaceId: string): Promise<WorkspaceDetail>;
  listDocuments(workspaceId: string): Promise<DocumentSummary[]>;
  getDocument(
    sourceId: string,
    includeFullContent?: boolean,
    workspaceId?: string
  ): Promise<DocumentDetail>;
  searchDocuments(
    query: string,
    workspaceId?: string,
    limit?: number
  ): Promise<DocumentSearchResult[]>;
  addDocumentSource(
    workspaceId: string,
    type: "url" | "text" | "youtube",
    contentOrUrl: string,
    title?: string
  ): Promise<{ sourceId: string; status: string; title: string; error?: string }>;
  searchResearchSources(
    query: string,
    searchDepth?: "basic" | "advanced"
  ): Promise<ResearchSourceResult[]>;
  generateSummary(
    workspaceId: string,
    sourceIds?: string[],
    focusPrompt?: string
  ): Promise<ArtifactResult>;
  createFlashcards(
    workspaceId: string,
    count?: number,
    difficulty?: "beginner" | "intermediate" | "advanced"
  ): Promise<ArtifactResult>;
  generateQuiz(
    workspaceId: string,
    topic?: string,
    questionCount?: number
  ): Promise<ArtifactResult>;
  generateMindmap(workspaceId: string): Promise<ArtifactResult>;
  generateTakeaways(
    workspaceId: string,
    sourceIds?: string[]
  ): Promise<ArtifactResult>;
  listArtifacts(workspaceId: string): Promise<ArtifactResult[]>;
}
