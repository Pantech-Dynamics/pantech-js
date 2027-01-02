import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/**
 * Monitoring and alerts (Pantech Pro): the alerts your rules fired and the
 * tests you sent. Every call answers `402 PRO_REQUIRED`
 * (PaymentRequiredError) when the organization is not on Pantech Pro, after
 * the permission check (`alerts:Read`, or `alerts:Manage` for a change).
 */
export class Alerts extends APIResource {
  /** The rules that fire alerts: one per type. */
  readonly rules: AlertRules = new AlertRules(this._client);

  /** One page of alerts, newest first, each with a plain-English `summary` and `suggested_action`. */
  list(params: L<"listAlerts"> = {}, options?: RequestOptions): Promise<R<"listAlerts">> {
    return this._get("/alerts", params, options);
  }

  listAll(params: LA<"listAlerts"> = {}, options?: RequestOptions): AsyncGenerator<I<"listAlerts">> {
    return this._listAll("/alerts", params, options);
  }

  /** Marks the alert seen. Acknowledging again keeps the first time and person. */
  acknowledge(alertId: string, options?: RequestOptions): Promise<R<"acknowledgeAlert">> {
    return this._post(path`/alerts/${alertId}/acknowledge`, undefined, options);
  }
}

/**
 * Alert rules: `vm_burst`, `delete_burst`, `spend_spike`,
 * `sign_in_new_country`, `failed_sign_ins`, `api_key_new_location`,
 * `team_change`, `risky_network` and `high_egress`, one rule per type.
 * Alerts only tell: nothing is ever blocked or changed. The API does not
 * replay these writes by Idempotency-Key, so testing and deleting are sent
 * once.
 */
export class AlertRules extends APIResource {
  /**
   * Every rule (the list is returned whole, `next_cursor` is always null),
   * and `database_alert_rules`: database alert rules stay on each database
   * (`databases.listAlerts`).
   */
  list(options?: RequestOptions): Promise<R<"listAlertRules">> {
    return this._get("/alert-rules", undefined, options);
  }

  /**
   * Adds a rule. Left out: enabled, email and inbox to the owners and admins,
   * a 60-minute cooldown. A second rule of the same type is a
   * `409 ALERT_RULE_EXISTS` (ConflictError), and so is a retried create that
   * had succeeded: then list the rules to find it.
   */
  create(body: B<"createAlertRule">, options?: RequestOptions): Promise<R<"createAlertRule">> {
    return this._post("/alert-rules", body, options);
  }

  /**
   * Changes a rule (`PATCH`). Fields left out keep their value and
   * `parameters` is merged onto the rule's, but `channels` replaces the
   * rule's channels as a whole: a boolean left out becomes false and a
   * missing `email_recipients` becomes empty (the owners and admins). To
   * change one channel, send the rule's full `channels` with that change.
   * Any change starts the rule over: it is no longer firing and only events
   * from now on count.
   */
  update(alertRuleId: string, body: B<"updateAlertRule">, options?: RequestOptions): Promise<R<"updateAlertRule">> {
    return this._patch(path`/alert-rules/${alertRuleId}`, body, options);
  }

  /** Deletes the rule; its past alerts stay. A repeat after it is gone is a `404`: treat that as done. */
  delete(alertRuleId: string, options?: RequestOptions): Promise<void> {
    return this._delete(path`/alert-rules/${alertRuleId}`, options, { noRetry: true });
  }

  /**
   * Sends a test alert through the rule's channels (email, inbox and
   * `alert.fired` with `test: true` to subscribed webhooks) and returns it.
   * Each call sends another, so it is sent once. At most one a minute per
   * rule: sooner is a `429 ALERT_TEST_TOO_SOON` (RateLimitError, with
   * `retryAfterSeconds`), thrown at once rather than waited out.
   */
  test(alertRuleId: string, options?: RequestOptions): Promise<R<"testAlertRule">> {
    return this._post(path`/alert-rules/${alertRuleId}/test`, undefined, options, {
      noRetry: true,
      noRetryCodes: ["ALERT_TEST_TOO_SOON"],
    });
  }
}
