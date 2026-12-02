import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { z } from "zod";
import * as core from "./core.mjs";

// A fresh protocol handler captures only the user authenticated for this request.
// The HTTP server below is shared by all users; no login sessions are stored.
function createMcpServer(username) {
  const server = new McpServer({ name: "microblog", version: "1.0.0" });

  // Tool handlers receive the authenticated user, never a username from tool arguments.
  function tool(name, description, inputSchema, execute) {
    server.registerTool(name, { description, inputSchema }, async (args) => {
      try {
        const result = await execute(username, args);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      } catch (error) {
        if (!error.status) console.error(error);
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: error.status ? error.message : "internal server error",
            },
          ],
        };
      }
    });
  }

  tool(
    "get_messages",
    "List messages, oldest first within each page.",
    {
      page: z.number().int().nonnegative().optional(),
      limit: z.number().int().min(5).optional(),
    },
    (username, { page, limit }) => core.getMessages(page, limit),
  );

  tool(
    "add_message",
    "Post a message as the token's owner.",
    {
      content: z.string().min(1),
    },
    (username, { content }) => core.addMessage(username, content),
  );

  tool(
    "vote_message",
    "Upvote or downvote a message.",
    {
      id: z.string().min(1),
      action: z.enum(["upvote", "downvote"]),
    },
    (username, { id, action }) => core.voteMessage(username, id, action),
  );

  tool(
    "delete_message",
    "Delete one of your own messages.",
    {
      id: z.string().min(1),
    },
    (username, { id }) => core.deleteMessage(username, id),
  );

  tool(
    "get_tokens",
    "List your tokens without revealing their secrets.",
    {},
    (username) => core.getTokens(username),
  );

  tool(
    "create_token",
    "Create a token. Its secret is returned only once.",
    {
      name: z.string().min(1).optional(),
      days: z.number().int().positive().optional(),
    },
    (username, { name, days }) => core.createToken(username, name, days),
  );

  tool(
    "revoke_token",
    "Revoke one of your tokens.",
    {
      id: z.string().min(1),
    },
    (username, { id }) => core.revokeToken(username, id),
  );

  return server;
}

const host = process.env.MCP_HOST || "127.0.0.1";
const app = createMcpExpressApp({ host });

// Authenticate every HTTP request, including tool discovery and initialization.
app.use("/mcp", async (req, res, next) => {
  try {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || "")?.[1];
    res.locals.username = await core.authenticateToken(token);
    next();
  } catch (error) {
    if (error.status !== 401) return next(error);
    res.setHeader("WWW-Authenticate", 'Bearer realm="microblog"');
    res.status(401).json({ error: "access denied" });
  }
});

app.post("/mcp", async (req, res, next) => {
  const mcp = createMcpServer(res.locals.username);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    mcp.close().catch(console.error);
  });
  try {
    await mcp.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    next(error);
  }
});

// This stateless server has no persistent event stream or sessions to delete.
app.all("/mcp", (req, res) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({ error: "method not allowed" });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(error.status || 500).json({ error: "request failed" });
});

export const server = app.listen(
  Number(process.env.MCP_PORT || 3001),
  host,
  () => {
    console.log(`MCP server on http://${host}:${server.address().port}/mcp`);
  },
);
