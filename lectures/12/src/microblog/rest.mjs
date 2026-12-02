import path from "node:path";
import { createServer } from "node:http";
import express from "express";
import session from "express-session";
import { serialize } from "cookie";
import * as core from "./core.mjs";

export const app = express();
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "please change this secret",
    resave: false,
    saveUninitialized: false,
  }),
);

function usernameCookie(res, username = "") {
  res.append(
    "Set-Cookie",
    serialize("username", username, {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    }),
  );
}

app.use((req, res, next) => {
  usernameCookie(res, req.session.username);
  next();
});

function isAuthenticated(req, res, next) {
  if (!req.session.username) return res.status(401).send("access denied");
  next();
}

app.put("/signup/", async (req, res) => {
  res.json(await core.signup(req.body?.username, req.body?.password));
});

app.post("/signin/", async (req, res) => {
  const username = await core.signin(req.body?.username, req.body?.password);
  req.session.username = username;
  usernameCookie(res, username);
  res.json(username);
});

app.get("/signout/", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    usernameCookie(res);
    res.redirect("/");
  });
});

app.get("/api/messages/", async (req, res) => {
  res.json(await core.getMessages(req.query.page, req.query.limit));
});

app.post("/api/messages/", isAuthenticated, async (req, res) => {
  res.json(await core.addMessage(req.session.username, req.body?.content));
});

app.patch("/api/messages/:id/", isAuthenticated, async (req, res) => {
  res.json(
    await core.voteMessage(
      req.session.username,
      req.params.id,
      req.body?.action,
    ),
  );
});

app.delete("/api/messages/:id/", isAuthenticated, async (req, res) => {
  res.json(await core.deleteMessage(req.session.username, req.params.id));
});

app.get("/api/tokens/", isAuthenticated, async (req, res) => {
  res.json(await core.getTokens(req.session.username));
});

app.post("/api/tokens/", isAuthenticated, async (req, res) => {
  res.json(
    await core.createToken(
      req.session.username,
      req.body?.name,
      req.body?.days,
    ),
  );
});

app.delete("/api/tokens/:id/", isAuthenticated, async (req, res) => {
  res.json(await core.revokeToken(req.session.username, req.params.id));
});

app.use(express.static(path.resolve("static")));

app.use((error, req, res, next) => {
  if (error.status) return res.status(error.status).send(error.message);
  console.error(error);
  res.status(500).send("internal server error");
});

export const server = createServer(app).listen(process.env.PORT || 3000, () => {
  console.log(`HTTP server on http://localhost:${server.address().port}`);
});
