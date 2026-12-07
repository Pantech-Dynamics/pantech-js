import { describe, expect, it } from "vitest";
import { NotFoundError, PermissionDeniedError } from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const money = (amount_minor: number) => ({ amount_minor, currency: "NGN" });

const tooBig = {
  instance_id: "vm_1",
  plan: { id: "plan_4", name: "Business" },
  monthly_price: money(3_400_000),
  month_to_date: money(412_345),
  usage: {
    window_days: 7,
    cpu_avg_percent: 4.2,
    cpu_p95_percent: 11.8,
    memory_avg_percent: 18.5,
    memory_p95_percent: 22.4,
    disk_used_percent: 31,
  },
  verdict: "too_big",
  reason: "It uses at most 12% of its CPU and 22% of its memory.",
  suggestion: {
    plan: { id: "plan_2", name: "Starter" },
    monthly_price: money(1_700_000),
    monthly_difference: money(-1_700_000),
    how: "new_instance",
  },
  source: "measured_in_vm",
  as_of: "2026-12-04T10:00:00Z",
  partner_recommendation: false,
};

describe("instances.sizing", () => {
  it("returns the cost, the usage, the verdict and the suggestion", async () => {
    const { client, calls } = mockClient(() => json(200, tooBig));
    const s = await client.instances.sizing("vm_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/instances/vm_1/sizing");
    expect(s.verdict).toBe("too_big");
    expect(s.monthly_price?.amount_minor).toBe(3_400_000);
    expect(s.suggestion?.monthly_difference.amount_minor).toBe(-1_700_000);
    expect(s.suggestion?.how).toBe("new_instance");
  });

  it("has no suggestion when there is not enough data", async () => {
    const { client } = mockClient(() =>
      json(200, { ...tooBig, monthly_price: null, month_to_date: null, verdict: "not_enough_data", suggestion: null }),
    );
    const s = await client.instances.sizing("vm_1");
    expect([s.verdict, s.suggestion, s.month_to_date]).toEqual(["not_enough_data", null, null]);
  });

  it("says when a partner's recommendation produced or agreed with the advice", async () => {
    const { client } = mockClient(() => json(200, { ...tooBig, partner_recommendation: true }));
    const s = await client.instances.sizing("vm_1");
    expect(s.partner_recommendation).toBe(true);
  });

  it("has no suggestion for an idle instance", async () => {
    const { client } = mockClient(() =>
      json(200, { ...tooBig, verdict: "idle", reason: "It has done almost nothing for a week.", suggestion: null }),
    );
    const s = await client.instances.sizing("vm_1");
    expect([s.verdict, s.suggestion]).toEqual(["idle", null]);
  });

  it("rejects with the API's error", async () => {
    const missing = mockClient(() => problem(404, "RESOURCE_NOT_FOUND", "No instance with this id."));
    await expect(missing.client.instances.sizing("vm_9")).rejects.toBeInstanceOf(NotFoundError);
    const forbidden = mockClient(() => problem(403, "FORBIDDEN", "Not allowed."));
    await expect(forbidden.client.instances.activity("vm_1")).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});

describe("instances.activity", () => {
  it("returns what uses the instance now", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        as_of: "2026-12-04T10:00:00Z",
        cpu_percent: 93.4,
        memory_percent: 71,
        disk_percent: null,
        network_in_bps: 1_048_576,
        network_out_bps: 2048,
        programs: [{ name: "postgres", cpu_percent: 81.2, memory_mb: 912 }],
        source: "measured_in_vm",
      }),
    );
    const a = await client.instances.activity("vm_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/instances/vm_1/activity");
    expect([a.cpu_percent, a.disk_percent, a.programs[0]?.name]).toEqual([93.4, null, "postgres"]);
  });

  it("has null for everything that was not measured", async () => {
    const unknown = {
      cpu_percent: null,
      memory_percent: null,
      disk_percent: null,
      network_in_bps: null,
      network_out_bps: null,
    };
    const { client } = mockClient(() =>
      json(200, { as_of: "2026-12-04T10:00:00Z", ...unknown, programs: [], source: "measured_by_platform" }),
    );
    expect(await client.instances.activity("vm_1")).toMatchObject({ ...unknown, programs: [] });
  });
});
