import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/**
 * Goals: say what you want (stop dev VMs at night, right-size, stop idle VMs,
 * remove old storage) and Pantech proposes the changes, each with its monthly
 * effect and risk, for a person who may make that change to approve. Nothing
 * runs without asking unless the goal's `approval_mode` allows it, and a
 * delete always needs a person. Every write but `draft` carries an
 * Idempotency-Key, reused by its retries.
 */
export class Goals extends APIResource {
  /** The changes goals propose: list, approve and reject them. */
  readonly proposals: GoalProposals = new GoalProposals(this._client);

  /**
   * The organization's goals, newest first: the whole list (at most 20), so
   * `next_cursor` is always null. Only goals the key's member may read
   * (`goals:Read`) are listed.
   */
  list(options?: RequestOptions): Promise<R<"listGoals">> {
    return this._get("/goals", undefined, options);
  }

  /**
   * Sets a goal: a `kind` (`stop_on_schedule`, `rightsize`, `stop_idle`,
   * `cleanup_storage`), its `template` and an `approval_mode` (default
   * `ask_every_change`). Pantech evaluates it every 15 minutes and proposes
   * changes. Needs `goals:Create` and every permission its kind can use. An
   * organization has at most 20 goals (`403 GOAL_LIMIT_REACHED`).
   */
  create(body: B<"createGoal">, options?: RequestOptions): Promise<R<"createGoal">> {
    return this._post("/goals", body, options);
  }

  /**
   * Turns one sentence ("stop my dev VMs at 7pm on weekdays") into a goal for
   * you to confirm, with `approval_mode` always `ask_every_change`. It creates
   * nothing, so it sends no Idempotency-Key: pass the answer to `create` once
   * it is right. `422 GOAL_DRAFT_INVALID` when the sentence could not be
   * turned into a goal; `503 GOAL_PLANNER_UNAVAILABLE` when drafting is not
   * available (everything else about goals still works). An organization may
   * draft 5 goals a minute and 100 a day: past that it is `429 RATE_LIMITED`
   * (a `RateLimitError` with `retryAfterSeconds`). A wait of up to a minute is
   * retried for you; a longer one is thrown at once. Needs `goals:Create`.
   */
  draft(body: B<"draftGoal">, options?: RequestOptions): Promise<R<"draftGoal">> {
    return this._post("/goals/draft", body, options, { noIdempotencyKey: true });
  }

  /** One goal. A paused goal says why in `paused_reason` (and `paused_action`). */
  get(goalId: string, options?: RequestOptions): Promise<R<"getGoal">> {
    return this._get(path`/goals/${goalId}`, undefined, options);
  }

  /**
   * Pauses (`status: "paused"`) or resumes (`status: "active"`) a goal, or
   * changes its `approval_mode`. Only the goal's creator may let it run
   * changes without asking (`403 GOAL_MODE_CREATOR_ONLY`). A goal whose
   * `paused_reason` is `paused_by_pantech` is resumed only by Pantech support
   * (`409 GOAL_PAUSED_BY_PANTECH`). Needs `goals:Update`.
   */
  update(goalId: string, body: B<"updateGoal">, options?: RequestOptions): Promise<R<"updateGoal">> {
    return this._patch(path`/goals/${goalId}`, body, options);
  }

  /**
   * Deletes a goal. Its open proposals are withdrawn; proposals already
   * approved run to their end. Needs `goals:Delete`, and an AI app's key the
   * `delete` scope.
   */
  delete(goalId: string, options?: RequestOptions): Promise<void> {
    return this._delete(path`/goals/${goalId}`, options);
  }
}

export class GoalProposals extends APIResource {
  /**
   * One page of a goal's proposals, newest first, in every state. `approvable`
   * is true for an open proposal that can be approved now; `new_instance`
   * proposals are advice and never are.
   */
  list(goalId: string, params: L<"listGoalProposals"> = {}, options?: RequestOptions): Promise<R<"listGoalProposals">> {
    return this._get(path`/goals/${goalId}/proposals`, params, options);
  }

  /** Every proposal of a goal, following `next_cursor` page by page. */
  listAll(
    goalId: string,
    params: LA<"listGoalProposals"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listGoalProposals">> {
    return this._listAll(path`/goals/${goalId}/proposals`, params, options);
  }

  /**
   * Approves one proposal at the `version` you read and runs it at once
   * through the resource's own operation, as the key's member. The answer is
   * the proposal: `running` with its `operation_id`, `failed` with a
   * `failure_code`, or still `approved` when the operation could not be asked
   * for yet. Needs `goals:Approve` and the change's own permission on the
   * resource; a delete approved with an AI app's key also needs its `delete`
   * scope (`403 INSUFFICIENT_SCOPE`). `409 PROPOSAL_STALE`, `PROPOSAL_EXPIRED`,
   * `PROPOSAL_ALREADY_DECIDED` or `PROPOSAL_NOT_APPROVABLE` when it cannot be
   * approved; `409 GOAL_PAUSED_BY_PANTECH` when Pantech paused its goal;
   * `409 CONFLICT` when it changed while its operation was asked for (read it
   * again). `monthly_effect` is null when it cannot be priced or the key's
   * member may not read billing (`billing:Read`).
   */
  approve(
    proposalId: string,
    body: B<"approveGoalProposal">,
    options?: RequestOptions,
  ): Promise<R<"approveGoalProposal">> {
    return this._post(path`/goal-proposals/${proposalId}/approve`, body, options);
  }

  /**
   * Closes an open proposal without running it. The same change for the same
   * resource is not proposed again that week; a stop or a resize is proposed
   * at most once a week for an instance, and other changes come back sooner
   * only when the resource itself changed. Needs what approving it would.
   */
  reject(proposalId: string, options?: RequestOptions): Promise<R<"rejectGoalProposal">> {
    return this._post(path`/goal-proposals/${proposalId}/reject`, {}, options);
  }
}
