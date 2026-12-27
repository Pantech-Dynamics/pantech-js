import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import {
  ConflictError,
  InternalServerError,
  isPantechError,
  NotFoundError,
  PermissionDeniedError,
  TUNNEL_ERROR_CODES,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const SECRET = "ptc_9f2c_s3cr3t_value";
const CODE = "ABCDE-FGHIJ";

const tunnel = (extra: Record<string, unknown> = {}) => ({
  id: "tun_1",
  name: "myapp",
  hostname: "myapp.pfargotunnel.com",
  url: "https://myapp.pfargotunnel.com",
  description: "",
  status: "offline",
  takedown_reason: null,
  connections: [],
  last_seen_at: null,
  traffic_this_month: { bytes_in: 0, bytes_out: 0, requests: 0 },
  custom_domains: [],
  run_command: "pantech-tunnel http 3000 --name myapp",
  created_at: "2026-12-27T09:00:00Z",
  ...extra,
});

const credential = (extra: Record<string, unknown> = {}) => ({
  id: "tuc_1",
  name: "laptop",
  status: "active",
  enrollment_expires_at: null,
  last_used_at: null,
  created_at: "2026-12-27T09:00:00Z",
  revoked_at: null,
  secret: SECRET,
  enrollment_code: null,
  login_command: `pantech-tunnel login --credential ${SECRET}`,
  ...extra,
});

describe("tunnels", () => {
  it("creates, reads, updates and deletes a tunnel", async () => {
    const { client, calls } = mockClient((c) =>
      c.method === "DELETE" ? new Response(null, { status: 204 }) : json(c.method === "POST" ? 201 : 200, tunnel()),
    );
    const created = await client.tunnels.create({ name: "myapp", description: "demo" });
    expect(created.run_command).toBe("pantech-tunnel http 3000 --name myapp");
    await client.tunnels.get("tun_1");
    await client.tunnels.update("tun_1", { description: "team demo" });
    await expect(client.tunnels.delete("tun_1")).resolves.toBeUndefined();
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "POST /public/v1/tunnels",
      "GET /public/v1/tunnels/tun_1",
      "PATCH /public/v1/tunnels/tun_1",
      "DELETE /public/v1/tunnels/tun_1",
    ]);
    expect(calls[0]?.body).toEqual({ name: "myapp", description: "demo" });
    expect(calls[2]?.body).toEqual({ description: "team demo" });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("creates a tunnel with a random name when no body is given", async () => {
    const { client, calls } = mockClient(() => json(201, tunnel({ name: "brave-otter-42" })));
    await client.tunnels.create();
    expect(calls[0]?.body).toEqual({});
  });

  it("lists every tunnel across pages and reads the summary", async () => {
    const { client, calls } = mockClient((c, i) => {
      if (c.url.pathname.endsWith("/tunnel-summary")) return json(200, { domain: "pfargotunnel.com", tunnels: 2 });
      return json(
        200,
        i === 0 ? { data: [tunnel()], next_cursor: "c2" } : { data: [tunnel({ id: "tun_2" })], next_cursor: null },
      );
    });
    const ids: string[] = [];
    for await (const t of client.tunnels.listAll({ limit: 1 })) ids.push(t.id);
    expect(ids).toEqual(["tun_1", "tun_2"]);
    expect(calls[1]?.url.searchParams.get("cursor")).toBe("c2");
    expect(calls[1]?.url.searchParams.get("limit")).toBe("1");
    expect((await client.tunnels.summary()).domain).toBe("pfargotunnel.com");
    expect(calls[2]?.url.pathname).toBe("/public/v1/tunnel-summary");
  });

  it("types TUNNELS_NOT_ENABLED as a permission error", async () => {
    const { client, calls } = mockClient(() =>
      problem(403, "TUNNELS_NOT_ENABLED", "Pantech Tunnel is not available to this organization yet."),
    );
    const err = await client.tunnels.create({ name: "myapp" }).catch((e) => e);
    expect(err).toBeInstanceOf(PermissionDeniedError);
    expect(isPantechError(err, "TUNNELS_NOT_ENABLED")).toBe(true);
    expect(TUNNEL_ERROR_CODES).toContain(err.code);
    expect(TUNNEL_ERROR_CODES).not.toContain("TUNNELS_UNAVAILABLE");
    expect(calls).toHaveLength(1);
  });

  it("types TUNNEL_NOT_FOUND and TUNNEL_NAME_TAKEN", async () => {
    const { client } = mockClient((c) =>
      c.method === "GET"
        ? problem(404, "TUNNEL_NOT_FOUND", "No such tunnel.")
        : problem(409, "TUNNEL_NAME_TAKEN", "Choose another name."),
    );
    const missing = await client.tunnels.get("tun_other_org").catch((e) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
    expect(missing.code).toBe("TUNNEL_NOT_FOUND");
    const taken = await client.tunnels.create({ name: "myapp" }).catch((e) => e);
    expect(taken).toBeInstanceOf(ConflictError);
    expect(taken.code).toBe("TUNNEL_NAME_TAKEN");
  });

  it("encodes ids into the path", async () => {
    const { client, calls } = mockClient(() => json(200, tunnel()));
    await client.tunnels.get("../credentials");
    expect(calls[0]?.url.pathname).toBe("/public/v1/tunnels/..%2Fcredentials");
  });
});

describe("tunnels.domains", () => {
  it("adds, updates, verifies and removes a custom domain", async () => {
    const domain = { id: "tud_1", hostname: "app.example.com", status: "pending", records: [] };
    const { client, calls } = mockClient((c) =>
      c.method === "DELETE" ? new Response(null, { status: 204 }) : json(c.method === "POST" ? 201 : 200, domain),
    );
    await client.tunnels.domains.add("tun_1", { hostname: "app.example.com", certificate_id: "cert_1" });
    await client.tunnels.domains.update("tun_1", "tud_1", { certificate_id: "cert_2" });
    await client.tunnels.domains.verify("tun_1", "tud_1");
    await client.tunnels.domains.list("tun_1");
    await client.tunnels.domains.remove("tun_1", "tud_1");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "POST /public/v1/tunnels/tun_1/domains",
      "PATCH /public/v1/tunnels/tun_1/domains/tud_1",
      "POST /public/v1/tunnels/tun_1/domains/tud_1/verify",
      "GET /public/v1/tunnels/tun_1/domains",
      "DELETE /public/v1/tunnels/tun_1/domains/tud_1",
    ]);
    expect(calls[0]?.body).toEqual({ hostname: "app.example.com", certificate_id: "cert_1" });
  });

  it("types TUNNEL_DOMAIN_NOT_VERIFIED", async () => {
    const { client } = mockClient(() => problem(409, "TUNNEL_DOMAIN_NOT_VERIFIED", "The records were not found yet."));
    const err = await client.tunnels.domains.verify("tun_1", "tud_1").catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, "TUNNEL_DOMAIN_NOT_VERIFIED")).toBe(true);
  });

  it("types TUNNEL_DOMAIN_TAKEN on verify", async () => {
    const { client } = mockClient(() =>
      problem(409, "TUNNEL_DOMAIN_TAKEN", "The host name is verified on another tunnel."),
    );
    const err = await client.tunnels.domains.verify("tun_1", "tud_1").catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, "TUNNEL_DOMAIN_TAKEN")).toBe(true);
  });
});

describe("tunnels.credentials", () => {
  it("creates a credential once and hides its secret fields from logs", async () => {
    const { client, calls } = mockClient(() => json(201, credential()));
    const created = await client.tunnels.credentials.create({ name: "laptop" });
    expect(created.secret).toBe(SECRET);
    expect(created.login_command).toContain(SECRET);
    expect(created.id).toBe("tuc_1");
    expect(JSON.stringify(created)).not.toContain(SECRET);
    expect(inspect(created)).not.toContain(SECRET);
    expect(Object.keys(created)).not.toContain("secret");
    expect(Object.keys(created)).not.toContain("login_command");
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(calls[0]?.body).toEqual({ name: "laptop" });
  });

  it("hides an enrollment code", async () => {
    const { client } = mockClient(() =>
      json(
        201,
        credential({
          status: "pending_enrollment",
          secret: null,
          enrollment_code: CODE,
          login_command: `pantech-tunnel login --code ${CODE}`,
        }),
      ),
    );
    const created = await client.tunnels.credentials.create({ name: "ci", enrollment: true });
    expect(created.enrollment_code).toBe(CODE);
    expect(JSON.stringify(created)).not.toContain(CODE);
    expect(inspect(created)).not.toContain(CODE);
  });

  it("never retries a credential creation, so a secret is never asked for twice", async () => {
    const { client, calls } = mockClient(() => json(503, { code: "SERVICE_UNAVAILABLE", detail: "Try later." }), {
      maxRetries: 3,
    });
    await expect(client.tunnels.credentials.create({ name: "laptop" })).rejects.toBeInstanceOf(InternalServerError);
    expect(calls).toHaveLength(1);
  });

  it("types TUNNEL_CREDENTIAL_REPLAYED", async () => {
    const { client } = mockClient(() =>
      problem(409, "TUNNEL_CREDENTIAL_REPLAYED", "List your credentials and revoke the one never received."),
    );
    const err = await client.tunnels.credentials.create({ name: "laptop" }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe("TUNNEL_CREDENTIAL_REPLAYED");
    expect(String(err.message)).not.toContain(SECRET);
  });

  it("lists credentials without secrets and revokes one", async () => {
    const { client, calls } = mockClient((c) =>
      c.method === "DELETE"
        ? new Response(null, { status: 204 })
        : json(200, { data: [{ id: "tuc_1", name: "laptop", status: "active" }], next_cursor: null }),
    );
    const page = await client.tunnels.credentials.list();
    expect(page.data[0]?.id).toBe("tuc_1");
    await client.tunnels.credentials.revoke("tuc_1");
    expect(`${calls[1]?.method} ${calls[1]?.url.pathname}`).toBe("DELETE /public/v1/tunnel-credentials/tuc_1");
  });

  it("types TUNNEL_CREDENTIAL_NOT_FOUND for another organization's credential", async () => {
    const { client } = mockClient(() => problem(404, "TUNNEL_CREDENTIAL_NOT_FOUND", "No such credential."));
    const err = await client.tunnels.credentials.revoke("tuc_other").catch((e) => e);
    expect(err).toBeInstanceOf(NotFoundError);
    expect(err.code).toBe("TUNNEL_CREDENTIAL_NOT_FOUND");
  });
});
