import type { RequestOptions } from "../client.js";
import { APIResource } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/** Your credit, and whether it covers your next invoice. */
export class Billing extends APIResource {
  readonly credit: Credit = new Credit(this._client);
  readonly receipts: Receipts = new Receipts(this._client);
  /** Billed charges as FinOps FOCUS 1.2 rows, for any FOCUS-aware cost tool. */
  readonly focus: FocusExports = new FocusExports(this._client);
}

export class FocusExports extends APIResource {
  /**
   * A calendar month's billed charges as FOCUS 1.2 rows: `month` is
   * `YYYY-MM` in UTC, not in the future (`400 INVALID_MONTH` otherwise). Each
   * row is keyed by FOCUS column, a column that does not apply is left out,
   * and every value is a string; amounts are decimals in the major unit of
   * your billing currency (`"12.50"`). The current month holds what has been
   * billed so far.
   */
  get(month: string, options?: RequestOptions): Promise<R<"getFocusExport">> {
    return this._get("/billing/focus", { month, format: "json" }, options);
  }

  /**
   * The same month as FOCUS CSV, ready to load into a cost tool: the header
   * row is the FOCUS columns in specification order, and a column that does
   * not apply is an empty field.
   */
  csv(month: string, options?: RequestOptions): Promise<string> {
    return this._request(
      "GET",
      "/billing/focus",
      { query: { month, format: "csv" }, responseType: "text" },
      { ...options, headers: { Accept: "text/csv", ...options?.headers } },
    );
  }
}

export class Credit extends APIResource {
  readonly purchases: CreditPurchases = new CreditPurchases(this._client);

  /** Your credit balance and whether it covers the next invoice. */
  get(options?: RequestOptions): Promise<R<"getCredit">> {
    return this._get("/billing/credit", undefined, options);
  }
}

export class CreditPurchases extends APIResource {
  /** Creates a payment link that adds credit: send its `checkout_url` to whoever pays. */
  create(body: B<"createCreditPurchase">, options?: RequestOptions): Promise<R<"createCreditPurchase">> {
    return this._post("/billing/credit/purchases", body, options);
  }

  get(purchaseId: string, options?: RequestOptions): Promise<R<"getCreditPurchase">> {
    return this._get(path`/billing/credit/purchases/${purchaseId}`, undefined, options);
  }
}

export class Receipts extends APIResource {
  list(params: L<"listReceipts"> = {}, options?: RequestOptions): Promise<R<"listReceipts">> {
    return this._get("/billing/receipts", params, options);
  }

  listAll(params: LA<"listReceipts"> = {}, options?: RequestOptions): AsyncGenerator<I<"listReceipts">> {
    return this._listAll("/billing/receipts", params, options);
  }

  get(receiptId: string, options?: RequestOptions): Promise<R<"getReceipt">> {
    return this._get(path`/billing/receipts/${receiptId}`, undefined, options);
  }

  /** The receipt as a PDF document. */
  getPdf(receiptId: string, options?: RequestOptions): Promise<ArrayBuffer> {
    return this._request("GET", path`/billing/receipts/${receiptId}/pdf`, { responseType: "arrayBuffer" }, options);
  }
}
