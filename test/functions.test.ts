import { describe, expect, it } from "vitest";
import { FUNCTION_ZIP_MAX_BYTES } from "../src/index.ts";
import { json, mockClient } from "./helpers.ts";

const fn = {
  id: "fn_1",
  name: "hello",
  zone_id: "af-abj-1",
  url: "https://k3j9.fn.pantechdynamics.com",
  auth: "key",
  max_concurrency: 10,
  latest_version: 0,
  active_version: 0,
  state: "active",
  created_at: "2026-11-29T09:00:00Z",
};

const deployment = {
  operation_id: "op_1",
  status: "submitting",
  version: {
    id: "fnv_1",
    function_id: "fn_1",
    number: 1,
    runtime: "nodejs22",
    handler: "index.handler",
    memory_mib: 128,
    timeout_seconds: 30,
    environment: [{ name: "TOKEN", value: "", secret: true }],
    code_sha256: "ab",
    state: "building",
    failure_reason: null,
    active: false,
    created_at: "2026-11-29T09:00:00Z",
    finished_at: null,
  },
};

describe("functions", () => {
  it("creates, deploys one file with a secret, and lists versions", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0
        ? json(201, { ...fn, operation_id: "op_0" })
        : i === 1
          ? json(202, deployment)
          : json(200, { data: [deployment.version] }),
    );
    const created = await client.functions.create({ name: "hello", zone_id: "af-abj-1", auth: "public" });
    expect(created.url).toContain(".fn.pantechdynamics.com");
    const d = await client.functions.deploy("fn_1", {
      runtime: "nodejs22",
      environment: [{ name: "TOKEN", value: "s3cret", secret: true }],
      source: { filename: "index.mjs", content: "export function handler() { return 1 }" },
    });
    expect(d.version.state).toBe("building");
    const versions = await client.functions.versions.list("fn_1");
    expect(versions.data[0]?.environment[0]?.value).toBe("");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "POST /public/v1/functions",
      "POST /public/v1/functions/fn_1/deploy",
      "GET /public/v1/functions/fn_1/versions",
    ]);
    expect(calls[1]?.body).toEqual({
      runtime: "nodejs22",
      environment: [{ name: "TOKEN", value: "s3cret", secret: true }],
      source: { filename: "index.mjs", content: "export function handler() { return 1 }" },
    });
    expect(calls[1]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("deploys a zip as multipart: spec first, then the code", async () => {
    const { client, calls } = mockClient(() => json(202, deployment));
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
    await client.functions.deployZip("fn_1", { runtime: "python3.13", handler: "main.handler" }, zip);
    const body = calls[0]?.body;
    expect(body).toBeInstanceOf(FormData);
    const form = body as FormData;
    expect([...form.keys()]).toEqual(["spec", "code"]);
    expect(JSON.parse(form.get("spec") as string)).toEqual({ runtime: "python3.13", handler: "main.handler" });
    const code = form.get("code") as File;
    expect(new Uint8Array(await code.arrayBuffer())).toEqual(zip);
    // fetch sets multipart's content type with its boundary; the SDK must not.
    expect(calls[0]?.headers.get("content-type")).toBeNull();
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("refuses an empty or oversized zip before sending", async () => {
    const { client, calls } = mockClient(() => json(202, deployment));
    await expect(client.functions.deployZip("fn_1", { runtime: "nodejs22" }, new Uint8Array())).rejects.toThrow(
      RangeError,
    );
    await expect(
      client.functions.deployZip("fn_1", { runtime: "nodejs22" }, new Uint8Array(FUNCTION_ZIP_MAX_BYTES + 1)),
    ).rejects.toThrow(/25 MiB/);
    expect(calls).toHaveLength(0);
  });

  it("invokes once with the event as the body, never retrying", async () => {
    const { client, calls } = mockClient(() =>
      json(502, { type: "about:blank", title: "Bad gateway", status: 502, code: "INTERNAL", detail: "x" }),
    );
    await expect(client.functions.invoke("fn_1", { name: "Ada" })).rejects.toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({ name: "Ada" });
  });

  it("filters invocations, pauses a schedule and reads metrics", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0
        ? json(200, { data: [], next_cursor: null })
        : i === 1
          ? json(200, { id: "fns_1", state: "paused" })
          : json(200, { period: "1h", points: [], total: { requests: 0 } }),
    );
    await client.functions.invocations.list("fn_1", { outcome: "error", q: "boom" });
    await client.functions.schedules.update("fn_1", "fns_1", { state: "paused" });
    await client.functions.metrics.get("fn_1", { period: "1h" });
    expect(calls[0]?.url.search).toContain("outcome=error");
    expect(calls[0]?.url.search).toContain("q=boom");
    expect(calls[1]?.method).toBe("PATCH");
    expect(calls[1]?.body).toEqual({ state: "paused" });
    expect(calls[2]?.url.search).toBe("?period=1h");
  });

  it("hands an event over asynchronously with its options, and reads it back", async () => {
    const queued = {
      id: "fna_1",
      function_id: "fn_1",
      status: "queued",
      attempts: 0,
      max_retries: 0,
      max_event_age_seconds: 600,
      last_outcome: null,
      last_request_id: null,
      created_at: "2026-11-29T09:00:00Z",
      next_attempt_at: "2026-11-29T09:00:00Z",
      finished_at: null,
    };
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? json(202, queued) : i === 1 ? json(200, queued) : json(200, { data: [queued], next_cursor: null }),
    );
    const a = await client.functions.asyncInvocations.create(
      "fn_1",
      { order: 42 },
      { max_retries: 0, max_event_age_seconds: 600 },
    );
    expect(a.status).toBe("queued");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/functions/fn_1/async-invocations");
    expect(calls[0]?.url.searchParams.get("max_retries")).toBe("0");
    expect(calls[0]?.url.searchParams.get("max_event_age_seconds")).toBe("600");
    expect(calls[0]?.body).toEqual({ order: 42 });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    await client.functions.asyncInvocations.get("fn_1", "fna_1");
    expect(calls[1]?.url.pathname).toBe("/public/v1/functions/fn_1/async-invocations/fna_1");
    const page = await client.functions.asyncInvocations.list("fn_1", { status: "failed" });
    expect(page.data).toHaveLength(1);
    expect(calls[2]?.url.searchParams.get("status")).toBe("failed");
  });

  it("deploys new settings on the serving code, keeping a secret", async () => {
    const { client, calls } = mockClient(() => json(202, deployment));
    await client.functions.deploySettings("fn_1", {
      runtime: "nodejs22",
      memory_mib: 512,
      environment: [{ name: "TOKEN", value: "", secret: true, keep: true }],
    });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/functions/fn_1/deploy");
    expect(calls[0]?.body).toEqual({
      runtime: "nodejs22",
      memory_mib: 512,
      environment: [{ name: "TOKEN", value: "", secret: true, keep: true }],
      reuse_code: true,
    });
  });

  it("lists, sets and deletes function secrets", async () => {
    const list = { data: [{ name: "STRIPE_KEY", digest: "ab", updated_at: "2026-11-30T09:00:00Z" }] };
    const { client, calls } = mockClient((_, i) => (i === 2 ? new Response(null, { status: 204 }) : json(200, list)));
    const got = await client.functions.secrets.list();
    expect(got.data[0]?.name).toBe("STRIPE_KEY");
    await client.functions.secrets.set([{ name: "STRIPE_KEY", value: "sk_live" }]);
    expect(calls[1]?.method).toBe("PUT");
    expect(calls[1]?.url.pathname).toBe("/public/v1/function-secrets");
    expect(calls[1]?.body).toEqual({ secrets: [{ name: "STRIPE_KEY", value: "sk_live" }] });
    expect(calls[1]?.headers.get("idempotency-key")).toBeTruthy();
    await client.functions.secrets.delete("STRIPE_KEY");
    expect(`${calls[2]?.method} ${calls[2]?.url.pathname}`).toBe("DELETE /public/v1/function-secrets/STRIPE_KEY");
  });
});
