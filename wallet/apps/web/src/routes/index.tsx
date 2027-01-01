import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type { FormEvent } from "react";

import {
  getApiV1WalletLoyaltyCards,
  getApiV1WalletPaymentCards,
  getApiV1WalletPayments,
  postApiV1WalletLoyaltyCards,
  postApiV1WalletPaymentCards,
  postApiV1WalletPayments,
} from "@/api/generated/sdk.gen";
import type {
  LoyaltyCardCreate,
  PaymentCardCreate,
  PaymentOut,
} from "@/api/generated/types.gen";
import { unwrap } from "@/api/unwrap";

const PaymentCards = () => {
  const queryClient = useQueryClient();
  const cards = useQuery({
    queryKey: ["payment-cards"],
    queryFn: () => unwrap(getApiV1WalletPaymentCards({ throwOnError: true })),
  });
  const createCard = useMutation({
    mutationFn: (data: PaymentCardCreate) =>
      unwrap(postApiV1WalletPaymentCards({ body: data, throwOnError: true })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["payment-cards"] }),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    createCard.mutate({
      label: String(data.get("label") ?? ""),
      brand: String(data.get("brand") ?? ""),
      last4: String(data.get("last4") ?? ""),
      expires_month: Number(data.get("expires_month")),
      expires_year: Number(data.get("expires_year")),
    });
    form.reset();
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Cartes de paiement simulées</h2>
      <p className="mt-1 text-sm text-slate-500">
        Seuls les quatre derniers chiffres synthétiques sont conservés.
      </p>
      {cards.isLoading ? <p className="mt-4 text-sm">Chargement…</p> : null}
      {cards.isError ? (
        <p className="mt-4 text-sm text-red-600">{cards.error.message}</p>
      ) : null}
      <ul className="mt-4 space-y-3">
        {cards.data?.map((card) => (
          <li
            key={card.id}
            className="flex items-center justify-between rounded-xl bg-slate-50 p-4"
          >
            <div>
              <p className="font-medium text-slate-900">{card.label}</p>
              <p className="text-sm text-slate-500">
                {card.brand} •••• {card.last4} — {card.expires_month}/{card.expires_year}
              </p>
            </div>
            <span className="text-xs uppercase tracking-wide text-slate-400">Simulation</span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-6 grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-600">
          Libellé
          <input
            name="label"
            required
            maxLength={80}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="Carte de test"
          />
        </label>
        <label className="text-sm text-slate-600">
          Réseau
          <input
            name="brand"
            required
            maxLength={40}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="Visa"
          />
        </label>
        <label className="text-sm text-slate-600">
          4 derniers chiffres
          <input
            name="last4"
            required
            pattern="[0-9]{4}"
            maxLength={4}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="1234"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-slate-600">
            Mois
            <input
              name="expires_month"
              required
              type="number"
              min={1}
              max={12}
              defaultValue={12}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            />
          </label>
          <label className="text-sm text-slate-600">
            Année
            <input
              name="expires_year"
              required
              type="number"
              min={2000}
              max={2100}
              defaultValue={2030}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={createCard.isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2"
        >
          {createCard.isPending ? "Ajout…" : "Ajouter la carte"}
        </button>
        {createCard.isError ? (
          <p className="text-sm text-red-600 sm:col-span-2">{createCard.error.message}</p>
        ) : null}
      </form>
    </section>
  );
};

const LoyaltyCards = () => {
  const queryClient = useQueryClient();
  const cards = useQuery({
    queryKey: ["loyalty-cards"],
    queryFn: () => unwrap(getApiV1WalletLoyaltyCards({ throwOnError: true })),
  });
  const createCard = useMutation({
    mutationFn: (data: LoyaltyCardCreate) =>
      unwrap(postApiV1WalletLoyaltyCards({ body: data, throwOnError: true })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["loyalty-cards"] }),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    createCard.mutate({
      issuer: String(data.get("issuer") ?? ""),
      label: String(data.get("label") ?? ""),
      code_last4: String(data.get("code_last4") ?? ""),
    });
    form.reset();
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Cartes de fidélité</h2>
      {cards.isLoading ? <p className="mt-4 text-sm">Chargement…</p> : null}
      {cards.isError ? (
        <p className="mt-4 text-sm text-red-600">{cards.error.message}</p>
      ) : null}
      <ul className="mt-4 space-y-3">
        {cards.data?.map((card) => (
          <li
            key={card.id}
            className="flex items-center justify-between rounded-xl bg-slate-50 p-4"
          >
            <div>
              <p className="font-medium text-slate-900">{card.label}</p>
              <p className="text-sm text-slate-500">
                {card.issuer} •••• {card.code_last4}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-6 grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-600">
          Enseigne
          <input
            name="issuer"
            required
            maxLength={80}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="CITADELLE"
          />
        </label>
        <label className="text-sm text-slate-600">
          Libellé
          <input
            name="label"
            required
            maxLength={80}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="Carte fidélité"
          />
        </label>
        <label className="text-sm text-slate-600">
          4 derniers caractères
          <input
            name="code_last4"
            required
            pattern="[A-Za-z0-9]{4}"
            maxLength={4}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            placeholder="A1B2"
          />
        </label>
        <button
          type="submit"
          disabled={createCard.isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 self-end"
        >
          {createCard.isPending ? "Ajout…" : "Ajouter la carte"}
        </button>
        {createCard.isError ? (
          <p className="text-sm text-red-600 sm:col-span-2">{createCard.error.message}</p>
        ) : null}
      </form>
    </section>
  );
};

const SimulatedPayment = () => {
  const queryClient = useQueryClient();
  const [cardId, setCardId] = useState("");
  const [result, setResult] = useState<PaymentOut | null>(null);
  const cards = useQuery({
    queryKey: ["payment-cards"],
    queryFn: () => unwrap(getApiV1WalletPaymentCards({ throwOnError: true })),
  });
  const selectedCard = cardId || cards.data?.[0]?.id || "";
  const payment = useMutation({
    mutationFn: (data: {
      payment_card_id: string;
      amount_cents: number;
      currency: string;
      idempotency_key: string;
    }) => unwrap(postApiV1WalletPayments({ body: data, throwOnError: true })),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = Number(data.get("amount"));
    payment.mutate({
      payment_card_id: selectedCard,
      amount_cents: Math.round(amount * 100),
      currency: "EUR",
      idempotency_key: crypto.randomUUID(),
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Paiement en ligne simulé</h2>
      <p className="mt-1 text-sm text-slate-500">
        Utilisez le dernier chiffre 0000 pour simuler un refus.
      </p>
      <form onSubmit={submit} className="mt-6 grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-600">
          Carte
          <select
            value={selectedCard}
            onChange={(event) => setCardId(event.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
          >
            {cards.data?.map((card) => (
              <option key={card.id} value={card.id}>
                {card.label} •••• {card.last4}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-600">
          Montant (EUR)
          <input
            name="amount"
            required
            type="number"
            min={0.01}
            step={0.01}
            defaultValue={10}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2"
          />
        </label>
        <button
          type="submit"
          disabled={payment.isPending || !selectedCard}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:col-span-2"
        >
          {payment.isPending ? "Simulation…" : "Simuler le paiement"}
        </button>
        {payment.isError ? (
          <p className="text-sm text-red-600 sm:col-span-2">{payment.error.message}</p>
        ) : null}
      </form>
      {result ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
          <p className="font-medium text-slate-900">Statut : {result.status}</p>
          {result.failure_reason ? (
            <p className="mt-1 text-red-600">{result.failure_reason}</p>
          ) : null}
          {result.confirmation_token ? (
            <p className="mt-1 break-all text-slate-500">
              Confirmation : {result.confirmation_token}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

const paymentStatusLabels: Record<string, string> = {
  pending: "En cours",
  succeeded: "Réussi",
  failed: "Refusé",
};

const PaymentHistory = () => {
  const payments = useQuery({
    queryKey: ["payments"],
    queryFn: () => unwrap(getApiV1WalletPayments({ throwOnError: true })),
  });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Historique des paiements</h2>
      <p className="mt-1 text-sm text-slate-500">
        Retrouvez les paiements simulés et leurs statuts de confirmation.
      </p>
      {payments.isLoading ? <p className="mt-4 text-sm">Chargement…</p> : null}
      {payments.isError ? (
        <p className="mt-4 text-sm text-red-600">{payments.error.message}</p>
      ) : null}
      {payments.data?.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Aucun paiement simulé pour le moment.</p>
      ) : null}
      <ul className="mt-4 space-y-3">
        {payments.data?.map((payment) => (
          <li
            key={payment.id}
            className="flex items-center justify-between rounded-xl bg-slate-50 p-4"
          >
            <div>
              <p className="font-medium text-slate-900">
                {new Intl.NumberFormat("fr-FR", {
                  style: "currency",
                  currency: payment.currency,
                }).format(payment.amount_cents / 100)}
              </p>
              <time className="text-sm text-slate-500" dateTime={payment.created_at}>
                {new Date(payment.created_at).toLocaleString("fr-FR")}
              </time>
            </div>
            <span
              className={`text-xs font-medium uppercase tracking-wide ${
                payment.status === "succeeded"
                  ? "text-emerald-600"
                  : payment.status === "failed"
                    ? "text-red-600"
                    : "text-slate-400"
              }`}
            >
              {paymentStatusLabels[payment.status] ?? payment.status}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Home = () => (
  <main className="min-h-full bg-slate-100 px-4 py-10">
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-sm font-medium uppercase tracking-wide text-blue-600">
          CITADELLE Wallet
        </p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Portefeuille numérique</h1>
        <p className="mt-2 text-slate-600">
          Démonstration locale : cartes synthétiques, cartes de fidélité et paiements simulés.
          Aucun argent réel n’est utilisé.
        </p>
      </header>
      <PaymentCards />
      <LoyaltyCards />
      <SimulatedPayment />
      <PaymentHistory />
    </div>
  </main>
);

export const Route = createFileRoute("/")({
  component: Home,
});
