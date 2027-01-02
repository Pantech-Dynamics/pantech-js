// Monitoring and alerts: alert rules, alerts, the no-replay test route and
// the Pantech Pro refusal.

import { describe, expect, it } from "vitest";
import {
  ALERT_ERROR_CODES,
  ALERT_RULE_FIELD_ERROR_CODES,
  APIConnectionError,
  ConflictError,
  InternalServerError,
  isPantechError,
  NotFoundError,
  PantechError,
  PaymentRequiredError,
  RateLimitError,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const rule = (extra: Record<string, unknown> = {}) => ({
  id: "alr_1",
  type: "vm_burst",
  title: "Many servers created",
  enabled: true,
  parameters: { count: 5, window_minutes: 10 },
  channels: { email: true, email_recipients: [], inbox: true, webhook: false },
  cooldown_minutes: 60,
  firing: false,
  last_fired_at: null,
  last_evaluated_at: null,
  created_by_user_id: "usr_1",
  version: 1,
  created_at: "2027-01-02T09:00:00Z",
  updated_at: "2027-01-02T09:00:00Z",
  ...extra,
});

const alert = (extra: Record<string, unknown> = {}) => ({
  id: "alt_1",
  rule_id: "alr_1",
  type: "vm_burst",
  severity: "warning",
  test: false,
  title: "Many servers created",
  summary: "6 servers were created in 10 minutes.",
  suggested_action: "Check who created them.",
  summary_source: "template",
  facts: [{ key: "count", label: "Servers", value: "6" }],
  links: [{ rel: "activity", label: "Activity", path: "/activity" }],
  channels: { email: true, email_recipients: [], inbox: true, webhook: false },
  occurred_at: "2027-01-02T09:05:00Z",
  delivered_at: null,
  delivery_outcome: "pending",
  acknowledged_at: null,
  acknowledged_by_user_id: null,
  ...extra,
});

describe("alerts.rules", () => {
  it("lists the rules whole, with where the database rules are", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        data: [rule()],
        next_cursor: null,
        alert_types: [
          {
            type: "vm_burst",
            title: "Many servers created",
            description: "Servers created in a short time.",
            cadence: "minute",
            severity: "warning",
            parameters: [{ name: "count", description: "Servers", default: 5, min: 2, max: 1000 }],
          },
        ],
        database_alert_rules: {
          managed_on: "database",
          path: "/public/v1/databases/{database_id}/alerts",
          description: "Database alert rules stay on each database.",
        },
      }),
    );
    const res = await client.alerts.rules.list();
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/alert-rules");
    expect(calls[0]?.url.search).toBe("");
    expect(res.data[0]?.parameters.count).toBe(5);
    expect(res.data[0]?.last_fired_at).toBeNull();
    expect(res.next_cursor).toBeNull();
    expect(res.database_alert_rules.managed_on).toBe("database");
    expect(res.alert_types[0]?.parameters[0]).toEqual({
      name: "count",
      description: "Servers",
      default: 5,
      min: 2,
      max: 1000,
    });
  });

  it("gets one rule", async () => {
    const { client, calls } = mockClient(() => json(200, rule()));
    const got = await client.alerts.rules.get("alr_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/alert-rules/alr_1");
    expect(got.channels.email_recipients).toEqual([]);

    const none = mockClient(() => problem(404, "ALERT_RULE_NOT_FOUND", "No alert rule with this id."));
    const err = await none.client.alerts.rules.get("alr_9").catch((e) => e);
    expect(err).toBeInstanceOf(NotFoundError);
    expect(err.code).toBe("ALERT_RULE_NOT_FOUND");
  });

  it("creates a rule with an Idempotency-Key", async () => {
    const { client, calls } = mockClient(() => json(201, rule({ type: "spend_spike" })));
    const created = await client.alerts.rules.create({
      type: "spend_spike",
      parameters: { multiplier_percent: 200, daily_budget_minor: 5_000_000 },
      channels: { email: true, inbox: true, webhook: true },
      cooldown_minutes: 120,
    });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/alert-rules");
    expect(calls[0]?.body).toEqual({
      type: "spend_spike",
      parameters: { multiplier_percent: 200, daily_budget_minor: 5_000_000 },
      channels: { email: true, inbox: true, webhook: true },
      cooldown_minutes: 120,
    });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(created.type).toBe("spend_spike");
  });

  it("retries a create with the same Idempotency-Key, since the API replays it", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? json(503, {}, { "retry-after": "0" }) : json(201, rule()),
    );
    await expect(client.alerts.rules.create({ type: "vm_burst" })).resolves.toMatchObject({ id: "alr_1" });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.headers.get("idempotency-key")).toBe(calls[1]?.headers.get("idempotency-key"));

    const net = mockClient((_, i) => {
      if (i === 0) throw new TypeError("fetch failed");
      return json(201, rule());
    });
    await expect(net.client.alerts.rules.create({ type: "vm_burst" })).resolves.toMatchObject({ id: "alr_1" });
    expect(net.calls).toHaveLength(2);
  });

  it("types a second rule of a type as ALERT_RULE_EXISTS", async () => {
    const { client } = mockClient(() =>
      problem(409, "ALERT_RULE_EXISTS", "Your organization already has a rule of this type."),
    );
    const err = await client.alerts.rules.create({ type: "vm_burst" }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, "ALERT_RULE_EXISTS")).toBe(true);
  });

  it("changes a rule with PATCH, sending only the fields given", async () => {
    const { client, calls } = mockClient(() => json(200, rule({ enabled: false, version: 2 })));
    const channels = { email: true, email_recipients: ["usr_2"], inbox: false, webhook: true };
    const updated = await client.alerts.rules.update("alr_1", { enabled: false, channels });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("PATCH /public/v1/alert-rules/alr_1");
    expect(calls[0]?.body).toEqual({ enabled: false, channels });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(updated.version).toBe(2);
  });

  it("deletes a rule once, since the API does not replay it", async () => {
    const { client, calls } = mockClient(() => new Response(null, { status: 204 }));
    await expect(client.alerts.rules.delete("alr_1")).resolves.toBeUndefined();
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("DELETE /public/v1/alert-rules/alr_1");

    const gone = mockClient(() => problem(404, "ALERT_RULE_NOT_FOUND", "No alert rule with this id."));
    const err = await gone.client.alerts.rules.delete("alr_1").catch((e) => e);
    expect(err).toBeInstanceOf(NotFoundError);
    expect(err.code).toBe("ALERT_RULE_NOT_FOUND");
  });

  it("sends a test and returns the test alert", async () => {
    const { client, calls } = mockClient(() => json(202, alert({ test: true, summary_source: "ai" })));
    const sent = await client.alerts.rules.test("alr_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/alert-rules/alr_1/test");
    expect(calls[0]?.body).toBeUndefined();
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(sent.test).toBe(true);
    expect(sent.summary_source).toBe("ai");
  });

  it("sends a test once: no retry after a 5xx or a lost answer", async () => {
    const { client, calls } = mockClient(() => json(503, {}, { "retry-after": "0" }));
    await expect(client.alerts.rules.test("alr_1")).rejects.toBeInstanceOf(InternalServerError);
    expect(calls).toHaveLength(1);

    const net = mockClient(() => {
      throw new TypeError("fetch failed");
    });
    const err = await net.client.alerts.rules.test("alr_1").catch((e) => e);
    expect(err).toBeInstanceOf(APIConnectionError);
    expect(net.calls).toHaveLength(1);
  });

  it("throws ALERT_TEST_TOO_SOON at once instead of waiting out its Retry-After", async () => {
    const started = Date.now();
    const tooSoon = mockClient(() =>
      json(
        429,
        { code: "ALERT_TEST_TOO_SOON", detail: "This rule sent a test less than a minute ago." },
        {
          "retry-after": "60",
        },
      ),
    );
    const err = await tooSoon.client.alerts.rules.test("alr_1").catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.code).toBe("ALERT_TEST_TOO_SOON");
    expect(err.retryAfterSeconds).toBe(60);
    expect(tooSoon.calls).toHaveLength(1);
    expect(Date.now() - started).toBeLessThan(2_000);

    // Without Retry-After too.
    const { client, calls } = mockClient(() =>
      problem(429, "ALERT_TEST_TOO_SOON", "This rule sent a test less than a minute ago."),
    );
    await expect(client.alerts.rules.test("alr_1")).rejects.toBeInstanceOf(RateLimitError);
    expect(calls).toHaveLength(1);
  });

  it("still retries a RATE_LIMITED 429 on the test route, since nothing ran", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? json(429, { code: "RATE_LIMITED" }, { "retry-after": "0" }) : json(202, alert({ test: true })),
    );
    await expect(client.alerts.rules.test("alr_1")).resolves.toMatchObject({ test: true });
    expect(calls).toHaveLength(2);
  });

  it("does not retry a send-once 429 whose body cannot be read, since its code cannot be checked", async () => {
    // The body is over maxResponseBytes, so ALERT_TEST_TOO_SOON is never seen.
    const tooLarge = mockClient(
      (_, i) =>
        i === 0
          ? json(
              429,
              { code: "ALERT_TEST_TOO_SOON", detail: "This rule sent a test less than a minute ago." },
              {
                "retry-after": "0",
              },
            )
          : json(202, alert({ test: true })),
      { maxResponseBytes: 40 },
    );
    const err = await tooLarge.client.alerts.rules.test("alr_1").catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(tooLarge.calls).toHaveLength(1);

    // The connection drops while the body is read.
    const broken = () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new TypeError("terminated"));
          },
        }),
        { status: 429, headers: { "content-type": "application/problem+json", "retry-after": "0" } },
      );
    const dropped = mockClient((_, i) => (i === 0 ? broken() : json(202, alert({ test: true }))));
    await expect(dropped.client.alerts.rules.test("alr_1")).rejects.toBeInstanceOf(RateLimitError);
    expect(dropped.calls).toHaveLength(1);

    // A send-once call without noRetryCodes (acknowledge) stops too.
    const ack = mockClient((_, i) => (i === 0 ? broken() : json(200, alert())));
    await expect(ack.client.alerts.acknowledge("alt_1")).rejects.toBeInstanceOf(RateLimitError);
    expect(ack.calls).toHaveLength(1);

    // A replayed call (create) is still retried after an unreadable 429.
    const create = mockClient((_, i) => (i === 0 ? broken() : json(201, rule())));
    await expect(create.client.alerts.rules.create({ type: "vm_burst" })).resolves.toMatchObject({ id: rule().id });
    expect(create.calls).toHaveLength(2);
  });

  it("surfaces a rule's invalid fields", async () => {
    const { client } = mockClient(() =>
      problem(422, "VALIDATION_FAILED", "A field is invalid.", {
        errors: [{ field: "parameters.count", code: "OUT_OF_RANGE", message: "2 to 1000." }],
      }),
    );
    const err = await client.alerts.rules.create({ type: "vm_burst", parameters: { count: 1 } }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.errors).toEqual([{ field: "parameters.count", code: "OUT_OF_RANGE", message: "2 to 1000." }]);
    expect(ALERT_RULE_FIELD_ERROR_CODES).toContain(err.errors[0].code);
  });

  it("refuses an empty or dot id before any request", () => {
    const { client, calls } = mockClient(() => json(200, {}));
    expect(() => client.alerts.rules.update("", {})).toThrow(PantechError);
    expect(() => client.alerts.rules.delete("..")).toThrow(PantechError);
    expect(() => client.alerts.rules.test(".")).toThrow(PantechError);
    expect(() => client.alerts.acknowledge("")).toThrow(PantechError);
    expect(() => client.kubernetes.getCosts("")).toThrow(PantechError);
    expect(calls).toHaveLength(0);
  });

  it("percent-encodes ids", async () => {
    const { client, calls } = mockClient(() => json(202, alert({ test: true })));
    await client.alerts.rules.test("alr_1/../x");
    expect(calls[0]?.url.pathname).toBe("/public/v1/alert-rules/alr_1%2F..%2Fx/test");
  });
});

describe("alerts", () => {
  it("lists one page with limit and cursor", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [alert()], next_cursor: "c2" }));
    const page = await client.alerts.list({ limit: 20, cursor: "c1" });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/alerts");
    expect(calls[0]?.url.searchParams.get("limit")).toBe("20");
    expect(calls[0]?.url.searchParams.get("cursor")).toBe("c1");
    expect(page.data[0]?.delivered_at).toBeNull();
    expect(page.next_cursor).toBe("c2");
  });

  it("follows the cursor with listAll", async () => {
    const { client, calls } = mockClient((_, i) =>
      json(
        200,
        i === 0 ? { data: [alert()], next_cursor: "c2" } : { data: [alert({ id: "alt_2" })], next_cursor: null },
      ),
    );
    const ids: string[] = [];
    for await (const a of client.alerts.listAll({ limit: 1 })) ids.push(a.id);
    expect(ids).toEqual(["alt_1", "alt_2"]);
    expect(calls[0]?.url.searchParams.get("cursor")).toBeNull();
    expect(calls[1]?.url.searchParams.get("cursor")).toBe("c2");
    expect(calls[1]?.url.searchParams.get("limit")).toBe("1");
  });

  it("acknowledges an alert", async () => {
    const { client, calls } = mockClient(() =>
      json(200, alert({ acknowledged_at: "2027-01-02T10:00:00Z", acknowledged_by_user_id: "usr_1" })),
    );
    const acked = await client.alerts.acknowledge("alt_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/alerts/alt_1/acknowledge");
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(acked.acknowledged_by_user_id).toBe("usr_1");
  });

  it("surfaces PRO_REQUIRED as a PaymentRequiredError", async () => {
    const { client, calls } = mockClient(() =>
      problem(402, "PRO_REQUIRED", "Monitoring and alerts are part of Pantech Pro."),
    );
    for (const call of [
      () => client.alerts.list(),
      () => client.alerts.rules.list(),
      () => client.alerts.rules.create({ type: "team_change" }),
      () => client.alerts.acknowledge("alt_1"),
    ]) {
      const err = await call().catch((e) => e);
      expect(err).toBeInstanceOf(PaymentRequiredError);
      expect(err.status).toBe(402);
      expect(err.code).toBe("PRO_REQUIRED");
      expect(isPantechError(err, "PRO_REQUIRED")).toBe(true);
    }
    expect(calls).toHaveLength(4);
  });

  it("types the alert codes", async () => {
    const { client } = mockClient(() => problem(503, "ALERTS_UNAVAILABLE", "Not available yet."), {
      maxRetries: 0,
    });
    const err = await client.alerts.list().catch((e) => e);
    expect(err).toBeInstanceOf(InternalServerError);
    expect(ALERT_ERROR_CODES).toContain(err.code);
    for (const code of [
      "ALERT_RULE_EXISTS",
      "ALERT_TEST_TOO_SOON",
      "ALERT_NOT_FOUND",
      "PRO_REQUIRED",
      "PRO_RENEWAL_REQUIRED",
    ]) {
      expect(ALERT_ERROR_CODES).toContain(code);
    }
  });
});
