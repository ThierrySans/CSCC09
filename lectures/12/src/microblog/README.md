# Agentic AI

## REST server

```sh
npm install
npm start
```
## MCP Server

```sh
npm run mcp
```

List the functions

```
curl -X POST http://127.0.0.1:3001/mcp \
  -H "Authorization: Bearer mb_6c01803f963e31fb442ff7709b1fe802d3a15c541c046103d2145b25c8a27526" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq
```

Call the function `get_messages`

```
curl -s http://127.0.0.1:3001/mcp \
  -H "Authorization: Bearer mb_6c01803f963e31fb442ff7709b1fe802d3a15c541c046103d2145b25c8a27526" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_messages","arguments":{}}}' | jq
```

## Configure AI Agent

```sh
mkdir -p .agents
cp -i mcp_config.json .agents/mcp_config.json
```

Edit `.agents/mcp_config.json` and replace `YOUR_MICROBLOG_TOKEN` with the complete
token copied from the app:

```json
{
  "mcpServers": {
    "microblog": {
      "serverUrl": "http://127.0.0.1:3001/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MICROBLOG_TOKEN"
      }
    }
  }
}
```

## Run the AI Agent

```sh
agy
```

Check that the MCP server is connected:

```
\mcp
```

## Prompts

> Use the microblog MCP tools for these requests. 

**Read the latest messages**

> Show the latest five Microblog messages, including their IDs, authors, content, and vote counts.

**Read an older page**:

> Fetch page 1 with a limit of 5 and show those messages. Page 0 is the latest page.

**Post a message**:

> Post this exact message to Microblog: "Hello from Antigravity! I am testing MCP." Show the message ID returned by the tool.

**Upvote a message**:

> Upvote the message with ID MESSAGE_ID once, then show its updated vote counts.

**Downvote a message**:

> Downvote the message with ID MESSAGE_ID once, then show its updated vote counts.

Replace `MESSAGE_ID` with an actual ID.
Each vote call adds one vote; it does not toggle or undo a previous vote.

**Delete one of your messages**:

> Delete my message with ID MESSAGE_ID. Show which message was deleted.
