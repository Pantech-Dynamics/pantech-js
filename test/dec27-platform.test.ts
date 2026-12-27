// Load balancer security, IP presets, pricing, Managed Valkey, IAM and the
// optional DELETE Idempotency-Key.

import { describe, expect, it } from "vitest";
import {
  DATABASE_ENGINE_ERROR_CODES,
  iam,
  isPantechError,
  LOAD_BALANCER_ERROR_CODES,
  NotFoundError,
  PermissionDeniedError,
  PRICING_ERROR_CODES,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

describe("loadBalancers security", () => {
  it("replaces the security settings with PUT", async () => {
    const { client, calls } = mockClient(() =>
      json(202, { operation_id: "op_1", resource_id: "lb_1", status: "pending" }),
    );
    await client.loadBalancers.setSecurity("lb_1", {
      waf: { mode: "detect", paranoia: 1 },
      rate_limits: [{ path_prefix: "/login", requests: 10, window_seconds: 60, key: "ip", action: "429" }],
      ip_deny: ["198.51.100.0/24"],
      trusted_proxies: { preset: "cloudflare" },
      cidr_presets: ["cloudflare"],
    });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("PUT /public/v1/load-balancers/lb_1/security");
    expect(calls[0]?.body).toMatchObject({ waf: { mode: "detect" }, trusted_proxies: { preset: "cloudflare" } });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("lists WAF events with filters, across pages", async () => {
    const { client, calls } = mockClient((_, i) =>
      json(
        200,
        i === 0
          ? { data: [{ rule_id: 942100, action: "blocked" }], next_cursor: "c2" }
          : { data: [{ rule_id: 941100, action: "blocked" }], next_cursor: null },
      ),
    );
    await client.loadBalancers.listWafEvents("lb_1", { action: "blocked", limit: 50 });
    expect(calls[0]?.url.pathname).toBe("/public/v1/load-balancers/lb_1/waf-events");
    expect(calls[0]?.url.searchParams.get("action")).toBe("blocked");
    expect(calls[0]?.url.searchParams.get("limit")).toBe("50");
    const rules: number[] = [];
    for await (const e of client.loadBalancers.listAllWafEvents("lb_1")) rules.push(e.rule_id as number);
    expect(rules).toEqual([941100]);
  });

  it("types the security refusals", async () => {
    const { client } = mockClient((c) =>
      c.method === "PUT"
        ? problem(422, "GEO_NEEDS_WAF", "Country rules are part of the WAF add-on.")
        : problem(403, "LOAD_BALANCER_SECURITY_NOT_ENABLED", "Load balancer security is not enabled."),
    );
    const geo = await client.loadBalancers.setSecurity("lb_1", { geo: { block_countries: ["XX"] } }).catch((e) => e);
    expect(geo).toBeInstanceOf(ValidationError);
    expect(geo.code).toBe("GEO_NEEDS_WAF");
    const off = await client.loadBalancers.listWafEvents("lb_1").catch((e) => e);
    expect(off).toBeInstanceOf(PermissionDeniedError);
    for (const err of [geo, off]) expect(LOAD_BALANCER_ERROR_CODES).toContain(err.code);
  });

  it("types the per-field load balancer codes", async () => {
    for (const code of [
      "INVALID_NAME",
      "INVALID_ALGORITHM",
      "INVALID_PORT",
      "INVALID_CIDR",
      "TOO_MANY_CIDRS",
      "IPV6_NOT_SUPPORTED",
    ]) {
      const { client } = mockClient(() => problem(422, code, "Fix the field."));
      const err = await client.loadBalancers.create({} as never).catch((e) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect(isPantechError(err, code)).toBe(true);
      expect(LOAD_BALANCER_ERROR_CODES).toContain(code);
    }
  });
});

describe("ipPresets", () => {
  it("reads a preset", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { name: "cloudflare", cidrs: ["173.245.48.0/20"], updated_at: "2026-12-27T00:00:00Z", source: "x" }),
    );
    expect((await client.ipPresets.get("cloudflare")).cidrs).toEqual(["173.245.48.0/20"]);
    expect(calls[0]?.url.pathname).toBe("/public/v1/ip-presets/cloudflare");
  });

  it("types IP_PRESET_NOT_FOUND", async () => {
    const { client } = mockClient(() => problem(404, "IP_PRESET_NOT_FOUND", "No such preset."));
    const err = await client.ipPresets.get("nope").catch((e) => e);
    expect(err).toBeInstanceOf(NotFoundError);
    expect(err.code).toBe("IP_PRESET_NOT_FOUND");
  });
});

describe("pricing", () => {
  it("reads the rate card and sends the extended estimate", async () => {
    const { client, calls } = mockClient((c) =>
      c.method === "GET" ? json(200, { nominal_month_hours: 730, meters: [] }) : json(200, { total_minor: 1 }),
    );
    expect((await client.pricing.rateCard()).nominal_month_hours).toBe(730);
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/pricing/rate-card");
    await client.pricing.estimate({
      currency: "NGN",
      include_vat: true,
      public_ip_count: 2,
      dns_zone_count: 1,
    } as never);
    expect(calls[1]?.body).toEqual({ currency: "NGN", include_vat: true, public_ip_count: 2, dns_zone_count: 1 });
  });

  it("sends the currency for disk offerings and types UNSUPPORTED_CURRENCY", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? json(200, { data: [], next_cursor: null }) : problem(422, "UNSUPPORTED_CURRENCY", "Use NGN or USD."),
    );
    await client.diskOfferings.list({ currency: "USD" });
    expect(calls[0]?.url.searchParams.get("currency")).toBe("USD");
    const err = await client.diskOfferings.quote("ssd", { currency: "EUR" as never }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(PRICING_ERROR_CODES).toContain(err.code);
  });
});

describe("Managed Valkey", () => {
  it("creates a Valkey database with an eviction policy", async () => {
    const { client, calls } = mockClient(() => json(202, { order_id: "dbo_1" }));
    await client.databases.create({
      name: "cache",
      engine: "valkey",
      plan_slug: "db-s-1vcpu-1gb",
      eviction_policy: "allkeys-lru",
    } as never);
    expect(calls[0]?.body).toMatchObject({ engine: "valkey", eviction_policy: "allkeys-lru" });
    await client.databases.update("db_1", { eviction_policy: "noeviction" } as never);
    expect(calls[1]?.body).toEqual({ eviction_policy: "noeviction" });
  });

  it("types the engine refusals", async () => {
    for (const code of DATABASE_ENGINE_ERROR_CODES) {
      const { client } = mockClient(() => problem(422, code, "Not for this engine."));
      const err = await client.databases.update("db_1", { eviction_policy: "noeviction" } as never).catch((e) => e);
      expect(err).toBeInstanceOf(ValidationError);
      expect(err.code).toBe(code);
    }
  });
});

describe("IAM additions", () => {
  it("knows the new managed policies", () => {
    for (const id of ["pol_pantech_tunnel_manager", "pol_pantech_registry_admin", "pol_pantech_webhook_manager"]) {
      expect(iam.MANAGED_POLICY_IDS).toContain(id);
    }
  });

  it("reads destructive on IAM actions", async () => {
    const { client } = mockClient(() =>
      json(200, {
        data: [
          {
            action: "tunnels:RevokeCredential",
            service: "tunnels",
            description: "Revoke a tunnel credential.",
            resource_types: ["tunnel_credential"],
            read: false,
            destructive: true,
          },
        ],
      }),
    );
    const { data } = await client.iam.actions.list();
    expect(data[0]?.destructive).toBe(true);
    expect(iam.allow(["tunnels:Read", "images:Create", "instances:AppCredentials"]).actions).toHaveLength(3);
  });
});

describe("DELETE Idempotency-Key (optional in the API)", () => {
  it("still sends one, and reuses it on every retry", async () => {
    const { client, calls } = mockClient((_, i) =>
      i < 2 ? json(503, { code: "X" }, { "retry-after": "0" }) : new Response(null, { status: 204 }),
    );
    await client.tunnels.delete("tun_1", { maxRetries: 2 });
    expect(calls).toHaveLength(3);
    const keys = new Set(calls.map((c) => c.headers.get("idempotency-key")));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toBeTruthy();
  });

  it("sends the caller's own key", async () => {
    const { client, calls } = mockClient(() => json(202, { operation_id: "op_1" }));
    await client.images.delete("img_1", { idempotencyKey: "delete-img_1" });
    expect(calls[0]?.headers.get("idempotency-key")).toBe("delete-img_1");
  });
});
