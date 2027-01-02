// The audit log: JSON pages with the usual `{ data, next_cursor }`, the CSV export
// with its Pantech-Next-Cursor header, and IAM's named_only actions.

import { describe, expect, it } from "vitest";
import {
  AUDIT_LOG_ERROR_CODES,
  BadRequestError,
  isPantechError,
  PantechError,
  PaymentRequiredError,
  PermissionDeniedError,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const entry = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: "action",
  occurred_at: "2027-01-02T09:00:00Z",
  summary: "Created SSH key deploy-key",
  actor: {
    kind: "api_key",
    user_id: "usr_1",
    name: "Ada",
    email: "ada@example.com",
    api_key_id: "key_1",
    api_key_name: "ci",
  },
  action: "ssh-keys.create",
  target: { type: "sshk", id: "sshk_1", name: "deploy-key" },
  outcome: "allowed",
  result: "succeeded",
  status: 201,
  error_code: null,
  ip: "102.89.1.2",
  user_agent: "pantech-js/0.18.0",
  location: { city: "Lagos", country_code: "NG", country_name: "Nigeria", network: null },
  request_id: "req_1",
  sign_in: null,
  account_security: null,
  detail: null,
  ...extra,
});

const csv = (body: string, cursor: string | null, extra: Record<string, string> = {}) =>
  new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      ...(cursor === null ? {} : { "pantech-next-cursor": cursor }),
      ...extra,
    },
  });

const HEADER = "occurred_at,kind,summary,actor,action,outcome\n";

describe("auditLog.list", () => {
  it("sends the filters and reads a page", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [entry("a1")], next_cursor: "c2" }));
    const page = await client.auditLog.list({
      member_id: "usr_1",
      api_key_id: "key_1",
      action: "instances.",
      resource_type: "vm",
      resource_id: "vm_1",
      outcome: "refused",
      kind: "action",
      from: "2026-12-01T00:00:00Z",
      to: "2027-01-01T00:00:00Z",
      limit: 100,
      cursor: "c1",
    });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/audit-log");
    expect(Object.fromEntries(calls[0]?.url.searchParams ?? [])).toEqual({
      member_id: "usr_1",
      api_key_id: "key_1",
      action: "instances.",
      resource_type: "vm",
      resource_id: "vm_1",
      outcome: "refused",
      kind: "action",
      from: "2026-12-01T00:00:00Z",
      to: "2027-01-01T00:00:00Z",
      limit: "100",
      cursor: "c1",
    });
    expect(page.data[0]?.actor.api_key_name).toBe("ci");
    expect(page.data[0]?.sign_in).toBeNull();
    expect(page.next_cursor).toBe("c2");
  });

  it("sends no query without filters", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [], next_cursor: null }));
    const page = await client.auditLog.list();
    expect(calls[0]?.url.search).toBe("");
    expect(page.next_cursor).toBeNull();
  });

  it("reads a sign-in row with its nulls", async () => {
    const { client } = mockClient(() =>
      json(200, {
        data: [
          entry("s1", {
            kind: "sign_in",
            action: "sign_in.failed",
            actor: { kind: "member", user_id: "usr_1", name: null, email: null, api_key_id: null, api_key_name: null },
            target: null,
            outcome: "refused",
            result: "failure",
            status: null,
            location: null,
            sign_in: { method: "password", new_country: true, impossible_travel: false },
          }),
        ],
        next_cursor: null,
      }),
    );
    const [row] = (await client.auditLog.list({ kind: "sign_in" })).data;
    expect(row?.target).toBeNull();
    expect(row?.location).toBeNull();
    expect(row?.sign_in?.new_country).toBe(true);
  });

  it("reads an account security row and an object detail", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        data: [
          entry("m1", {
            kind: "account_security",
            action: "account_security.mfa_removed",
            summary: "Removed an authenticator app",
            actor: { kind: "member", user_id: "usr_1", name: "Ada", email: null, api_key_id: null, api_key_name: null },
            target: null,
            account_security: {
              factor_type: "totp",
              mfa_enabled: false,
              sessions_revoked: true,
              browser: "Firefox",
              os: null,
            },
            detail: { value: "legacy" },
          }),
        ],
        next_cursor: null,
      }),
    );
    const [row] = (await client.auditLog.list({ kind: "account_security", action: "account_security." })).data;
    expect(calls[0]?.url.searchParams.get("kind")).toBe("account_security");
    expect(row?.kind).toBe("account_security");
    expect(row?.account_security?.factor_type).toBe("totp");
    expect(row?.account_security?.mfa_enabled).toBe(false);
    expect(row?.account_security?.sessions_revoked).toBe(true);
    expect(row?.account_security?.os).toBeNull();
    expect(row?.detail).toEqual({ value: "legacy" });
  });

  it("listAll follows the cursor until it is null, keeping the filters", async () => {
    const { client, calls } = mockClient((_, i) =>
      json(
        200,
        i === 0 ? { data: [entry("a1"), entry("a2")], next_cursor: "c2" } : { data: [entry("a3")], next_cursor: null },
      ),
    );
    const ids: string[] = [];
    for await (const row of client.auditLog.listAll({ outcome: "refused", limit: 2 })) ids.push(row.id);
    expect(ids).toEqual(["a1", "a2", "a3"]);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url.searchParams.get("cursor")).toBeNull();
    expect(calls[1]?.url.searchParams.get("cursor")).toBe("c2");
    expect(calls[1]?.url.searchParams.get("outcome")).toBe("refused");
    expect(calls[1]?.url.searchParams.get("limit")).toBe("2");
  });

  it("listAll stops at a cursor it has already seen", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [entry("a1")], next_cursor: "same" }));
    const ids: string[] = [];
    for await (const row of client.auditLog.listAll()) ids.push(row.id);
    expect(calls).toHaveLength(2);
    expect(ids).toEqual(["a1", "a1"]);
  });

  it("listAll fetches the next page only when the caller gets that far", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [entry("a1"), entry("a2")], next_cursor: "c2" }));
    for await (const row of client.auditLog.listAll()) {
      expect(row.id).toBe("a1");
      break;
    }
    expect(calls).toHaveLength(1);
  });
});

describe("auditLog.export", () => {
  it("returns the CSV text as is and the Pantech-Next-Cursor header", async () => {
    const body = `${HEADER}2027-01-02T09:00:00Z,action,"'=1+1",Ada,ssh-keys.create,allowed\n`;
    const { client, calls } = mockClient(() => csv(body, "next-1"));
    const page = await client.auditLog.export({ kind: "action", limit: 5000, from: "2026-12-01T00:00:00Z" });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/audit-log/export");
    expect(calls[0]?.url.searchParams.get("kind")).toBe("action");
    expect(calls[0]?.url.searchParams.get("limit")).toBe("5000");
    expect(calls[0]?.url.searchParams.get("from")).toBe("2026-12-01T00:00:00Z");
    expect(calls[0]?.headers.get("accept")).toBe("text/csv");
    expect(calls[0]?.headers.has("idempotency-key")).toBe(false);
    expect(page).toEqual({ csv: body, next_cursor: "next-1" });
  });

  it("reads an empty or missing cursor header as the last page", async () => {
    const empty = mockClient(() => csv(HEADER, ""));
    expect(await empty.client.auditLog.export()).toEqual({ csv: HEADER, next_cursor: "" });
    const missing = mockClient(() => csv(HEADER, null));
    expect(await missing.client.auditLog.export()).toEqual({ csv: HEADER, next_cursor: "" });
  });

  it("exportAll yields every page, sending each cursor back with the same filters", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? csv(`${HEADER}row1\n`, "c2") : csv(`${HEADER}row2\n`, ""),
    );
    const pages: string[] = [];
    for await (const page of client.auditLog.exportAll({ outcome: "refused" })) pages.push(page.csv);
    expect(pages).toEqual([`${HEADER}row1\n`, `${HEADER}row2\n`]);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url.searchParams.get("cursor")).toBeNull();
    expect(calls[1]?.url.searchParams.get("cursor")).toBe("c2");
    expect(calls[1]?.url.searchParams.get("outcome")).toBe("refused");
  });

  it("exportAll stops at a cursor it has already seen", async () => {
    const { client, calls } = mockClient(() => csv(HEADER, "same"));
    let pages = 0;
    for await (const _ of client.auditLog.exportAll()) pages++;
    expect(pages).toBe(2);
    expect(calls).toHaveLength(2);
  });

  it("keeps the response size cap on the CSV", async () => {
    const { client } = mockClient(() => csv("x".repeat(2048), ""), { maxResponseBytes: 1024 });
    const err = await client.auditLog.export().catch((e) => e);
    expect(err).toBeInstanceOf(PantechError);
    expect(err.message).toMatch(/larger than 1024 bytes/);
  });

  it("surfaces a refusal of the export as a typed error", async () => {
    const { client } = mockClient(() => problem(402, "PRO_REQUIRED", "The audit log is part of Pantech Pro."));
    const err = await client.auditLog.export().catch((e) => e);
    expect(err).toBeInstanceOf(PaymentRequiredError);
    expect(err.code).toBe("PRO_REQUIRED");
  });
});

describe("audit log errors", () => {
  it("surfaces PRO_RENEWAL_REQUIRED with the grace end and the amounts", async () => {
    const { client } = mockClient(() =>
      problem(402, "PRO_RENEWAL_REQUIRED", "Pantech Pro's renewal is unpaid.", {
        grace_until: "2027-01-09T00:00:00Z",
        amount_needed_minor: 1_500_000,
        total_minor: 1_612_500,
        credit_balance_minor: 112_500,
        currency: "NGN",
      }),
    );
    const err = await client.auditLog.list().catch((e) => e);
    expect(err).toBeInstanceOf(PaymentRequiredError);
    expect(err.code).toBe("PRO_RENEWAL_REQUIRED");
    expect(isPantechError(err, "PRO_RENEWAL_REQUIRED")).toBe(true);
    expect(AUDIT_LOG_ERROR_CODES).toContain("PRO_RENEWAL_REQUIRED");
    expect({
      graceUntil: err.graceUntil,
      amountNeededMinor: err.amountNeededMinor,
      totalMinor: err.totalMinor,
      creditBalanceMinor: err.creditBalanceMinor,
      currency: err.currency,
    }).toEqual({
      graceUntil: "2027-01-09T00:00:00Z",
      amountNeededMinor: 1_500_000,
      totalMinor: 1_612_500,
      creditBalanceMinor: 112_500,
      currency: "NGN",
    });
  });

  it("surfaces PRO_REQUIRED as a PaymentRequiredError", async () => {
    const { client } = mockClient(() => problem(402, "PRO_REQUIRED", "The audit log is part of Pantech Pro."));
    const err = await client.auditLog.list().catch((e) => e);
    expect(err).toBeInstanceOf(PaymentRequiredError);
    expect(isPantechError(err, "PRO_REQUIRED")).toBe(true);
  });

  it("types the filter refusals", async () => {
    for (const [status, code, cls] of [
      [400, "INVALID_QUERY", BadRequestError],
      [400, "INVALID_FILTER", BadRequestError],
      [422, "FILTER_BY_MEMBER", ValidationError],
    ] as const) {
      const { client } = mockClient(() => problem(status, code, "Fix the filter."));
      const err = await client.auditLog.list({ member_id: "usr_1" }).catch((e) => e);
      expect(err).toBeInstanceOf(cls);
      expect(AUDIT_LOG_ERROR_CODES).toContain(err.code);
    }
  });

  it("a key whose policy does not name audit_logs:Read is a 403", async () => {
    const { client } = mockClient(() => problem(403, "ACCESS_DENIED", "The key's policy must name audit_logs:Read."));
    await expect(client.auditLog.list()).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});

describe("IAM actions", () => {
  it("reads named_only", async () => {
    const { client } = mockClient(() =>
      json(200, {
        data: [
          {
            action: "audit_logs:Read",
            service: "audit_logs",
            description: "Read the audit log.",
            resource_types: [],
            read: true,
            named_only: true,
            destructive: false,
          },
        ],
      }),
    );
    const { data } = await client.iam.actions.list();
    expect(data[0]?.named_only).toBe(true);
  });
});
