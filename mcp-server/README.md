# OpenBook MCP server

Exposes an OpenBook research notebook to MCP clients (Claude Desktop, Claude Code, Cursor, ...) over stdio.

## Tools

| Tool | What it does |
|---|---|
| `list_workspaces` | Workspaces with source/artifact counts |
| `get_workspace` | One workspace with its sources and artifacts |
| `list_documents` | Sources in a workspace, with status and chunk count |
| `get_document` | A source's metadata, full text and chunks |
| `search_documents` | Semantic (vector) search within a workspace; keyword search across all workspaces if no `workspaceId` |
| `add_document_source` | Add a web page, YouTube video or text note; it is extracted, chunked and embedded before the call returns |
| `search_research_sources` | Live web search (Tavily) |
| `generate_summary`, `generate_takeaways`, `generate_quiz`, `create_flashcards`, `generate_mindmap` | Generate a learning artifact from a workspace's READY sources and save it |
| `list_artifacts` | Artifacts generated in a workspace, with content |

## Modes

**direct** (default): imports OpenBook's compiled server code (`../server/dist`) and talks to the database, Pinecone and OpenAI itself. Every tool works. Needs the server built and its `.env` filled in.

**api**: calls a running OpenBook server over HTTP as a signed-in user, so normal auth, plan limits and credits apply. Limitations: `search_documents` and `search_research_sources` are unavailable (the server has no endpoints for them), and artifact options such as `focusPrompt`, `count`, `difficulty` and `topic` are ignored.

## Setup

```bash
# 1. Build the OpenBook server (direct mode loads server/dist)
cd server && npm install && npm run build

# 2. Build the MCP server
cd ../mcp-server && npm install && npm run build

# 3. Optional: configure (otherwise ../server/.env is used)
cp .env.example .env
```

Set `OPENBOOK_USER_ID` in direct mode. Without it, the tools can read and write every user's workspaces in the database.

## Connect a client

Claude Code:

```bash
claude mcp add openbook -e OPENBOOK_USER_ID=<your-user-id> -- node /absolute/path/to/openbook/mcp-server/dist/index.js
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "openbook": {
      "command": "node",
      "args": ["C:/absolute/path/to/openbook/mcp-server/dist/index.js"],
      "env": { "OPENBOOK_USER_ID": "<your-user-id>" }
    }
  }
}
```

Try it interactively with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## Development

```bash
npm run dev        # run from source with tsx
npm run typecheck
```

Logs go to stderr. stdout is reserved for the MCP protocol, and `src/stdio-guard.ts` reroutes `console.log` so that server modules can't corrupt it.
