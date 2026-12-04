// Prints what each running instance costs, whether its plan fits, and what a
// better-fitting plan would change on the bill. It only reads.
//
//   PANTECH_API_KEY=PAN_… node examples/right-size.ts
import { type InstanceInsightMoney, isPantechError, Pantech } from "@pantechdynamic/sdk";

const client = new Pantech();

const money = (m: InstanceInsightMoney | null) =>
  m ? `${m.currency} ${(m.amount_minor / 100).toFixed(2)}` : "(no price)";

for await (const vm of client.instances.listAll()) {
  if (vm.observed_state !== "running") continue;
  try {
    const s = await client.instances.sizing(vm.id);
    console.log(`${vm.name.padEnd(24)} ${money(s.monthly_price)} a month on ${s.plan.name}: ${s.reason}`);
    if (s.suggestion) {
      const how = s.suggestion.how === "resize" ? "resize it" : "create a new instance and move to it";
      console.log(
        `${"".padEnd(24)} ${s.suggestion.plan.name} would cost ${money(s.suggestion.monthly_price)} a month: ${how}`,
      );
    }
  } catch (err) {
    if (!isPantechError(err)) throw err;
    console.error(`${vm.name}: ${err.message}`);
  }
}
