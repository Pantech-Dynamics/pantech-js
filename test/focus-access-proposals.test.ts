import { describe, expect, it } from "vitest";
import {
  BILLING_ERROR_CODES,
  isPantechError,
  MIGRATE_ERROR_CODES,
  MigrationProposalFailedError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const plan = {
  items: [
    {
      item_key: "instance:us-east-1:i-1",
      action: "move",
      pantech_plan_slug: "s-2vcpu-4gb",
      wave: 1,
      downtime_note: "A few minutes at cut-over.",
      monthly_saving_minor: 2150,
    },
    {
      item_key: "instance:us-east-1:i-2",
      action: "leave_behind",
      pantech_plan_slug: null,
      wave: 0,
      downtime_note: "",
      monthly_saving_minor: 900,
    },
  ],
  safety_summary: "Two small servers.",
  risks: ["One server has no recent backup."],
  customer_questions: ["Is i-2 still used?"],
  total_monthly_saving_minor: 3050,
  currency: "USD",
};

const proposal = (status: string, extra: Record<string, unknown> = {}) => ({
  id: "mpr_1",
  migration_id: "mig_1",
  status,
  failure_code: null,
  model: "planner-1",
  safety_level: "safe",
  rounds: 3,
  input_tokens: 1200,
  output_tokens: 340,
  proposal: status === "running" ? null : plan,
  created_at: "2026-12-01T10:00:00Z",
  completed_at: null,
  applied_at: null,
  ...extra,
});

describe("billing.focus", () => {
  it("gets a month's rows as JSON", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        month: "2026-11",
        focus_version: "1.2",
        columns: ["BilledCost", "BillingCurrency", "ChargeCategory"],
        rows: [
          { BilledCost: "12.50", BillingCurrency: "USD", ChargeCategory: "Usage" },
          { BilledCost: "-2.00", BillingCurrency: "USD", ChargeCategory: "Credit" },
        ],
      }),
    );
    const out = await client.billing.focus.get("2026-11");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/billing/focus");
    expect(calls[0]?.url.searchParams.get("month")).toBe("2026-11");
    expect(calls[0]?.url.searchParams.get("format")).toBe("json");
    expect(out.focus_version).toBe("1.2");
    expect(out.rows[1]?.ChargeCategory).toBe("Credit");
  });

  it("downloads the raw CSV", async () => {
    const csv = "BilledCost,BillingCurrency,ChargeCategory\n12.50,USD,Usage\n";
    const { client, calls } = mockClient(
      () =>
        new Response(csv, {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="pantech-focus-2026-11.csv"',
          },
        }),
    );
    const out = await client.billing.focus.csv("2026-11");
    expect(out).toBe(csv);
    expect(calls[0]?.headers.get("accept")).toBe("text/csv");
    expect(calls[0]?.url.searchParams.get("format")).toBe("csv");
    expect(calls[0]?.url.searchParams.get("month")).toBe("2026-11");
  });

  it("surfaces INVALID_MONTH", async () => {
    const { client } = mockClient(() => problem(400, "INVALID_MONTH", "month must be YYYY-MM."));
    const err = await client.billing.focus.get("2099-01").catch((e) => e);
    expect(isPantechError(err, "INVALID_MONTH")).toBe(true);
    expect(BILLING_ERROR_CODES).toContain("INVALID_MONTH");
  });
});

describe("instances.access", () => {
  it("gets the SSH and RDP sources", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        window_days: 7,
        available: true,
        since: "2026-11-24T10:00:00Z",
        until: "2026-12-01T10:00:00Z",
        sources: [
          {
            ip: "203.0.113.7",
            port: 22,
            service: "ssh",
            count: 41,
            first_seen: "2026-11-25T08:00:00Z",
            last_seen: "2026-12-01T09:00:00Z",
            country: "NG",
            network: "Example Net",
          },
        ],
      }),
    );
    const acc = await client.instances.access("vm_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/instances/vm_1/access");
    expect(acc.available).toBe(true);
    expect(acc.sources[0]?.service).toBe("ssh");
    expect(acc.sources[0]?.count).toBe(41);
  });
});

describe("migrate.migrations.proposals", () => {
  it("creates a proposal with an Idempotency-Key", async () => {
    const { client, calls } = mockClient(() => json(202, proposal("running")));
    const p = await client.migrate.migrations.proposals.create("mig_1", { idempotencyKey: "plan-1" });
    expect(p.status).toBe("running");
    expect(p.proposal).toBeNull();
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("POST /public/v1/migrations/mig_1/proposals");
    expect(calls[0]?.headers.get("idempotency-key")).toBe("plan-1");
  });

  it("lists proposals", async () => {
    const { client, calls } = mockClient(() =>
      json(200, {
        data: [proposal("proposed"), proposal("failed", { failure_code: "time_limit" })],
        next_cursor: null,
      }),
    );
    const out = await client.migrate.migrations.proposals.list("mig_1");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe("GET /public/v1/migrations/mig_1/proposals");
    expect(out.data).toHaveLength(2);
    expect(out.data[1]?.failure_code).toBe("time_limit");
  });

  it("gets a proposal with its plan", async () => {
    const { client, calls } = mockClient(() => json(200, proposal("proposed")));
    const p = await client.migrate.migrations.proposals.get("mig_1", "mpr_1");
    expect(calls[0]?.url.pathname).toBe("/public/v1/migrations/mig_1/proposals/mpr_1");
    expect(p.proposal?.total_monthly_saving_minor).toBe(3050);
    expect(p.proposal?.items[0]?.action).toBe("move");
    expect(p.proposal?.items[1]?.pantech_plan_slug).toBeNull();
  });

  it("applies a proposal", async () => {
    const { client, calls } = mockClient(() => json(200, proposal("applied")));
    const p = await client.migrate.migrations.proposals.apply("mig_1", "mpr_1");
    expect(p.status).toBe("applied");
    expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(
      "POST /public/v1/migrations/mig_1/proposals/mpr_1/apply",
    );
    expect(calls[0]?.headers.get("idempotency-key")).toBeTruthy();
  });

  it("surfaces MIGRATION_PROPOSAL_HELD on apply", async () => {
    const { client } = mockClient(() => problem(409, "MIGRATION_PROPOSAL_HELD", "The migration needs a review first."));
    const err = await client.migrate.migrations.proposals.apply("mig_1", "mpr_1").catch((e) => e);
    expect(isPantechError(err, "MIGRATION_PROPOSAL_HELD")).toBe(true);
    expect(err.status).toBe(409);
  });

  it("surfaces MIGRATE_PLANNER_UNAVAILABLE", async () => {
    const { client } = mockClient(() => problem(503, "MIGRATE_PLANNER_UNAVAILABLE", "Plan by hand."), {
      maxRetries: 0,
    });
    const err = await client.migrate.migrations.proposals.create("mig_1").catch((e) => e);
    expect(isPantechError(err, "MIGRATE_PLANNER_UNAVAILABLE")).toBe(true);
  });

  it("waits until the proposal is no longer running", async () => {
    const states = ["running", "running", "proposed"];
    const { client, calls } = mockClient((_, i) => json(200, proposal(states[i] as string)));
    const p = await client.migrate.migrations.proposals.wait("mig_1", "mpr_1", { pollIntervalMs: 1 });
    expect(p.status).toBe("proposed");
    expect(calls).toHaveLength(3);
  });

  it("resolves with a held proposal", async () => {
    const { client } = mockClient(() => json(200, proposal("held")));
    const p = await client.migrate.migrations.proposals.wait("mig_1", "mpr_1", { pollIntervalMs: 1 });
    expect(p.status).toBe("held");
  });

  it("rejects with MigrationProposalFailedError when it fails", async () => {
    const states = [proposal("running"), proposal("failed", { failure_code: "round_limit", proposal: null })];
    const { client } = mockClient((_, i) => json(200, states[i]));
    const err = await client.migrate.migrations.proposals.wait("mig_1", "mpr_1", { pollIntervalMs: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(MigrationProposalFailedError);
    expect(err.code).toBe("round_limit");
    expect((err.proposal as { id: string }).id).toBe("mpr_1");
  });
});

describe("migration review and estimates", () => {
  it("reads the review fields and the list price", async () => {
    const { client } = mockClient(() =>
      json(200, {
        id: "mig_1",
        risk_level: "review",
        risk_reasons: [{ code: "gpu_instances", message: "The plan includes GPU or accelerator servers.", count: 2 }],
        review_status: "pending",
        estimate: {
          source_list_priced: true,
          source_list_monthly_minor: 6074,
          source_list_servers: 1,
          source_list_unpriced: 0,
        },
      }),
    );
    const m = await client.migrate.migrations.get("mig_1");
    expect(m.risk_level).toBe("review");
    expect(m.review_status).toBe("pending");
    expect(m.risk_reasons[0]?.code).toBe("gpu_instances");
    expect(m.estimate?.source_list_monthly_minor).toBe(6074);
    expect(m.estimate?.source_list_hidden_reason).toBeUndefined();
  });

  it("says why a list price that was found is not given", async () => {
    const { client } = mockClient(() =>
      json(200, {
        id: "mig_1",
        estimate: {
          source_list_priced: false,
          source_list_monthly_minor: null,
          source_list_servers: 2,
          source_list_unpriced: 0,
          source_list_hidden_reason: "pantech_not_cheaper",
        },
      }),
    );
    const m = await client.migrate.migrations.get("mig_1");
    expect(m.estimate?.source_list_hidden_reason).toBe("pantech_not_cheaper");
    expect(m.estimate?.source_list_monthly_minor).toBeNull();
  });

  it("says why the source's bill that was read is not given", async () => {
    const { client } = mockClient(() =>
      json(200, {
        id: "mig_1",
        estimate: {
          source_known: true,
          source_monthly_minor: null,
          source_currency: "USD",
          source_months: 3,
          source_bill_hidden_reason: "pantech_not_cheaper",
        },
      }),
    );
    const m = await client.migrate.migrations.get("mig_1");
    expect(m.estimate?.source_bill_hidden_reason).toBe("pantech_not_cheaper");
    expect(m.estimate?.source_monthly_minor).toBeNull();
    expect([m.estimate?.source_known, m.estimate?.source_currency, m.estimate?.source_months]).toEqual([
      true,
      "USD",
      3,
    ]);
  });

  it("surfaces MIGRATION_REVIEW_REQUIRED on a move", async () => {
    const { client } = mockClient(() => problem(409, "MIGRATION_REVIEW_REQUIRED", "Pantech is reviewing the plan."));
    const err = await client.migrate.serverCopies
      .start("mig_1", { item_key: "instance:us-east-1:i-1" } as never)
      .catch((e) => e);
    expect(isPantechError(err, "MIGRATION_REVIEW_REQUIRED")).toBe(true);
    expect(MIGRATE_ERROR_CODES).toEqual(
      expect.arrayContaining([
        "MIGRATION_REVIEW_REQUIRED",
        "MIGRATION_REVIEW_REJECTED",
        "MIGRATE_PLANNER_UNAVAILABLE",
        "MIGRATION_PROPOSAL_HELD",
      ]),
    );
  });

  it("reads scan usage and security findings", async () => {
    const { client } = mockClient(() =>
      json(200, {
        id: "cs_1",
        status: "succeeded",
        security_findings: {
          source: "guardduty",
          findings: [{ type: "CryptoCurrency:EC2/BitcoinTool.B!DNS", count: 4, instances: 1 }],
        },
        inventory: {
          instances: [
            {
              id: "i-1",
              usage: {
                window_days: 14,
                samples: 336,
                cpu_average_percent: 12.5,
                cpu_p95_percent: 41.25,
                network_out_bytes_per_day: 1073741824,
                network_in_bytes_per_day: null,
                disk_read_bytes_per_day: 2048,
                disk_write_bytes_per_day: 4096,
                source: "cloudwatch",
              },
            },
          ],
        },
      }),
    );
    const s = await client.migrate.scans.get("cs_1", { include: "inventory" });
    expect(s.security_findings?.findings[0]?.count).toBe(4);
    expect(s.inventory?.instances[0]?.usage?.cpu_p95_percent).toBe(41.25);
    expect(s.inventory?.instances[0]?.usage?.network_in_bytes_per_day).toBeNull();
  });
});
