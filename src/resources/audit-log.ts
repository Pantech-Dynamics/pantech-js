import type { RequestOptions, TextWithHeaders } from "../client.js";
import { APIResource } from "../resource.js";
import type { ItemOf as I, ListParams as L, ListAllParams as LA, QueryOf as Q, ResponseOf as R } from "../types.js";

/** One page of the audit log as CSV. */
export interface AuditLogExport {
  /** The CSV text, header row first, exactly as the API sent it. */
  csv: string;
  /** Send back as `cursor` (with the same filters) for the next page; empty on the last. */
  next_cursor: string;
}

/**
 * The organization's audit log (Pantech Pro): members' sign-ins, account
 * security changes (passwords, two-factor, passkeys, sessions signed out)
 * and every change made through the console and the API, newest first, for
 * 13 months. Only the time the organization had Pantech Pro (paid or granted
 * months and the grace days after them) is shown.
 *
 * The key's member needs `audit_logs:Read` (owners and admins have it; a
 * member needs a policy that names it, since `*:Read` does not), and the key's
 * own policy must name `audit_logs:Read`: a key with no policy, even an
 * owner's, cannot read it (`403`). Then the organization must have Pantech
 * Pro, else `402 PRO_REQUIRED` (PaymentRequiredError); while Pro's renewal is
 * unpaid and in its grace days the log waits for the renewal with
 * `402 PRO_RENEWAL_REQUIRED` (the error carries `graceUntil` and the
 * amounts). After Pro lapses it stays readable for the time Pro covered.
 */
export class AuditLog extends APIResource {
  /**
   * One page: `{ data, next_cursor }`, `next_cursor` null on the last.
   * Filters combine with AND; `from` (inclusive) and `to` (exclusive) are
   * RFC 3339 times, and `kind` is `action`, `sign_in` or `account_security`.
   */
  list(params: L<"listAuditLog"> = {}, options?: RequestOptions): Promise<R<"listAuditLog">> {
    return this._get("/audit-log", params, options);
  }

  /** Every row matching the filters, fetching the next page only when the caller gets that far. */
  listAll(params: LA<"listAuditLog"> = {}, options?: RequestOptions): AsyncGenerator<I<"listAuditLog">> {
    return this._listAll("/audit-log", params, options);
  }

  /**
   * Up to `limit` rows (1 to 5000, default 5000) as CSV, with the same filters
   * as `list`, and the cursor of the next page from the `Pantech-Next-Cursor`
   * header (empty on the last). Cells a spreadsheet would read as a formula
   * come prefixed with `'`. The CSV is returned as is, not parsed.
   */
  async export(params: Q<"exportAuditLog"> = {}, options?: RequestOptions): Promise<AuditLogExport> {
    const res = await this._request<TextWithHeaders>(
      "GET",
      "/audit-log/export",
      { query: params, responseType: "textWithHeaders" },
      { ...options, headers: { Accept: "text/csv", ...options?.headers } },
    );
    return { csv: res.text, next_cursor: res.headers.get("pantech-next-cursor") ?? "" };
  }

  /**
   * Every page of the CSV export, one {@link AuditLogExport} at a time, until
   * the last. Each page starts with its own header row.
   */
  async *exportAll(
    params: Omit<Q<"exportAuditLog">, "cursor"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<AuditLogExport, void, undefined> {
    let cursor: string | undefined;
    const seen = new Set<string>();
    for (;;) {
      const page = await this.export({ ...params, cursor }, options);
      yield page;
      if (!page.next_cursor || seen.has(page.next_cursor)) return;
      seen.add(page.next_cursor);
      cursor = page.next_cursor;
    }
  }
}
