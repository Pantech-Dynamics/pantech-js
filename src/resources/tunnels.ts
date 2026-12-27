// Pantech Tunnel: a public HTTPS address for a service on your own machine.

import type { RequestOptions } from "../client.js";
import { APIResource, hideSecrets } from "../resource.js";
import type { BodyOf as B, ItemOf as I, ListParams as L, ListAllParams as LA, ResponseOf as R } from "../types.js";
import { path } from "../util.js";

/**
 * Pantech Tunnel gives a service running on your own machine (a laptop, a
 * home server, a CI runner) a public HTTPS address, `<name>.pfargotunnel.com`
 * or your own domain, without opening a port on your router or firewall. The
 * open-source `pantech-tunnel` client connects out to Pantech and the traffic
 * comes back through that connection. HTTP, HTTPS and WebSockets are carried.
 *
 * ```ts
 * const tunnel = await client.tunnels.create({ name: "myapp" });
 * console.log(tunnel.url, tunnel.run_command); // run the command on your machine
 * ```
 *
 * A preview, enabled per organization: until it is, creating a tunnel,
 * domain or credential is refused with `403 TUNNELS_NOT_ENABLED`.
 */
export class Tunnels extends APIResource {
  /** Your own host names on a tunnel, such as `app.example.com`. */
  readonly domains: TunnelDomains = new TunnelDomains(this._client);
  /** Credentials the `pantech-tunnel` client logs in with. */
  readonly credentials: TunnelCredentials = new TunnelCredentials(this._client);

  /** One page of your tunnels, newest first, each with its URL, connections and this month's traffic. */
  list(params: L<"listTunnels"> = {}, options?: RequestOptions): Promise<R<"listTunnels">> {
    return this._get("/tunnels", params, options);
  }

  /** Every tunnel: `for await (const t of client.tunnels.listAll())`. */
  listAll(params: LA<"listTunnels"> = {}, options?: RequestOptions): AsyncGenerator<I<"listTunnels">> {
    return this._listAll("/tunnels", params, options);
  }

  /**
   * Reserves a tunnel name, unique across Pantech (left out, it is random).
   * Then run the returned `run_command` on your machine to serve it.
   */
  create(body: B<"createTunnel"> = {}, options?: RequestOptions): Promise<R<"createTunnel">> {
    return this._post("/tunnels", body, options);
  }

  get(tunnelId: string, options?: RequestOptions): Promise<R<"getTunnel">> {
    return this._get(path`/tunnels/${tunnelId}`, undefined, options);
  }

  /** Changes a tunnel's description. */
  update(tunnelId: string, body: B<"updateTunnel">, options?: RequestOptions): Promise<R<"updateTunnel">> {
    return this._patch(path`/tunnels/${tunnelId}`, body, options);
  }

  /** Deletes a tunnel and its custom domains. Connected clients are disconnected within 15 seconds. */
  delete(tunnelId: string, options?: RequestOptions): Promise<void> {
    return this._delete(path`/tunnels/${tunnelId}`, options);
  }

  /**
   * The organization's tunnel usage this month (tunnels, data, what is free
   * and what is billed), the prices, and where to download the client.
   */
  summary(options?: RequestOptions): Promise<R<"getTunnelSummary">> {
    return this._get("/tunnel-summary", undefined, options);
  }
}

export class TunnelDomains extends APIResource {
  list(
    tunnelId: string,
    params: L<"listTunnelDomains"> = {},
    options?: RequestOptions,
  ): Promise<R<"listTunnelDomains">> {
    return this._get(path`/tunnels/${tunnelId}/domains`, params, options);
  }

  listAll(
    tunnelId: string,
    params: LA<"listTunnelDomains"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listTunnelDomains">> {
    return this._listAll(path`/tunnels/${tunnelId}/domains`, params, options);
  }

  /**
   * Puts your own host name on a tunnel. It is served once you have created
   * the two DNS records in the answer's `records` (a CNAME and a TXT
   * ownership record) and a certificate is attached: pass a Certificate
   * Manager certificate's id as `certificate_id`, here or with `update`.
   */
  add(tunnelId: string, body: B<"addTunnelDomain">, options?: RequestOptions): Promise<R<"addTunnelDomain">> {
    return this._post(path`/tunnels/${tunnelId}/domains`, body, options);
  }

  /** Attaches or changes the certificate of a custom domain. */
  update(
    tunnelId: string,
    domainId: string,
    body: B<"updateTunnelDomain">,
    options?: RequestOptions,
  ): Promise<R<"updateTunnelDomain">> {
    return this._patch(path`/tunnels/${tunnelId}/domains/${domainId}`, body, options);
  }

  /** Takes a custom domain off its tunnel. Remove its DNS records yourself afterwards. */
  remove(tunnelId: string, domainId: string, options?: RequestOptions): Promise<void> {
    return this._delete(path`/tunnels/${tunnelId}/domains/${domainId}`, options);
  }

  /**
   * Looks the domain's records up now instead of waiting for the next
   * automatic check. Rejects with `409 TUNNEL_DOMAIN_NOT_VERIFIED` while they
   * are not found yet; DNS changes can take a while to be visible. Rejects
   * with `409 TUNNEL_DOMAIN_TAKEN` when the host name is verified on another
   * tunnel: remove it there first, or remove this domain.
   */
  verify(tunnelId: string, domainId: string, options?: RequestOptions): Promise<R<"verifyTunnelDomain">> {
    return this._post(path`/tunnels/${tunnelId}/domains/${domainId}/verify`, undefined, options);
  }
}

export class TunnelCredentials extends APIResource {
  /** Your tunnel credentials, without their secrets. */
  list(params: L<"listTunnelCredentials"> = {}, options?: RequestOptions): Promise<R<"listTunnelCredentials">> {
    return this._get("/tunnel-credentials", params, options);
  }

  listAll(
    params: LA<"listTunnelCredentials"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listTunnelCredentials">> {
    return this._listAll("/tunnel-credentials", params, options);
  }

  /**
   * Creates a credential that reaches every tunnel of the organization and
   * nothing else. The answer holds `secret` (`ptc_…`), or with
   * `enrollment: true` a one-time `enrollment_code` valid for 15 minutes, and
   * a `login_command`. They are returned **once**: store the secret in your
   * secret manager straight away. For an enrollment `login_command` carries
   * the code; for a secret it never carries the secret: it reads it from the
   * `PANTECH_TUNNEL_CREDENTIAL` environment variable and passes it on
   * standard input, so set that variable from your secret store first.
   *
   * The secret fields are non-enumerable: `credential.secret` reads one, but
   * console.log, util.inspect and JSON.stringify leave them out so they are
   * not logged by accident. The request is sent once and never retried,
   * since the API refuses a replay with `409 TUNNEL_CREDENTIAL_REPLAYED`
   * rather than send the secret again; if the answer is lost, list your
   * credentials and revoke the one you never received.
   */
  async create(body: B<"createTunnelCredential">, options?: RequestOptions): Promise<R<"createTunnelCredential">> {
    return hideSecrets(
      await this._post<R<"createTunnelCredential">>("/tunnel-credentials", body, options, { noRetry: true }),
    );
  }

  /** Revokes a credential: clients using it are disconnected within 15 seconds and cannot log in again. */
  revoke(credentialId: string, options?: RequestOptions): Promise<void> {
    return this._delete(path`/tunnel-credentials/${credentialId}`, options);
  }
}
