import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_MAX_RESPONSE_BYTES, Pantech, PantechError } from "../src/index.ts";
import { json, mockClient } from "./helpers.ts";

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => s.close(resolve))));
});

function listen(handler: Parameters<typeof createServer>[1]): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
  });
}

/** A stream of `chunks` chunks of `size` bytes, counting how many were pulled. */
function counted(chunks: number, size: number) {
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled >= chunks) {
        controller.close();
        return;
      }
      pulled++;
      controller.enqueue(new Uint8Array(size).fill(0x61));
    },
  });
  return { stream, pulled: () => pulled };
}

describe("redirects", () => {
  it("are never followed: a redirect to another host never receives the request or the API key", async () => {
    const elsewhere: IncomingHttpHeaders[] = [];
    const other = await listen((req, res) => {
      elsewhere.push(req.headers);
      res.writeHead(200, { "content-type": "application/json" }).end("{}");
    });
    for (const status of [301, 302, 303, 307, 308]) {
      const api = await listen((_req, res) => {
        res.writeHead(status, { location: `${other}/steal` }).end();
      });
      const client = new Pantech({ apiKey: "PAN_test_secret", baseURL: `${api}/public/v1`, maxRetries: 0 });
      const err = await client.regions.list().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(PantechError);
      expect((err as PantechError).status).toBe(status);
      expect((err as PantechError).message).toContain("does not follow redirects");
      expect((err as PantechError).message).not.toContain("PAN_test_secret");
    }
    expect(elsewhere).toHaveLength(0);
  });

  it("asks fetch not to follow, and is not retried", async () => {
    const { client, calls } = mockClient(() => new Response(null, { status: 302, headers: { location: "https://x" } }));
    await expect(client.regions.list()).rejects.toThrow(/redirect \(HTTP 302\)/);
    expect(calls).toHaveLength(1);
  });

  it("treats a browser's opaque redirect as a redirect", async () => {
    const opaque = new Response(null, { status: 200 });
    Object.defineProperty(opaque, "type", { value: "opaqueredirect" });
    Object.defineProperty(opaque, "status", { value: 0 });
    let init: RequestInit | undefined;
    const client = new Pantech({
      apiKey: "PAN_test_secret",
      baseURL: "https://api.test/public/v1",
      fetch: async (_input, i) => {
        init = i;
        return opaque;
      },
    });
    const err = await client.regions.list().catch((e: unknown) => e);
    expect(init?.redirect).toBe("manual");
    expect(err).toBeInstanceOf(PantechError);
    expect((err as PantechError).message).toContain("does not follow redirects");
  });
});

describe("response size", () => {
  it("defaults to 32 MiB", () => {
    expect(DEFAULT_MAX_RESPONSE_BYTES).toBe(32 * 1024 * 1024);
    expect(new Pantech({ apiKey: "PAN_x" }).maxResponseBytes).toBe(DEFAULT_MAX_RESPONSE_BYTES);
  });

  it("stops reading a body once it passes the limit", async () => {
    const body = counted(1000, 1024);
    const { client } = mockClient(() => new Response(body.stream, { status: 200 }), { maxResponseBytes: 10 * 1024 });
    await expect(client.regions.list()).rejects.toThrow(/larger than 10240 bytes/);
    expect(body.pulled()).toBeLessThan(20);
  });

  it("refuses a declared Content-Length over the limit without reading", async () => {
    const body = counted(10, 1024);
    const { client } = mockClient(
      () => new Response(body.stream, { status: 200, headers: { "content-length": String(64 * 1024 * 1024) } }),
    );
    await expect(client.regions.list()).rejects.toThrow(/larger than 33554432 bytes/);
    expect(body.pulled()).toBeLessThanOrEqual(1);
  });

  it("caps binary and text downloads too", async () => {
    const { client } = mockClient(() => new Response(new Uint8Array(2048), { status: 200 }), {
      maxResponseBytes: 1024,
    });
    await expect(client.request({ method: "GET", path: "/x", responseType: "arrayBuffer" })).rejects.toThrow(
      /larger than 1024 bytes/,
    );
    await expect(client.request({ method: "GET", path: "/x", responseType: "text" })).rejects.toThrow(
      /larger than 1024 bytes/,
    );
  });

  it("reads a body at the limit exactly", async () => {
    const payload = JSON.stringify({ data: "x".repeat(100) });
    const { client } = mockClient(() => json(200, JSON.parse(payload)), { maxResponseBytes: payload.length });
    await expect(client.request({ method: "GET", path: "/x" })).resolves.toEqual(JSON.parse(payload));
    const bytes = new Uint8Array([1, 2, 3]);
    const { client: bin } = mockClient(() => new Response(bytes, { status: 200 }));
    const buf = await bin.request<ArrayBuffer>({ method: "GET", path: "/x", responseType: "arrayBuffer" });
    expect([...new Uint8Array(buf)]).toEqual([1, 2, 3]);
  });

  it("does not read a huge error body into memory", async () => {
    const body = counted(10_000, 1024);
    const { client } = mockClient(() => new Response(body.stream, { status: 400 }), { maxRetries: 0 });
    await expect(client.regions.list()).rejects.toMatchObject({ status: 400 });
    expect(body.pulled()).toBeLessThan(1100);
  });

  it("rejects a nonsensical limit", () => {
    for (const maxResponseBytes of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => new Pantech({ apiKey: "PAN_x", maxResponseBytes })).toThrow(/maxResponseBytes/);
    }
  });
});
