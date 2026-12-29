// Client HTTP vers le pont MongoDB (netlify/functions/db-bridge).
// Utilisé lorsque BRIDGE_URL est défini (par exemple sur Cloudflare Workers,
// où le pilote MongoDB natif ne peut pas ouvrir de connexions TCP/TLS).

const ALLOWED_COLLECTIONS = new Set(["rooms", "sessions"]);
const ALLOWED_METHODS = new Set(["find", "findOne", "insertOne", "updateOne", "deleteOne"]);
const DEFAULT_TIMEOUT_MS = 10_000;

// EJSON minimal : les uniques types BSON utilisés par l'application sont
// conservés (Date). Les _id et les hash sont déjà des chaînes.
// NB : JSON.stringify appelle Date.prototype.toJSON avant le replacer, il faut
// donc lire la valeur d'origine sur le conteneur (this[key]).
function encodeDates(key, value) {
  const raw = this[key];
  return raw instanceof Date ? { $date: raw.toISOString() } : value;
}

function decodeDates(_key, value) {
  if (value && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).length === 1 && typeof value.$date === "string") {
    const date = new Date(value.$date);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return value;
}

export function serializeMongo(value) {
  return JSON.stringify(value, encodeDates);
}

export function deserializeMongo(text) {
  return JSON.parse(text, decodeDates);
}

class BridgeCursor {
  constructor(collection, operation) {
    this.collection = collection;
    this.operation = operation;
  }

  sort(spec) {
    this.operation.sort = spec;
    return this;
  }

  limit(count) {
    this.operation.limit = count;
    return this;
  }

  skip(count) {
    this.operation.skip = count;
    return this;
  }

  async toArray() {
    const documents = await this.collection.request("find", this.operation);
    return Array.isArray(documents) ? documents : [];
  }
}

export class BridgeCollection {
  constructor(name, url, secret, timeoutMs = DEFAULT_TIMEOUT_MS) {
    if (!ALLOWED_COLLECTIONS.has(name)) throw new Error(`Collection non autorisée : ${name}.`);
    this.name = name;
    this.url = url;
    this.secret = secret;
    this.timeoutMs = timeoutMs;
  }

  async request(method, args) {
    if (!ALLOWED_METHODS.has(method)) throw new Error(`Méthode non autorisée : ${method}.`);
    let response;
    try {
      response = await fetch(this.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.secret}`,
        },
        body: JSON.stringify({ collection: this.name, method, args }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const cause = error?.name === "TimeoutError" ? "délai dépassé" : error?.cause?.message || error?.message || "injouable";
      throw Object.assign(new Error(`Le pont de base de données est injoignable (${cause}).`), { status: 502 });
    }
    const text = await response.text();
    if (!response.ok) {
      let message = `Le pont de base de données a répondu ${response.status}.`;
      try {
        const payload = JSON.parse(text);
        if (typeof payload?.error === "string" && payload.error.length <= 200) message = payload.error;
      } catch { /* réponse non JSON : message générique */ }
      throw Object.assign(new Error(message), { status: response.status === 401 || response.status === 403 ? 502 : response.status });
    }
    let payload;
    try {
      payload = deserializeMongo(text);
    } catch {
      throw Object.assign(new Error("Le pont de base de données a répondu un résultat illisible."), { status: 502 });
    }
    return payload?.result ?? null;
  }

  find(filter = {}, options = {}) {
    return new BridgeCursor(this, { filter, options });
  }

  findOne(filter = {}, options = {}) {
    return this.request("findOne", { filter, options });
  }

  insertOne(document) {
    return this.request("insertOne", { document });
  }

  updateOne(filter, update, options = {}) {
    return this.request("updateOne", { filter, update, options });
  }

  deleteOne(filter, options = {}) {
    return this.request("deleteOne", { filter, options });
  }
}