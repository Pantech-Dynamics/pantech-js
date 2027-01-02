// Kubernetes cost insights: the cost breakdown, recommendations and the
// collection setting.

import { describe, expect, it } from "vitest";
import {
  BadRequestError,
  InternalServerError,
  KUBERNETES_COST_ERROR_CODES,
  NotFoundError,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const status = {
  state: "collecting",
  enabled: true,
  usage_available: true,
  last_sample_at: "2027-01-02T09:00:00Z",
};

describe("kubernetes cost insights", () => {
  it("reads the cost breakdown with from, to and group_by", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        cluster_id: "k8s_1",
        currency: "NGN",
        from: "2026-12-01",
        to: "2027-01-01",
        group_by: "workload",
        status,
        priced: true,
        total_minor: 1_000_000,
        allocated_minor: 600_000,
        idle_minor: 300_000,
        shared_minor: 100_000,
        items: [],
        daily: [],
        forecast: null,
        coverage: { observed_node_hours: 720 },
      }),
    );
    const costs = await client.kubernetes.getCosts("k8s_1", {
      from: "2026-12-01",
      to: "2027-01-01",
      group_by: "workload",
    });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/kubernetes-clusters/k8s_1/costs");
    expect(Object.fromEntries(calls[0]?.url.searchParams ?? [])).toEqual({
      from: "2026-12-01",
      to: "2027-01-01",
      group_by: "workload",
    });
    expect(costs.total_minor).toBe(1_000_000);
    expect(costs.forecast).toBeNull();
  });

  it("sends no query for the default window", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { cluster_id: "k8s_1", priced: false, total_minor: null, currency: null, status }),
    );
    const costs = await client.kubernetes.getCosts("k8s_1");
    expect(calls[0]?.url.search).toBe("");
    expect(costs.priced).toBe(false);
    expect(costs.total_minor).toBeNull();
    expect(costs.currency).toBeNull();
  });

  it("reads the cost recommendations", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { cluster_id: "k8s_1", currency: "NGN", workloads: [], node_pools: [] }),
    );
    await client.kubernetes.getCostRecommendations("k8s_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(
      "GET /public/v1/kubernetes-clusters/k8s_1/cost-recommendations",
    );
    expect(calls[0]?.url.search).toBe("");
  });

  it("reads the collection setting", async () => {
    const { client, calls } = mockClient(() => json(200, { cluster_id: "k8s_1", enabled: true, status }));
    const insights = await client.kubernetes.getCostInsights("k8s_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(
      "GET /public/v1/kubernetes-clusters/k8s_1/cost-insights",
    );
    expect(insights.status.state).toBe("collecting");
  });

  it("turns collection off with PUT and an Idempotency-Key", async () => {
    const { client, calls } = mockClient(() =>
      json(200, { cluster_id: "k8s_1", enabled: false, status: { ...status, state: "off", enabled: false } }),
    );
    const insights = await client.kubernetes.setCostInsights("k8s_1", { enabled: false });
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(
      "PUT /public/v1/kubernetes-clusters/k8s_1/cost-insights",
    );
    expect(calls[0]?.body).toEqual({ enabled: false });
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
    expect(insights.enabled).toBe(false);
  });

  it("types the cost refusals", async () => {
    for (const [code, statusCode, cls] of [
      ["INVALID_COST_WINDOW", 400, BadRequestError],
      ["INVALID_COST_GROUP_BY", 400, BadRequestError],
      ["KUBERNETES_CLUSTER_NOT_FOUND", 404, NotFoundError],
      ["KUBERNETES_COST_WINDOW_TOO_LARGE", 422, ValidationError],
      ["KUBERNETES_COSTS_UNAVAILABLE", 503, InternalServerError],
    ] as const) {
      const { client } = mockClient(() => problem(statusCode, code, "Cannot."), { maxRetries: 0 });
      const err = await client.kubernetes.getCosts("k8s_1").catch((e) => e);
      expect(err).toBeInstanceOf(cls);
      expect(err.code).toBe(code);
      expect(KUBERNETES_COST_ERROR_CODES).toContain(code);
    }
  });
});
