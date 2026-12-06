import { describe, expect, it } from "vitest";
import { PermissionDeniedError } from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const map = {
  nodes: [
    {
      id: "vm_1",
      kind: "instance",
      name: "api",
      status: "running",
      zone: "lagos-1",
      monthly_cost: { amount_minor: 1_250_000, currency: "NGN" },
    },
    { id: "vm_2", kind: "instance", name: "worker", status: "running", zone: "lagos-1", monthly_cost: null },
    { id: "vol_1", kind: "volume", name: "data", status: "attached", zone: "lagos-1", monthly_cost: null },
    { id: "bkt_1", kind: "bucket", name: "assets", status: "active", zone: null, monthly_cost: null },
  ],
  edges: [
    {
      from: "vol_1",
      to: "vm_1",
      kind: "attached_to",
      how_known: "configured",
      bytes_from_to: null,
      bytes_to_from: null,
    },
    {
      from: "vm_1",
      to: "vm_2",
      kind: "traffic",
      how_known: "measured",
      bytes_from_to: 52_428_800,
      bytes_to_from: 1_048_576,
    },
  ],
  partial: ["function"],
};

describe("resourceMap.get", () => {
  it("returns the nodes, the edges and what is missing", async () => {
    const { client, calls } = mockClient(() => json(200, map));
    const m = await client.resourceMap.get();
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/resource-map");
    expect(calls[0]?.headers.get("idempotency-key")).toBeNull();
    expect(m.nodes.map((n) => n.kind)).toEqual(["instance", "instance", "volume", "bucket"]);
    expect(m.nodes[0]?.monthly_cost?.amount_minor).toBe(1_250_000);
    expect(m.nodes[3]?.zone).toBeNull();
    const traffic = m.edges.find((e) => e.kind === "traffic");
    expect([traffic?.how_known, traffic?.bytes_from_to, traffic?.bytes_to_from]).toEqual([
      "measured",
      52_428_800,
      1_048_576,
    ]);
    expect(m.edges[0]?.bytes_from_to).toBeNull();
    expect(m.partial).toEqual(["function"]);
  });

  it("rejects with the API's error", async () => {
    const { client } = mockClient(() => problem(403, "ACCESS_DENIED", "Your access policies do not allow this."));
    const err = await client.resourceMap.get().catch((e) => e);
    expect(err).toBeInstanceOf(PermissionDeniedError);
    expect(err.code).toBe("ACCESS_DENIED");
  });
});
