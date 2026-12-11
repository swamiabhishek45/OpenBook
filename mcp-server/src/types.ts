export interface WorkspaceSummary {
  id: string;
  title: string;
  description: string | null;
  defaultModel: string;
  sourceCount: number;
  artifactCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceDetail extends WorkspaceSummary {
  sources: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    url: string | null;
    createdAt: string;
  }>;
  artifacts: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    createdAt: string;
  }>;
}

export interface DocumentSummary {
  id: string;
  workspaceId: string;
  title: string;
  type: string;
  status: string;
  url: string | null;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  content?: string | null;
  metadata?: Record<string, unknown> | null;
  chunks?: Array<{
    id: string;
    index: number;
    content: string;
    tokenCount: number | null;
    page?: number;
  }>;
}

export interface DocumentSearchResult {
  chunkId: string;
  chunkIndex: number;
  sourceId: string;
  sourceTitle: string;
  sourceType: string;
  page?: number;
  text: string;
  score: number;
}

export interface ResearchSourceResult {
  title: string;
  url: string;
  snippet: string;
  score?: number;
}

export interface ArtifactResult {
  id?: string;
  workspaceId: string;
  type: string;
  title: string;
  status: string;
  content: unknown;
  sourceIds: string[];
}
