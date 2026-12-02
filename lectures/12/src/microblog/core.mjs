import { randomBytes, randomUUID, createHash } from "node:crypto";
import { hash, compare } from "bcrypt";
import { db } from "./db.mjs";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function requireText(value, name) {
  if (typeof value !== "string" || !value.trim())
    fail(400, `${name} is missing`);
}

function requireUser(username) {
  if (!username) fail(401, "access denied");
}

export async function signup(username, password) {
  requireText(username, "username");
  requireText(password, "password");
  const passwordHash = await hash(password, 10);
  // The primary key handles duplicate signups even across processes.
  const result = db
    .prepare(
      `
    INSERT INTO users (_id, hash) VALUES (?, ?) ON CONFLICT (_id) DO NOTHING
  `,
    )
    .run(username, passwordHash);
  if (!result.changes) fail(409, `username ${username} already exists`);
  return username;
}

export async function signin(username, password) {
  requireText(username, "username");
  requireText(password, "password");
  const user = db.prepare("SELECT * FROM users WHERE _id = ?").get(username);
  if (!user || !(await compare(password, user.hash)))
    fail(401, "access denied");
  return username;
}

export async function getMessages(page = 0, limit = 5) {
  page = Number(page);
  limit = Math.max(5, Number(limit));
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(page * limit)
  ) {
    fail(400, "invalid pagination");
  }
  return db
    .prepare(
      `
    SELECT * FROM messages ORDER BY createdAt DESC, _id DESC LIMIT ? OFFSET ?
  `,
    )
    .all(limit, page * limit)
    .reverse();
}

export async function addMessage(username, content) {
  requireUser(username);
  requireText(content, "content");
  const now = new Date().toISOString();
  return db
    .prepare(
      `
    INSERT INTO messages (_id, username, content, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?) RETURNING *
  `,
    )
    .get(randomUUID(), username, content, now, now);
}

export async function voteMessage(username, id, action) {
  requireUser(username);
  requireText(id, "id");
  if (!["upvote", "downvote"].includes(action))
    fail(400, `unknown action ${action}`);
  const message = db
    .prepare(
      `
    UPDATE messages SET ${action} = ${action} + 1, updatedAt = ? WHERE _id = ? RETURNING *
  `,
    )
    .get(new Date().toISOString(), id);
  if (!message) fail(404, `Message id #${id} does not exist`);
  return message;
}

export async function deleteMessage(username, id) {
  requireUser(username);
  requireText(id, "id");
  const message = db
    .prepare(
      `
    DELETE FROM messages WHERE _id = ? AND username = ? RETURNING *
  `,
    )
    .get(id, username);
  if (message) return message;
  if (db.prepare("SELECT _id FROM messages WHERE _id = ?").get(id))
    fail(403, "forbidden");
  fail(404, `Message id #${id} does not exist`);
}

const digest = (token) => createHash("sha256").update(token).digest("hex");
const publicToken = ({ _id, name, createdAt, expiresAt, revoked }) => ({
  id: _id,
  name,
  createdAt,
  expiresAt,
  revoked: Boolean(revoked),
});

export async function authenticateToken(token) {
  if (typeof token !== "string" || !token) fail(401, "access denied");
  const record = db
    .prepare(
      `
    SELECT username FROM tokens WHERE hash = ? AND revoked = 0 AND expiresAt > ?
  `,
    )
    .get(digest(token), Date.now());
  if (!record) fail(401, "access denied");
  return record.username;
}

export async function getTokens(username) {
  requireUser(username);
  return db
    .prepare(
      `
    SELECT _id, name, createdAt, expiresAt, revoked FROM tokens
    WHERE username = ? ORDER BY createdAt DESC, _id DESC
  `,
    )
    .all(username)
    .map(publicToken);
}

export async function createToken(username, name = "default", days = 90) {
  requireUser(username);
  requireText(name, "name");
  days = Number(days);
  const expiresAt = Date.now() + days * 86400000;
  if (
    !Number.isSafeInteger(days) ||
    days <= 0 ||
    !Number.isSafeInteger(expiresAt)
  ) {
    fail(400, "days must be a positive integer");
  }
  const token = `mb_${randomBytes(32).toString("hex")}`;
  const now = new Date().toISOString();
  const record = db
    .prepare(
      `
    INSERT INTO tokens (_id, username, hash, name, expiresAt, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *
  `,
    )
    .get(randomUUID(), username, digest(token), name, expiresAt, now, now);
  // Only return the secret when it is first created; store its hash.
  return { ...publicToken(record), token };
}

export async function revokeToken(username, id) {
  requireUser(username);
  requireText(id, "id");
  db.prepare(
    `
    UPDATE tokens SET revoked = 1, updatedAt = ? WHERE _id = ? AND username = ?
  `,
  ).run(new Date().toISOString(), id, username);
  return id;
}
