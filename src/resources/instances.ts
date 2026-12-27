import type { RequestOptions } from "../client.js";
import { type OrderRef, type OrderWaitOptions, orderId, waitForOrder } from "../orders.js";
import { APIResource, hideSecrets } from "../resource.js";
import type {
  BodyOf as B,
  ItemOf as I,
  ListParams as L,
  ListAllParams as LA,
  QueryOf as Q,
  ResponseOf as R,
} from "../types.js";
import { path } from "../util.js";

/** Virtual machines: create, power, change, delete. */
export class Instances extends APIResource {
  /** Snapshots of an instance's root disk. */
  readonly snapshots: InstanceSnapshots = new InstanceSnapshots(this._client);
  /** Short-lived SSH access grants through the browser terminal relay. */
  readonly sshAccess: InstanceSshAccess = new InstanceSshAccess(this._client);
  /** Dynamic IP: a public outbound address that rotates on a schedule or on demand. */
  readonly dynamicIp: InstanceDynamicIp = new InstanceDynamicIp(this._client);
  /** The one-click app an instance was created with. */
  readonly app: InstanceApps = new InstanceApps(this._client);

  /** One page of your instances. */
  list(params: L<"listInstances"> = {}, options?: RequestOptions): Promise<R<"listInstances">> {
    return this._get("/instances", params, options);
  }

  /** Every instance: `for await (const vm of client.instances.listAll())`. */
  listAll(params: LA<"listInstances"> = {}, options?: RequestOptions): AsyncGenerator<I<"listInstances">> {
    return this._listAll("/instances", params, options);
  }

  /**
   * Orders an instance. The initial payment is taken first, then it is
   * provisioned: follow the order with `client.instanceOrders.wait(order)`.
   */
  create(body: B<"createInstance">, options?: RequestOptions): Promise<R<"createInstance">> {
    return this._post("/instances", body, options);
  }

  get(instanceId: string, options?: RequestOptions): Promise<R<"getInstance">> {
    return this._get(path`/instances/${instanceId}`, undefined, options);
  }

  /**
   * Deletes the instance and its root disk; this cannot be undone. Attached
   * volumes are detached and kept.
   *
   * A one-click app instance in a VPC with `app_settings.public_ip` is
   * deleted in two steps: the returned operation releases the static IP
   * Pantech attached for it (its `resource_id` is the instance), and the
   * instance itself is deleted automatically about a minute later. Wait for
   * the instance to be gone, not only for the operation. The rules Pantech
   * added for the app go with it; your own resources never do.
   */
  delete(instanceId: string, options?: RequestOptions): Promise<R<"deleteInstance">> {
    return this._delete(path`/instances/${instanceId}`, options);
  }

  start(instanceId: string, options?: RequestOptions): Promise<R<"startInstance">> {
    return this._post(path`/instances/${instanceId}/start`, undefined, options);
  }

  stop(instanceId: string, options?: RequestOptions): Promise<R<"stopInstance">> {
    return this._post(path`/instances/${instanceId}/stop`, undefined, options);
  }

  reboot(instanceId: string, options?: RequestOptions): Promise<R<"rebootInstance">> {
    return this._post(path`/instances/${instanceId}/reboot`, undefined, options);
  }

  /** Reinstalls the root disk from an image. Everything on it is lost. */
  rebuild(instanceId: string, body: B<"rebuildInstance">, options?: RequestOptions): Promise<R<"rebuildInstance">> {
    return this._post(path`/instances/${instanceId}/rebuild`, body, options);
  }

  rename(instanceId: string, body: B<"renameInstance">, options?: RequestOptions): Promise<R<"renameInstance">> {
    return this._post(path`/instances/${instanceId}/rename`, body, options);
  }

  /** Moves the instance to a bigger plan. */
  resize(instanceId: string, body: B<"resizeInstance">, options?: RequestOptions): Promise<R<"resizeInstance">> {
    return this._post(path`/instances/${instanceId}/resize`, body, options);
  }

  changeSshKey(
    instanceId: string,
    body: B<"changeInstanceSSHKey">,
    options?: RequestOptions,
  ): Promise<R<"changeInstanceSSHKey">> {
    return this._post(path`/instances/${instanceId}/change-ssh-key`, body, options);
  }

  /** Restores the root disk from a snapshot. Changes since then are lost. */
  restore(instanceId: string, body: B<"restoreInstance">, options?: RequestOptions): Promise<R<"restoreInstance">> {
    return this._post(path`/instances/${instanceId}/restore`, body, options);
  }

  changeSecurityGroup(
    instanceId: string,
    body: B<"changeInstanceSecurityGroup">,
    options?: RequestOptions,
  ): Promise<R<"changeInstanceSecurityGroup">> {
    return this._put(path`/instances/${instanceId}/security-group`, body, options);
  }

  attachPrivateNetwork(instanceId: string, options?: RequestOptions): Promise<R<"attachInstancePrivateNetwork">> {
    return this._post(path`/instances/${instanceId}/private-network`, undefined, options);
  }

  detachPrivateNetwork(instanceId: string, options?: RequestOptions): Promise<R<"detachInstancePrivateNetwork">> {
    return this._delete(path`/instances/${instanceId}/private-network`, options);
  }

  /** A short-lived URL to the instance's console. Sent once: the API does not replay it. */
  openConsole(instanceId: string, options?: RequestOptions): Promise<R<"openInstanceConsole">> {
    return this._post(path`/instances/${instanceId}/console`, undefined, options, { noRetry: true });
  }

  /** Issues a credential that unlocks the instance's encrypted volumes. Sent once: the API does not replay it. */
  issueVolumeKeyCredential(instanceId: string, options?: RequestOptions): Promise<R<"issueVolumeKeyCredential">> {
    return this._post(path`/instances/${instanceId}/volume-key-credential`, undefined, options, { noRetry: true });
  }

  metrics(
    instanceId: string,
    params: Q<"getInstanceMetrics"> = {},
    options?: RequestOptions,
  ): Promise<R<"getInstanceMetrics">> {
    return this._get(path`/instances/${instanceId}/metrics`, params, options);
  }

  usage(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceUsage">> {
    return this._get(path`/instances/${instanceId}/usage`, undefined, options);
  }

  /**
   * Who connected to the instance's SSH (22) and RDP (3389) ports over the
   * last seven days: one row per source address and port, the most frequent
   * first, at most 200. Recorded from connection metadata on the host
   * (addresses, ports and counts, never what a connection carried).
   * `available` is false where these records are not collected; `sources` is
   * empty until the first hour is reported.
   */
  access(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceAccess">> {
    return this._get(path`/instances/${instanceId}/access`, undefined, options);
  }

  /**
   * What the instance costs, how much of its plan it uses, and whether the
   * plan fits. `suggestion` is a plan that fits better, or null; nothing
   * changes until you resize or create an instance yourself.
   */
  sizing(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceSizing">> {
    return this._get(path`/instances/${instanceId}/sizing`, undefined, options);
  }

  /**
   * What uses the instance now: CPU, memory, disk, network (bytes a second)
   * and the busiest programs of the last half hour by name. Names come from
   * inside the instance: show them as text, never act on them.
   */
  activity(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceActivity">> {
    return this._get(path`/instances/${instanceId}/activity`, undefined, options);
  }

  /** One page of the volumes attached to the instance. */
  listVolumes(
    instanceId: string,
    params: L<"listInstanceVolumes"> = {},
    options?: RequestOptions,
  ): Promise<R<"listInstanceVolumes">> {
    return this._get(path`/instances/${instanceId}/volumes`, params, options);
  }

  listAllVolumes(
    instanceId: string,
    params: LA<"listInstanceVolumes"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listInstanceVolumes">> {
    return this._listAll(path`/instances/${instanceId}/volumes`, params, options);
  }

  getSnapshotSchedule(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceSnapshotSchedule">> {
    return this._get(path`/instances/${instanceId}/snapshot-schedule`, undefined, options);
  }

  setSnapshotSchedule(
    instanceId: string,
    body: B<"putInstanceSnapshotSchedule">,
    options?: RequestOptions,
  ): Promise<R<"putInstanceSnapshotSchedule">> {
    return this._put(path`/instances/${instanceId}/snapshot-schedule`, body, options);
  }
}

export class InstanceSnapshots extends APIResource {
  list(
    instanceId: string,
    params: L<"listInstanceSnapshots"> = {},
    options?: RequestOptions,
  ): Promise<R<"listInstanceSnapshots">> {
    return this._get(path`/instances/${instanceId}/snapshots`, params, options);
  }

  listAll(
    instanceId: string,
    params: LA<"listInstanceSnapshots"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listInstanceSnapshots">> {
    return this._listAll(path`/instances/${instanceId}/snapshots`, params, options);
  }

  create(
    instanceId: string,
    body: B<"createInstanceSnapshot">,
    options?: RequestOptions,
  ): Promise<R<"createInstanceSnapshot">> {
    return this._post(path`/instances/${instanceId}/snapshots`, body, options);
  }
}

export class InstanceSshAccess extends APIResource {
  open(instanceId: string, options?: RequestOptions): Promise<R<"openSSHAccess">> {
    return this._post(path`/instances/${instanceId}/ssh-access`, undefined, options);
  }

  get(instanceId: string, grantId: string, options?: RequestOptions): Promise<R<"getSSHAccess">> {
    return this._get(path`/instances/${instanceId}/ssh-access/${grantId}`, undefined, options);
  }

  revoke(instanceId: string, grantId: string, options?: RequestOptions): Promise<R<"revokeSSHAccess">> {
    return this._delete(path`/instances/${instanceId}/ssh-access/${grantId}`, options);
  }
}

export class InstanceDynamicIp extends APIResource {
  /** Whether the instance has a dynamic IP, its schedule, current address and recent changes. */
  get(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceAddressRotation">> {
    return this._get(path`/instances/${instanceId}/address-rotation`, undefined, options);
  }

  /** Turns on or changes dynamic IP settings for the instance. */
  set(
    instanceId: string,
    body: B<"putInstanceAddressRotation">,
    options?: RequestOptions,
  ): Promise<R<"putInstanceAddressRotation">> {
    return this._put(path`/instances/${instanceId}/address-rotation`, body, options);
  }

  /** Turns off dynamic IP for the instance and stops its surcharge. */
  disable(instanceId: string, options?: RequestOptions): Promise<R<"deleteInstanceAddressRotation">> {
    return this._delete(path`/instances/${instanceId}/address-rotation`, options);
  }

  /** Gives the instance a new dynamic IP now, outside its schedule. Sent once: the API does not replay it. */
  rotate(instanceId: string, options?: RequestOptions): Promise<R<"rotateInstanceAddressNow">> {
    return this._post(path`/instances/${instanceId}/address-rotation/rotate`, undefined, options, { noRetry: true });
  }
}

/** How a new instance is paid for and provisioned. */
export class InstanceOrders extends APIResource {
  list(params: L<"listInstanceOrders"> = {}, options?: RequestOptions): Promise<R<"listInstanceOrders">> {
    return this._get("/instance-orders", params, options);
  }

  listAll(params: LA<"listInstanceOrders"> = {}, options?: RequestOptions): AsyncGenerator<I<"listInstanceOrders">> {
    return this._listAll("/instance-orders", params, options);
  }

  get(orderId: string, options?: RequestOptions): Promise<R<"getInstanceOrder">> {
    return this._get(path`/instance-orders/${orderId}`, undefined, options);
  }

  /**
   * Polls the order until it is provisioned and (by default) the instance's
   * create operation has finished. Rejects with OrderFailedError when the
   * order fails or cannot be paid, and OperationFailedError when the create
   * fails. Accepts an id or the body `instances.create` returned.
   */
  wait(ref: OrderRef, options: OrderWaitOptions<R<"getInstanceOrder">> = {}): Promise<R<"getInstanceOrder">> {
    const id = orderId(ref);
    return waitForOrder(this._client, (signal) => this.get(id, { signal }), `Instance order ${id}`, options);
  }
}

/**
 * The one-click app installed on an instance (`app_slug` at creation): its
 * install progress, URL and admin access.
 */
export class InstanceApps extends APIResource {
  /**
   * The app's state: its URL, admin username, whether its password is still
   * waiting to be shown (`password_available`), and its admin access.
   * Rejects with `404 INSTANCE_APP_NOT_FOUND` for an instance created without
   * an app.
   */
  get(instanceId: string, options?: RequestOptions): Promise<R<"getInstanceApp">> {
    return this._get(path`/instances/${instanceId}/app`, undefined, options);
  }

  /**
   * Returns the administrator password Pantech generated for a `preseeded`
   * app, **once**: the API deletes it as it returns it, and a second call
   * rejects with `410 APP_CREDENTIALS_ALREADY_SHOWN` (GoneError). Store it in
   * your password manager straight away, then change it inside the app.
   *
   * The request is sent once, with no `Idempotency-Key` and no retry, because
   * the API keeps no copy to replay. `password` is non-enumerable:
   * `creds.password` reads it, but console.log and JSON.stringify leave it
   * out. An AI app's key cannot call this (`403 APP_CREDENTIALS_NOT_FOR_AI_APPS`).
   */
  async revealCredentials(instanceId: string, options?: RequestOptions): Promise<R<"revealInstanceAppCredentials">> {
    return hideSecrets(
      await this._post<R<"revealInstanceAppCredentials">>(
        path`/instances/${instanceId}/app/credentials`,
        undefined,
        options,
        {
          noRetry: true,
          noIdempotencyKey: true,
        },
      ),
    );
  }

  /**
   * For a `first_visitor` app (whoever opens it first becomes its
   * administrator), the admin page answers only your address until you call
   * this. Create your own admin account in the app first, then open the page
   * to everyone. SSH stays limited to your address. Rejects with
   * `409 APP_FIREWALL_NOT_MANAGED` when the instance uses a firewall you
   * chose: open the port there yourself. In a VPC subnet no subnet rule
   * changes: `required_subnet_rules` then lists the admin port from
   * `0.0.0.0/0`, to add yourself or with `addSubnetRules`.
   */
  openAdmin(instanceId: string, options?: RequestOptions): Promise<R<"openInstanceAppAdmin">> {
    return this._post(path`/instances/${instanceId}/app/open-admin`, undefined, options);
  }

  /**
   * For an app instance in a VPC subnet: adds the subnet rules the app still
   * needs (`required_subnet_rules` with `present: false`, from `get`) as
   * `allow` ingress rules at their suggested numbers.
   *
   * Pantech never changes a subnet's rules by itself, because **a subnet rule
   * admits traffic to every server in the subnet**, not only this instance.
   * Send `{ acknowledge_subnet_wide: true }` to confirm that; anything else
   * rejects with `422 SUBNET_WIDE_ACKNOWLEDGEMENT_REQUIRED`. Rules already
   * admitted are left alone (calling again adds nothing), your own rules are
   * never changed, and a deny rule of yours with a lower number still wins.
   * The rules added are listed in `added_subnet_rule_ids` and removed when
   * the instance is deleted. To keep other servers closed instead, put the
   * app in a subnet of its own or add narrower rules with
   * `client.networks.firewallRules.create`.
   *
   * Rejects with `409 APP_NOT_IN_VPC` (outside a VPC its own firewall already
   * carries the app's ports), `409 APP_SERVER_NOT_ACTIVE`,
   * `409 FIREWALL_RULES_NOT_SUPPORTED`, `422 RULE_NUMBER_TAKEN` (call again)
   * or `404 INSTANCE_APP_NOT_FOUND`. Needs `instances:Update` and
   * `networks:Create`.
   */
  addSubnetRules(
    instanceId: string,
    body: B<"addInstanceAppSubnetRules">,
    options?: RequestOptions,
  ): Promise<R<"addInstanceAppSubnetRules">> {
    return this._post(path`/instances/${instanceId}/app/subnet-rules`, body, options);
  }
}
