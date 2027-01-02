import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/**
 * Monitoring and alerts (Pantech Pro): the alerts your rules fired and the
 * tests you sent. After the permission check (`alerts:Read`, or
 * `alerts:Manage` for a change), a call answers `402` (PaymentRequiredError)
 * with `PRO_REQUIRED` when the organization has never had Pantech Pro, a
 * suspension pauses it, or (for a change) Pro has lapsed, and with
 * `PRO_RENEWAL_REQUIRED` while Pro's renewal is unpaid and in its grace days
 * (the error carries `graceUntil` and the amounts). After a lapse, reads keep
 * working for the time Pro covered.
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

  /**
   * Marks the alert seen. Acknowledging again keeps the first time and
   * person. Sent once: the API does not replay it by Idempotency-Key.
   */
  acknowledge(alertId: string, options?: RequestOptions): Promise<R<"acknowledgeAlert">> {
    return this._post(path`/alerts/${alertId}/acknowledge`, undefined, options, { noRetry: true });
  }
}

/**
 * Alert rules: `vm_burst`, `delete_burst`, `spend_spike`,
 * `sign_in_new_country`, `failed_sign_ins`, `api_key_new_location`,
 * `team_change`, `risky_network` and `high_egress`, one rule per type.
 * Alerts only tell: nothing is ever blocked or changed. Creating replays
 * by Idempotency-Key, so it is retried as usual; the API does not replay
 * changing, deleting or testing a rule, so those are sent once.
 */
export class AlertRules extends APIResource {
  /**
   * Every rule (the list is returned whole, `next_cursor` is always null),
   * `alert_types` (the catalogue of types with their parameters, defaults
   * and ranges) and `database_alert_rules`: database alert rules stay on
   * each database (`databases.listAlerts`).
   */
  list(options?: RequestOptions): Promise<R<"listAlertRules">> {
    return this._get("/alert-rules", undefined, options);
  }

  /** One rule. `404 ALERT_RULE_NOT_FOUND` (NotFoundError) when there is none with this id. */
  get(alertRuleId: string, options?: RequestOptions): Promise<R<"getAlertRule">> {
    return this._get(path`/alert-rules/${alertRuleId}`, undefined, options);
  }

  /**
   * Adds a rule. Left out: enabled, email and inbox to the owners and admins,
   * a 60-minute cooldown. A second rule of the same type is a
   * `409 ALERT_RULE_EXISTS` (ConflictError). A retry with the same
   * Idempotency-Key returns the rule the first attempt created.
   */
  create(body: B<"createAlertRule">, options?: RequestOptions): Promise<R<"createAlertRule">> {
    return this._post("/alert-rules", body, options);
  }

  /**
   * Changes a rule (`PATCH`). Fields left out keep their value and
   * `parameters` is merged onto the rule's, but `channels` replaces the
   * rule's channels as a whole: a boolean left out becomes false and a
   * missing `email_recipients` becomes empty (the owners and admins). To
   * change one channel, read the rule with `get` and send its full `channels`
   * with that change.
   * Any change starts the rule over: it is no longer firing and only events
   * from now on count. Sent once: the API does not replay it.
   */
  update(alertRuleId: string, body: B<"updateAlertRule">, options?: RequestOptions): Promise<R<"updateAlertRule">> {
    return this._request("PATCH", path`/alert-rules/${alertRuleId}`, { body, noRetry: true }, options);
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
