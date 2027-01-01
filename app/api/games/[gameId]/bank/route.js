import {
  apiError,
  fail,
  findRoom,
  makeResults,
  memberFromRequest,
  playerWealth,
  roomsCollection,
  validGameState,
} from "../../../../../lib/multiplayer.js";
import { applyBankTransfer, MAX_AMOUNT } from "../../../../../apps/shared/bank.js";

export const runtime = "nodejs";

function bankPayload(room) {
  const state = room.state || {};
  return {
    gameId: room._id,
    revision: room.revision,
    accounts: (state.players || []).map((player) => ({
      id: player.id,
      name: player.name,
      balance: player.balance,
      savingsBalance: Number.isSafeInteger(player.savingsBalance) ? player.savingsBalance : 0,
      projectBalance: Number.isSafeInteger(player.projectBalance) ? player.projectBalance : 0,
      cardLocked: Boolean(player.cardLocked),
    })),
    history: Array.isArray(state.history) ? state.history : [],
  };
}

function conflict(room) {
  return Response.json({ error: "État concurrent", ...bankPayload(room) }, { status: 409 });
}

export async function GET(request, { params }) {
  try {
    const { gameId } = await params;
    const room = await findRoom(gameId);
    const token = request.headers.get("authorization") || "";
    const code = new URL(request.url).searchParams.get("code")?.toUpperCase();
    if (token || request.headers.get("cookie")) await memberFromRequest(room, request);
    else if (!room.settings.allowSpectators || code !== room.code) {
      fail("Cette partie n'est pas accessible sans jeton.", 401);
    }
    if (!room.state) fail("La partie n'a pas encore commencé.", 409);
    return Response.json(bankPayload(room));
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { gameId } = await params;
    const room = await findRoom(gameId);
    const member = await memberFromRequest(room, request);
    if (room.lifecycle === "archived") fail("Cette instance est archivée.", 409);
    if (room.status !== "running" || !room.state) fail("Cette partie n'est pas en cours.", 409);

    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) fail("Corps de requête invalide.");
    const from = body.from || member.id;
    if (from !== member.id) fail("Vous ne pouvez débiter que votre propre compte.", 403);
    const to = typeof body.to === "string" ? body.to : "";
    const amount = Number(body.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
      fail("Le montant de l'opération n'est pas valide.");
    }
    const description = String(body.description || "Virement bancaire fictif")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 200);
    const baseRevision = Number(request.headers.get("if-match") || body.baseRevision);
    if (!Number.isSafeInteger(baseRevision) || baseRevision !== room.revision) return conflict(room);

    const timestamp = Date.now();
    const { state: updatedState, transaction } = applyBankTransfer(room.state, {
      from: member.id,
      to,
      amount,
      description,
      metadata: { action: "bank-transfer" },
      timestamp,
    });
    const revision = room.revision + 1;
    const state = { ...updatedState, settings: room.settings, status: "running", syncRevision: revision };
    if (!validGameState(room, state)) fail("L'état de partie envoyé est invalide.");
    const reachedTarget = room.settings.targetWealth > 0 &&
      state.players.some((player) => playerWealth(state, player) >= room.settings.targetWealth);
    const rooms = await roomsCollection();
    const result = await rooms.updateOne(
      {
        _id: room._id,
        status: "running",
        revision: baseRevision,
        "players.id": member.id,
        "players.abandoned": { $ne: true },
      },
      {
        $set: {
          state,
          revision,
          updatedAt: timestamp,
          ...(reachedTarget ? {
            status: "finished",
            finishedAt: timestamp,
            finishReason: "wealth-target",
            results: makeResults(state, room.players),
            turnDeadlineAt: null,
          } : {
            turnDeadlineAt: room.settings.turnDurationSeconds ? timestamp + room.settings.turnDurationSeconds * 1000 : null,
          }),
        },
        $push: {
          events: {
            $each: [{ type: "game:updated", at: timestamp, playerId: member.id, revision }],
            $slice: -500,
          },
        },
      },
    );
    if (result.modifiedCount !== 1) return conflict(await findRoom(room._id));

    const updated = await findRoom(room._id);
    return Response.json({ ...bankPayload(updated), transaction }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
