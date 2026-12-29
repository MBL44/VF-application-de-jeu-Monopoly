// Pont MongoDB-over-HTTP pour les déploiements sans sockets TCP/TLS
// (Cloudflare Workers). Déployé sur Netlify (runtime Node 20), ce point
// d'entrée exécute un sous-ensemble verrouillé des opérations du pilote
// MongoDB et sérialise les documents en JSON (EJSON minimal : Date ⇄ {"$date"}).
//
// Sécurité : secret partagé (BRIDGE_SECRET), collections et méthodes en
// liste blanche, aucune requête arbitraire ni code dynamiquement évalué.
// Limiteur de débit : max AUTH_MAX_ATTEMPTS échecs d'authentification par
// fenêtre de AUTH_WINDOW_MS ms, par IP cliente.

import { timingSafeEqual } from "node:crypto";

const ALLOWED_COLLECTIONS = new Set(["rooms", "sessions"]);
const ALLOWED_METHODS = new Set(["find", "findOne", "insertOne", "updateOne", "deleteOne"]);
const ALLOWED_OPTION_KEYS = new Set(["projection", "upsert", "arrayFilters"]);

const MIN_SECRET_LENGTH = 32; // long aléatoire requis pour éviter le bruteforce hors-ligne
const AUTH_MAX_ATTEMPTS = 10; // échecs d'auth autorisés par fenêtre
const AUTH_WINDOW_MS = 60_000; // 1 minute

// Map<ip, { count: number, resetAt: number }> — en mémoire, suffisant pour
// une seule instance Netlify ; à remplacer par un store partagé si scaling.
const authAttempts = new Map();

function getClientIp(request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function isRateLimited(ip) {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    // Purger les entrées expirées pour éviter une fuite mémoire.
    for (const [key, val] of authAttempts) {
      if (now > val.resetAt) authAttempts.delete(key);
    }
    return false;
  }
  entry.count += 1;
  return entry.count > AUTH_MAX_ATTEMPTS;
}

let clientPromise = null;

async function getDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Object.assign(new Error("MONGODB_URI manquant côté pont."), { code: "MONGODB_URI_MISSING" });
  if (!clientPromise) {
    const { MongoClient } = await import("mongodb");
    clientPromise = new MongoClient(uri).connect();
  }
  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB || "citadelle");
}

// EJSON minimal, identique à lib/bridge-client.js.
function reviveDates(_key, value) {
  if (value && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).length === 1 && typeof value.$date === "string") {
    const date = new Date(value.$date);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return value;
}

// NB : JSON.stringify appelle Date.prototype.toJSON avant le replacer ;
// la valeur d'origine se lit sur le conteneur (this[key]).
function encodeDates(key, value) {
  const raw = this[key];
  return raw instanceof Date ? { $date: raw.toISOString() } : value;
}

function sanitizeOptions(options) {
  if (!options || typeof options !== "object" || Array.isArray(options)) return {};
  const clean = {};
  for (const [key, value] of Object.entries(options)) {
    if (ALLOWED_OPTION_KEYS.has(key) && value !== undefined) clean[key] = value;
  }
  return clean;
}

function authorized(request) {
  const secret = process.env.BRIDGE_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  const expected = Buffer.from(secret);
  const candidate = Buffer.from(token);
  return expected.length === candidate.length && timingSafeEqual(expected, candidate);
}

export default async function handler(request) {
  if (request.method !== "POST") {
    return Response.json({ error: "Méthode non autorisée." }, { status: 405, headers: { allow: "POST" } });
  }

  const secret = process.env.BRIDGE_SECRET;
  if (!secret) {
    return Response.json({ error: "Pont non configuré (BRIDGE_SECRET manquant)." }, { status: 503 });
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    return Response.json({
      error: `BRIDGE_SECRET trop court (min. ${MIN_SECRET_LENGTH} caractères). Générer un secret aléatoire long.`,
    }, { status: 503 });
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return Response.json({ error: "Trop de tentatives. Réessayez plus tard." }, {
      status: 429,
      headers: { "retry-after": String(Math.ceil(AUTH_WINDOW_MS / 1000)) },
    });
  }

  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(await request.text(), reviveDates);
  } catch {
    return Response.json({ error: "Requête illisible." }, { status: 400 });
  }

  const { collection, method, args } = payload || {};
  if (!ALLOWED_COLLECTIONS.has(collection) || !ALLOWED_METHODS.has(method)) {
    return Response.json({ error: "Opération non autorisée." }, { status: 400 });
  }

  try {
    const rooms = (await getDatabase()).collection(collection);
    let result;
    if (method === "find") {
      const { filter = {}, options = {}, sort, limit, skip } = args || {};
      let cursor = rooms.find(filter, sanitizeOptions(options));
      if (sort && typeof sort === "object") cursor = cursor.sort(sort);
      if (Number.isSafeInteger(limit)) cursor = cursor.limit(limit);
      if (Number.isSafeInteger(skip)) cursor = cursor.skip(skip);
      result = await cursor.toArray();
    } else if (method === "findOne") {
      const { filter = {}, options = {} } = args || {};
      result = await rooms.findOne(filter, sanitizeOptions(options));
    } else if (method === "insertOne") {
      const { document } = args || {};
      if (!document || typeof document !== "object") return Response.json({ error: "Document manquant." }, { status: 400 });
      result = await rooms.insertOne(document);
    } else if (method === "updateOne") {
      const { filter = {}, update = {}, options = {} } = args || {};
      result = await rooms.updateOne(filter, update, sanitizeOptions(options));
    } else if (method === "deleteOne") {
      const { filter = {} } = args || {};
      result = await rooms.deleteOne(filter);
    }
    return new Response(JSON.stringify({ result }, encodeDates), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (error) {
    console.error("db-bridge operation failed:", { name: error?.name || "Error", code: error?.code });
    return Response.json({ error: "Erreur du pont de base de données." }, { status: 500 });
  }
}