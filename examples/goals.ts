// Drafts a goal from a sentence, creates it, and lists what it proposes.
//
//   PANTECH_API_KEY=PAN_… node examples/goals.ts "Stop my dev VMs at 7pm on weekdays and start them at 7:30"
//
// With PANTECH_APPROVE=1 it also approves every low-risk proposal that can be
// approved now, and waits for its operation. The key's member needs
// goals:Create (and goals:Approve with the change's own permission to approve).
import { type GoalProposal, isPantechError, Pantech } from "@pantechdynamic/sdk";

const sentence = process.argv[2];
if (!sentence) {
  console.error('Usage: node examples/goals.ts "<what you want, in one sentence>"');
  process.exit(2);
}

const client = new Pantech();

let draft: Awaited<ReturnType<typeof client.goals.draft>>;
try {
  draft = await client.goals.draft({ sentence });
} catch (err) {
  if (isPantechError(err, "GOAL_DRAFT_INVALID") || isPantechError(err, "GOAL_PLANNER_UNAVAILABLE")) {
    console.error(`${err.detail} Choose a kind and fill in its fields with goals.create instead.`);
    process.exit(1);
  }
  throw err;
}
console.log(`Draft: ${draft.name} (${draft.kind})`);

// A draft's template has every field, null where its kind takes none; send only the ones it sets.
const { instances, schedule, volumes, snapshots } = draft.template;
const goal = await client.goals.create({
  name: draft.name,
  kind: draft.kind,
  template: {
    ...(instances && {
      instances: instances.tag_key
        ? { tag_key: instances.tag_key, tag_value: instances.tag_value ?? "" }
        : instances.all
          ? { all: true }
          : { instance_ids: instances.instance_ids },
    }),
    ...(schedule && { schedule }),
    ...(volumes && { volumes }),
    ...(snapshots && { snapshots }),
  },
});
console.log(`Created ${goal.id}; Pantech evaluates it every 15 minutes.`);

// Whole minor units, never floats. Null means it cannot be priced, or the
// key's member may not read billing: it is hidden, not zero.
const money = (m: GoalProposal["monthly_effect"]) => {
  if (!m) return "hidden";
  const abs = Math.abs(m.amount_minor);
  const sign = m.amount_minor < 0 ? "-" : "";
  return `${m.currency} ${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")} a month`;
};

for await (const p of client.goals.proposals.listAll(goal.id)) {
  console.log(
    `${p.state.padEnd(8)} ${p.resource.name}: ${p.current} → ${p.proposed}, ${money(p.monthly_effect)}, ${p.risk}`,
  );
  if (process.env.PANTECH_APPROVE !== "1" || !p.approvable || p.risk !== "low") continue;
  try {
    const approved = await client.goals.proposals.approve(p.id, { version: p.version });
    if (approved.operation_id) await client.operations.wait(approved.operation_id);
    console.log(`  approved: ${approved.state}`);
  } catch (err) {
    if (isPantechError(err, "PROPOSAL_STALE")) console.log("  changed since it was read; list the proposals again");
    else throw err;
  }
}
