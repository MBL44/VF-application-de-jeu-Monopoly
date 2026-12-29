import { MongoClient } from "mongodb";
import { BridgeCollection } from "./bridge-client.js";

let clientPromise = globalThis.mongoClientPromise;

export async function getDatabase() {
  // Sur Cloudflare Workers le pilote MongoDB ne peut pas ouvrir de connexions
  // TCP/TLS vers Atlas : on passe alors par le pont HTTP (BRIDGE_URL).
  const bridgeUrl = process.env.BRIDGE_URL;
  if (bridgeUrl) {
    const bridgeSecret = process.env.BRIDGE_SECRET;
    if (!bridgeSecret) {
      throw Object.assign(new Error("La variable BRIDGE_SECRET est requise lorsque BRIDGE_URL est défini."), { code: "BRIDGE_SECRET_MISSING" });
    }
    return { collection: (name) => new BridgeCollection(name, bridgeUrl, bridgeSecret) };
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Object.assign(new Error("La variable MONGODB_URI est requise pour les API serverless."), { code: "MONGODB_URI_MISSING" });
  if (!clientPromise) {
    const client = new MongoClient(uri);
    clientPromise = client.connect();
    if (process.env.NODE_ENV !== "production") globalThis.mongoClientPromise = clientPromise;
  }
  const client = await clientPromise;
  return client.db(process.env.MONGODB_DB || "citadelle");
}
