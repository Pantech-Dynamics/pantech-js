import { describe, expect, it } from "vitest";
import {
  ConflictError,
  GOAL_ERROR_CODES,
  type GoalProposal,
  InternalServerError,
  isPantechError,
  RateLimitError,
  ValidationError,
} from "../src/index.ts";
import { json, mockClient, problem } from "./helpers.ts";

const retryNow = { "retry-after": "0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const template = {
  instances: { all: false, instance_ids: [], tag_key: "env", tag_value: "dev" },
  schedule: {
    stop_at: "19:00",
    start_at: "07:30",
    time_zone: "Africa/Lagos",
    days: ["mon", "tue", "wed", "thu", "fri"],
  },
  volumes: false,
  snapshots: false,
};

const goal = {
  id: "goal_1",
  name: "Dev VMs at night",
  kind: "stop_on_schedule",
  template,
  approval_mode: "ask_every_change",
  status: "active",
  paused_reason: null,
  paused_action: null,
  created_by: "usr_1",
  created_at: "2026-12-06T10:00:00Z",
  updated_at: "2026-12-06T10:00:00Z",
  version: 1,
};

const proposal = (id: string, extra: Partial<GoalProposal> = {}): GoalProposal => ({
  id,
  goal_id: "goal_1",
  change: "stop_instance",
  resource: { type: "instance", id: "vm_1", name: "dev-api" },
  current: "running",
  proposed: "stopped",
  target_plan: null,
  monthly_effect: { amount_minor: -850_000, currency: "NGN" },
  risk: "low",
  state: "open",
  approvable: true,
  expires_at: "2026-12-07T19:00:00Z",
  decided_by: null,
  decided_at: null,
  auto_approved: false,
  operation_id: null,
  failure_code: null,
  created_at: "2026-12-06T19:00:00Z",
  updated_at: "2026-12-06T19:00:00Z",
  version: 1,
  ...extra,
});

const route = (c: { method: string; url: URL } | undefined) => `${c?.method} ${c?.url.pathname}${c?.url.search}`;

describe("goals", () => {
  it("lists the organization's goals", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [goal], next_cursor: null }));
    const page = await client.goals.list();
    expect(route(calls[0])).toBe("GET /public/v1/goals");
    expect(page.data[0]?.template.schedule?.stop_at).toBe("19:00");
    expect(page.next_cursor).toBeNull();
    expect(calls[0]?.headers.get("idempotency-key")).toBeNull();
  });

  it("creates a goal with a generated Idempotency-Key", async () => {
    const { client, calls } = mockClient(() => json(201, goal, { location: "/public/v1/goals/goal_1" }));
    const body = {
      name: "Dev VMs at night",
      kind: "stop_on_schedule" as const,
      template: { instances: { tag_key: "env", tag_value: "dev" }, schedule: { stop_at: "19:00", start_at: "07:30" } },
    };
    const g = await client.goals.create(body);
    expect(route(calls[0])).toBe("POST /public/v1/goals");
    expect(calls[0]?.body).toEqual(body);
    expect(calls[0]?.headers.get("idempotency-key")).toMatch(UUID);
    expect(g.id).toBe("goal_1");
  });

  it("reuses the same Idempotency-Key when it retries a create", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0 ? problem(503, "GOALS_UNAVAILABLE", "Try again later.", {}) : json(201, goal),
    );
    await client.goals.create({ name: "n", kind: "stop_idle", template: { instances: { all: true } } });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.headers.get("idempotency-key")).toBe(calls[1]?.headers.get("idempotency-key"));
  });

  it("drafts a goal from a sentence without an Idempotency-Key", async () => {
    const draft = { name: "Dev VMs at night", kind: "stop_on_schedule", template, approval_mode: "ask_every_change" };
    const { client, calls } = mockClient(() => json(200, draft));
    const d = await client.goals.draft({ sentence: "Stop my dev VMs at 7pm on weekdays" });
    expect(route(calls[0])).toBe("POST /public/v1/goals/draft");
    expect(calls[0]?.body).toEqual({ sentence: "Stop my dev VMs at 7pm on weekdays" });
    expect(calls[0]?.headers.get("idempotency-key")).toBeNull();
    expect(d.approval_mode).toBe("ask_every_change");
  });

  it("does not retry a draft past the organization's daily bound", async () => {
    const draft = { name: "n", kind: "stop_idle", template, approval_mode: "ask_every_change" };
    const limited = (after: string) =>
      new Response(JSON.stringify({ status: 429, code: "RATE_LIMITED", detail: "Too many goal drafts." }), {
        status: 429,
        headers: { "content-type": "application/problem+json", "retry-after": after },
      });
    const daily = mockClient((_, i) => (i === 0 ? limited("3600") : json(200, draft)));
    const err = await daily.client.goals.draft({ sentence: "stop idle VMs" }).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.code).toBe("RATE_LIMITED");
    expect(err.retryAfterSeconds).toBe(3600);
    expect(daily.calls).toHaveLength(1);

    const short = mockClient((_, i) => (i === 0 ? limited("0") : json(200, draft)));
    await expect(short.client.goals.draft({ sentence: "stop idle VMs" })).resolves.toMatchObject({ kind: "stop_idle" });
    expect(short.calls).toHaveLength(2);
    expect(short.calls.every((c) => c.headers.get("idempotency-key") === null)).toBe(true);
  });

  it("refuses a dot-segment id before sending anything", async () => {
    const { client, calls } = mockClient(() => json(200, goal));
    for (const id of [".", ".."]) {
      await expect((async () => client.goals.get(id))()).rejects.toThrow("not a valid resource id");
      await expect((async () => client.goals.delete(id))()).rejects.toThrow("not a valid resource id");
      await expect((async () => client.goals.proposals.approve(id, { version: 1 }))()).rejects.toThrow(
        "not a valid resource id",
      );
    }
    expect(calls).toHaveLength(0);
  });

  it("refuses to resume a goal Pantech paused", async () => {
    const paused = { ...goal, status: "paused", paused_reason: "paused_by_pantech", version: 2 };
    const { client, calls } = mockClient((c) =>
      c.method === "PATCH"
        ? problem(409, "GOAL_PAUSED_BY_PANTECH", "Pantech paused this goal, and only Pantech support resumes it.")
        : json(200, paused),
    );
    expect((await client.goals.get("goal_1")).paused_reason).toBe("paused_by_pantech");
    const err = await client.goals.update("goal_1", { status: "active" }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, "GOAL_PAUSED_BY_PANTECH")).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("gets, updates and deletes a goal", async () => {
    const paused = { ...goal, status: "paused", paused_reason: "paused_by_member", version: 2 };
    const { client, calls } = mockClient((c) => {
      if (c.method === "DELETE") return new Response(null, { status: 204 });
      return json(200, c.method === "PATCH" ? paused : goal);
    });
    expect((await client.goals.get("goal_1")).status).toBe("active");
    const updated = await client.goals.update("goal_1", { status: "paused" });
    expect(updated.paused_reason).toBe("paused_by_member");
    await expect(client.goals.delete("goal_1")).resolves.toBeUndefined();
    expect(calls.map(route)).toEqual([
      "GET /public/v1/goals/goal_1",
      "PATCH /public/v1/goals/goal_1",
      "DELETE /public/v1/goals/goal_1",
    ]);
    expect(calls[1]?.body).toEqual({ status: "paused" });
    expect(calls[1]?.headers.get("idempotency-key")).toMatch(UUID);
    expect(calls[2]?.headers.get("idempotency-key")).toMatch(UUID);
  });

  it("surfaces GOAL_MODE_CREATOR_ONLY and GOAL_LIMIT_REACHED as conflicts", async () => {
    const mode = mockClient(() => problem(409, "GOAL_MODE_CREATOR_ONLY", "Only the goal's creator can do this."));
    const err = await mode.client.goals.update("goal_1", { approval_mode: "allow_all" }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, "GOAL_MODE_CREATOR_ONLY")).toBe(true);
    const limit = mockClient(() => problem(409, "GOAL_LIMIT_REACHED", "Delete one first."));
    const err2 = await limit.client.goals
      .create({ name: "n", kind: "rightsize", template: { instances: { all: true } } })
      .catch((e) => e);
    expect(err2.code).toBe("GOAL_LIMIT_REACHED");
  });

  it("surfaces a draft the planner could not make, and a planner that is unavailable", async () => {
    const invalid = mockClient(() => problem(422, "GOAL_DRAFT_INVALID", "Say it another way."));
    const err = await invalid.client.goals.draft({ sentence: "make it cheaper" }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.code).toBe("GOAL_DRAFT_INVALID");
    const down = mockClient(() => problem(503, "GOAL_PLANNER_UNAVAILABLE", "Not available right now."), {
      maxRetries: 0,
    });
    const err2 = await down.client.goals.draft({ sentence: "stop idle VMs" }).catch((e) => e);
    expect(err2).toBeInstanceOf(InternalServerError);
    expect(isPantechError(err2, "GOAL_PLANNER_UNAVAILABLE")).toBe(true);
  });

  it("names every goal error code", () => {
    expect([...GOAL_ERROR_CODES].sort()).toEqual(
      [
        "GOAL_LIMIT_REACHED",
        "GOAL_MODE_CREATOR_ONLY",
        "PROPOSAL_STALE",
        "PROPOSAL_EXPIRED",
        "PROPOSAL_ALREADY_DECIDED",
        "PROPOSAL_NOT_APPROVABLE",
        "GOAL_PAUSED_BY_PANTECH",
        "CONFLICT",
        "IDEMPOTENCY_CONFLICT",
        "VALIDATION_FAILED",
        "GOAL_DRAFT_INVALID",
        "GOAL_PLANNER_UNAVAILABLE",
        "GOALS_UNAVAILABLE",
      ].sort(),
    );
  });
});

describe("goals.proposals", () => {
  it("lists a page with a cursor and limit", async () => {
    const { client, calls } = mockClient(() => json(200, { data: [proposal("gprop_1")], next_cursor: "c2" }));
    const page = await client.goals.proposals.list("goal_1", { limit: 10, cursor: "c1" });
    expect(route(calls[0])).toBe("GET /public/v1/goals/goal_1/proposals?limit=10&cursor=c1");
    expect(page.data[0]?.monthly_effect?.amount_minor).toBe(-850_000);
    expect(page.next_cursor).toBe("c2");
  });

  it("keeps a hidden monthly effect null, not zero", async () => {
    const { client } = mockClient(() =>
      json(200, { data: [proposal("gprop_1", { monthly_effect: null })], next_cursor: null }),
    );
    const page = await client.goals.proposals.list("goal_1");
    expect(page.data[0]?.monthly_effect).toBeNull();
  });

  it("sends a new Idempotency-Key for each approval", async () => {
    const { client, calls } = mockClient(() => json(200, proposal("gprop_1", { state: "running" })));
    await client.goals.proposals.approve("gprop_1", { version: 1 });
    await client.goals.proposals.approve("gprop_1", { version: 2 });
    const [a, b] = calls.map((c) => c.headers.get("idempotency-key"));
    expect(a).toMatch(UUID);
    expect(b).toMatch(UUID);
    expect(a).not.toBe(b);
  });

  it("follows next_cursor in listAll", async () => {
    const pages = [
      { data: [proposal("gprop_1"), proposal("gprop_2")], next_cursor: "c2" },
      { data: [proposal("gprop_3", { change: "new_instance", approvable: false })], next_cursor: null },
    ];
    const { client, calls } = mockClient((_, i) => json(200, pages[i]));
    const ids: string[] = [];
    for await (const p of client.goals.proposals.listAll("goal_1")) ids.push(p.id);
    expect(ids).toEqual(["gprop_1", "gprop_2", "gprop_3"]);
    expect(calls[1]?.url.searchParams.get("cursor")).toBe("c2");
  });

  it("approves at the version read, with a generated Idempotency-Key", async () => {
    const running = proposal("gprop_1", { state: "running", approvable: false, operation_id: "op_1", version: 2 });
    const { client, calls } = mockClient(() => json(200, running));
    const p = await client.goals.proposals.approve("gprop_1", { version: 1 });
    expect(route(calls[0])).toBe("POST /public/v1/goal-proposals/gprop_1/approve");
    expect(calls[0]?.body).toEqual({ version: 1 });
    expect(calls[0]?.headers.get("idempotency-key")).toMatch(UUID);
    expect([p.state, p.operation_id]).toEqual(["running", "op_1"]);
  });

  it("uses the caller's Idempotency-Key when given", async () => {
    const { client, calls } = mockClient(() => json(200, proposal("gprop_1", { state: "running" })));
    await client.goals.proposals.approve("gprop_1", { version: 1 }, { idempotencyKey: "approve-gprop_1-v1" });
    expect(calls[0]?.headers.get("idempotency-key")).toBe("approve-gprop_1-v1");
  });

  it("rejects a proposal with an empty body", async () => {
    const { client, calls } = mockClient(() =>
      json(200, proposal("gprop_1", { state: "rejected", approvable: false })),
    );
    const p = await client.goals.proposals.reject("gprop_1");
    expect(route(calls[0])).toBe("POST /public/v1/goal-proposals/gprop_1/reject");
    expect(calls[0]?.body).toEqual({});
    expect(calls[0]?.headers.get("idempotency-key")).toMatch(UUID);
    expect(p.state).toBe("rejected");
  });

  it.each([
    "PROPOSAL_STALE",
    "PROPOSAL_EXPIRED",
    "PROPOSAL_ALREADY_DECIDED",
    "PROPOSAL_NOT_APPROVABLE",
    "GOAL_PAUSED_BY_PANTECH",
    "CONFLICT",
    "IDEMPOTENCY_CONFLICT",
  ] as const)("surfaces %s as a ConflictError", async (code) => {
    const { client, calls } = mockClient(() => problem(409, code, "Cannot approve this proposal."));
    const err = await client.goals.proposals.approve("gprop_1", { version: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect(isPantechError(err, code)).toBe(true);
    expect(GOAL_ERROR_CODES).toContain(err.code);
    expect(calls).toHaveLength(1);
  });

  it("surfaces VALIDATION_FAILED with its field errors", async () => {
    const { client } = mockClient(() =>
      problem(422, "VALIDATION_FAILED", "The request is not valid.", {
        errors: [{ field: "version", code: "MINIMUM", message: "must be 1 or more" }],
      }),
    );
    const err = await client.goals.proposals.approve("gprop_1", { version: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.errors[0]?.field).toBe("version");
  });

  it("retries GOALS_UNAVAILABLE with the same Idempotency-Key", async () => {
    const { client, calls } = mockClient((_, i) =>
      i === 0
        ? new Response(JSON.stringify({ code: "GOALS_UNAVAILABLE", detail: "Try again later." }), {
            status: 503,
            headers: { "content-type": "application/problem+json", ...retryNow },
          })
        : json(200, proposal("gprop_1", { state: "running" })),
    );
    await client.goals.proposals.approve("gprop_1", { version: 1 });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.headers.get("idempotency-key")).toBe(calls[1]?.headers.get("idempotency-key"));
  });
});
