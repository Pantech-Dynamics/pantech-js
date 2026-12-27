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

/** Managed PostgreSQL, MySQL and MariaDB databases. */
export class Databases extends APIResource {
  /** Snapshots of a database. */
  readonly snapshots: DatabaseSnapshots = new DatabaseSnapshots(this._client);

  list(params: L<"listDatabases"> = {}, options?: RequestOptions): Promise<R<"listDatabases">> {
    return this._get("/databases", params, options);
  }

  listAll(params: LA<"listDatabases"> = {}, options?: RequestOptions): AsyncGenerator<I<"listDatabases">> {
    return this._listAll("/databases", params, options);
  }

  /**
   * Orders a database. A generated admin password is in this response only;
   * follow the order with `client.databaseOrders.wait(order)`. `password` is
   * non-enumerable: `order.password` reads it, but console.log and
   * JSON.stringify leave it out. Copy it to your secret store explicitly.
   */
  async create(body: B<"createDatabase">, options?: RequestOptions): Promise<R<"createDatabase">> {
    return hideSecrets(await this._post<R<"createDatabase">>("/databases", body, options));
  }

  get(databaseId: string, options?: RequestOptions): Promise<R<"getDatabase">> {
    return this._get(path`/databases/${databaseId}`, undefined, options);
  }

  delete(databaseId: string, options?: RequestOptions): Promise<R<"deleteDatabase">> {
    return this._delete(path`/databases/${databaseId}`, options);
  }

  /** Replaces the CIDRs allowed to connect. */
  replaceAccessRules(
    databaseId: string,
    body: B<"replaceDatabaseAccessRules">,
    options?: RequestOptions,
  ): Promise<R<"replaceDatabaseAccessRules">> {
    return this._put(path`/databases/${databaseId}/access-rules`, body, options);
  }

  /** Replaces the attached security groups. */
  setSecurityGroups(
    databaseId: string,
    body: B<"setDatabaseSecurityGroups">,
    options?: RequestOptions,
  ): Promise<R<"setDatabaseSecurityGroups">> {
    return this._put(path`/databases/${databaseId}/security-groups`, body, options);
  }

  changePassword(
    databaseId: string,
    body: B<"changeDatabasePassword">,
    options?: RequestOptions,
  ): Promise<R<"changeDatabasePassword">> {
    return this._put(path`/databases/${databaseId}/password`, body, options);
  }

  /**
   * Generates a new admin password, returned in this response only.
   * `password` is non-enumerable: read it explicitly.
   */
  async resetPassword(databaseId: string, options?: RequestOptions): Promise<R<"resetDatabasePassword">> {
    return hideSecrets(
      await this._post<R<"resetDatabasePassword">>(path`/databases/${databaseId}/reset-password`, undefined, options),
    );
  }

  start(databaseId: string, options?: RequestOptions): Promise<R<"startDatabase">> {
    return this._post(path`/databases/${databaseId}/start`, undefined, options);
  }

  stop(databaseId: string, options?: RequestOptions): Promise<R<"stopDatabase">> {
    return this._post(path`/databases/${databaseId}/stop`, undefined, options);
  }

  resizeStorage(
    databaseId: string,
    body: B<"resizeDatabaseStorage">,
    options?: RequestOptions,
  ): Promise<R<"resizeDatabaseStorage">> {
    return this._post(path`/databases/${databaseId}/resize-storage`, body, options);
  }

  getSnapshotSchedule(databaseId: string, options?: RequestOptions): Promise<R<"getDatabaseSnapshotSchedule">> {
    return this._get(path`/databases/${databaseId}/snapshot-schedule`, undefined, options);
  }

  setSnapshotSchedule(
    databaseId: string,
    body: B<"putDatabaseSnapshotSchedule">,
    options?: RequestOptions,
  ): Promise<R<"putDatabaseSnapshotSchedule">> {
    return this._put(path`/databases/${databaseId}/snapshot-schedule`, body, options);
  }

  /** Changes a database's settings. */
  update(databaseId: string, body: B<"updateDatabase">, options?: RequestOptions): Promise<R<"updateDatabase">> {
    return this._patch(path`/databases/${databaseId}`, body, options);
  }

  /** Restarts a database. */
  reboot(databaseId: string, options?: RequestOptions): Promise<R<"rebootDatabase">> {
    return this._post(path`/databases/${databaseId}/reboot`, undefined, options);
  }

  /** Moves a database to another plan. */
  resize(databaseId: string, body: B<"resizeDatabase">, options?: RequestOptions): Promise<R<"resizeDatabase">> {
    return this._post(path`/databases/${databaseId}/resize`, body, options);
  }

  /** Gets a database's metrics. */
  metrics(
    databaseId: string,
    params: Q<"getDatabaseMetrics"> = {},
    options?: RequestOptions,
  ): Promise<R<"getDatabaseMetrics">> {
    return this._get(path`/databases/${databaseId}/metrics`, params, options);
  }

  /** Lists a database's maintenance events. */
  listMaintenance(databaseId: string, options?: RequestOptions): Promise<R<"listDatabaseMaintenance">> {
    return this._get(path`/databases/${databaseId}/maintenance`, undefined, options);
  }

  /** Applies a maintenance event now. */
  applyMaintenance(
    databaseId: string,
    eventId: string,
    options?: RequestOptions,
  ): Promise<R<"applyDatabaseMaintenance">> {
    return this._post(path`/databases/${databaseId}/maintenance/${eventId}/apply`, undefined, options);
  }

  /** Reads a database's logs. */
  logs(databaseId: string, params: Q<"getDatabaseLogs"> = {}, options?: RequestOptions): Promise<R<"getDatabaseLogs">> {
    return this._get(path`/databases/${databaseId}/logs`, params, options);
  }

  /** Lists a database's alert rules. */
  listAlerts(databaseId: string, options?: RequestOptions): Promise<R<"listDatabaseAlerts">> {
    return this._get(path`/databases/${databaseId}/alerts`, undefined, options);
  }

  /** Creates or changes the alert rule for a metric. */
  putAlert(
    databaseId: string,
    body: B<"upsertDatabaseAlert">,
    options?: RequestOptions,
  ): Promise<R<"upsertDatabaseAlert">> {
    return this._post(path`/databases/${databaseId}/alerts`, body, options);
  }

  /** Deletes an alert rule. */
  deleteAlert(databaseId: string, ruleId: string, options?: RequestOptions): Promise<R<"deleteDatabaseAlert">> {
    return this._delete(path`/databases/${databaseId}/alerts/${ruleId}`, options);
  }

  /** Creates a login in a database. */
  createUser(
    databaseId: string,
    body: B<"createDatabaseUser">,
    options?: RequestOptions,
  ): Promise<R<"createDatabaseUser">> {
    return this._post(path`/databases/${databaseId}/users`, body, options);
  }

  /** Deletes a login. */
  deleteUser(databaseId: string, username: string, options?: RequestOptions): Promise<R<"deleteDatabaseUser">> {
    return this._delete(path`/databases/${databaseId}/users/${username}`, options);
  }

  /** Creates a logical database inside a database. */
  createLogicalDatabase(
    databaseId: string,
    body: B<"createLogicalDatabase">,
    options?: RequestOptions,
  ): Promise<R<"createLogicalDatabase">> {
    return this._post(path`/databases/${databaseId}/logical-databases`, body, options);
  }

  /** Deletes a logical database. */
  deleteLogicalDatabase(
    databaseId: string,
    name: string,
    options?: RequestOptions,
  ): Promise<R<"deleteLogicalDatabase">> {
    return this._delete(path`/databases/${databaseId}/logical-databases/${name}`, options);
  }

  /** Lists a database's read replicas. */
  listReplicas(databaseId: string, options?: RequestOptions): Promise<R<"listDatabaseReplicas">> {
    return this._get(path`/databases/${databaseId}/replicas`, undefined, options);
  }

  /** Creates a read replica. A generated `password` is non-enumerable: read it explicitly. */
  async createReplica(
    databaseId: string,
    body: B<"createDatabaseReplica">,
    options?: RequestOptions,
  ): Promise<R<"createDatabaseReplica">> {
    return hideSecrets(
      await this._post<R<"createDatabaseReplica">>(path`/databases/${databaseId}/replicas`, body, options),
    );
  }

  /** Makes a read replica a standalone database. */
  promote(databaseId: string, options?: RequestOptions): Promise<R<"promoteDatabaseReplica">> {
    return this._post(path`/databases/${databaseId}/promote`, undefined, options);
  }

  /** Fails a database over to its standby. */
  failover(databaseId: string, options?: RequestOptions): Promise<R<"failoverDatabase">> {
    return this._post(path`/databases/${databaseId}/failover`, undefined, options);
  }

  /** Turns the connection pooler on or off. */
  setPooling(
    databaseId: string,
    body: B<"configureDatabasePooling">,
    options?: RequestOptions,
  ): Promise<R<"configureDatabasePooling">> {
    return this._put(path`/databases/${databaseId}/pooling`, body, options);
  }

  /** Lists a database's private endpoints. */
  listPrivateEndpoints(databaseId: string, options?: RequestOptions): Promise<R<"listDatabasePrivateEndpoints">> {
    return this._get(path`/databases/${databaseId}/private-endpoints`, undefined, options);
  }

  /** Creates a private endpoint in one of your subnets. */
  createPrivateEndpoint(
    databaseId: string,
    body: B<"createDatabasePrivateEndpoint">,
    options?: RequestOptions,
  ): Promise<R<"createDatabasePrivateEndpoint">> {
    return this._post(path`/databases/${databaseId}/private-endpoints`, body, options);
  }

  /** Deletes a private endpoint. */
  deletePrivateEndpoint(
    databaseId: string,
    endpointId: string,
    options?: RequestOptions,
  ): Promise<R<"deleteDatabasePrivateEndpoint">> {
    return this._delete(path`/databases/${databaseId}/private-endpoints/${endpointId}`, options);
  }

  /** Sets the PostgreSQL extensions turned on. */
  setExtensions(
    databaseId: string,
    body: B<"updateDatabaseExtensions">,
    options?: RequestOptions,
  ): Promise<R<"updateDatabaseExtensions">> {
    return this._put(path`/databases/${databaseId}/extensions`, body, options);
  }

  /** Gets query insights: the statements that took the most time. */
  insights(databaseId: string, options?: RequestOptions): Promise<R<"getDatabaseInsights">> {
    return this._get(path`/databases/${databaseId}/insights`, undefined, options);
  }

  /** Gets recommendations for a database. */
  recommendations(databaseId: string, options?: RequestOptions): Promise<R<"getDatabaseRecommendations">> {
    return this._get(path`/databases/${databaseId}/recommendations`, undefined, options);
  }

  /** Upgrades a database's major engine version. */
  upgrade(
    databaseId: string,
    body: B<"upgradeDatabaseMajorVersion">,
    options?: RequestOptions,
  ): Promise<R<"upgradeDatabaseMajorVersion">> {
    return this._post(path`/databases/${databaseId}/upgrade`, body, options);
  }

  /** Lists a database's blue-green deployments. */
  listBlueGreen(databaseId: string, options?: RequestOptions): Promise<R<"listDatabaseBlueGreen">> {
    return this._get(path`/databases/${databaseId}/blue-green`, undefined, options);
  }

  /** Builds a green copy of a database. */
  createBlueGreen(
    databaseId: string,
    body: B<"createDatabaseBlueGreen">,
    options?: RequestOptions,
  ): Promise<R<"createDatabaseBlueGreen">> {
    return this._post(path`/databases/${databaseId}/blue-green`, body, options);
  }

  /** Switches a database over to its green copy. */
  switchoverBlueGreen(
    databaseId: string,
    deploymentId: string,
    options?: RequestOptions,
  ): Promise<R<"switchoverDatabaseBlueGreen">> {
    return this._post(path`/databases/${databaseId}/blue-green/${deploymentId}/switchover`, undefined, options);
  }

  /** Cancels a blue-green deployment. */
  cancelBlueGreen(
    databaseId: string,
    deploymentId: string,
    options?: RequestOptions,
  ): Promise<R<"cancelDatabaseBlueGreen">> {
    return this._post(path`/databases/${databaseId}/blue-green/${deploymentId}/cancel`, undefined, options);
  }

  /**
   * Makes a 15-minute login that acts as one of the database's users. Sent once: never retried, so a lost answer
   * does not make a second login. `token` is non-enumerable: read it explicitly.
   */
  async createTemporaryLogin(
    databaseId: string,
    body: B<"mintDatabaseIAMToken">,
    options?: RequestOptions,
  ): Promise<R<"mintDatabaseIAMToken">> {
    return hideSecrets(
      await this._post<R<"mintDatabaseIAMToken">>(path`/databases/${databaseId}/iam-token`, body, options, {
        noRetry: true,
      }),
    );
  }

  /** Starts an export of a database's data as a gzip-compressed SQL file. */
  export(databaseId: string, options?: RequestOptions): Promise<R<"exportDatabase">> {
    return this._post(path`/databases/${databaseId}/export`, undefined, options);
  }

  /** Lists a database's exports and their download links. */
  listExports(databaseId: string, options?: RequestOptions): Promise<R<"listDatabaseExports">> {
    return this._get(path`/databases/${databaseId}/exports`, undefined, options);
  }
}

export class DatabaseSnapshots extends APIResource {
  list(
    databaseId: string,
    params: L<"listDatabaseSnapshots"> = {},
    options?: RequestOptions,
  ): Promise<R<"listDatabaseSnapshots">> {
    return this._get(path`/databases/${databaseId}/snapshots`, params, options);
  }

  listAll(
    databaseId: string,
    params: LA<"listDatabaseSnapshots"> = {},
    options?: RequestOptions,
  ): AsyncGenerator<I<"listDatabaseSnapshots">> {
    return this._listAll(path`/databases/${databaseId}/snapshots`, params, options);
  }

  create(
    databaseId: string,
    body: B<"createDatabaseSnapshot">,
    options?: RequestOptions,
  ): Promise<R<"createDatabaseSnapshot">> {
    return this._post(path`/databases/${databaseId}/snapshots`, body, options);
  }

  get(databaseId: string, snapshotId: string, options?: RequestOptions): Promise<R<"getDatabaseSnapshot">> {
    return this._get(path`/databases/${databaseId}/snapshots/${snapshotId}`, undefined, options);
  }

  delete(databaseId: string, snapshotId: string, options?: RequestOptions): Promise<R<"deleteDatabaseSnapshot">> {
    return this._delete(path`/databases/${databaseId}/snapshots/${snapshotId}`, options);
  }
}

/** How a new database is paid for and provisioned. */
export class DatabaseOrders extends APIResource {
  list(params: L<"listDatabaseOrders"> = {}, options?: RequestOptions): Promise<R<"listDatabaseOrders">> {
    return this._get("/database-orders", params, options);
  }

  listAll(params: LA<"listDatabaseOrders"> = {}, options?: RequestOptions): AsyncGenerator<I<"listDatabaseOrders">> {
    return this._listAll("/database-orders", params, options);
  }

  get(orderId: string, options?: RequestOptions): Promise<R<"getDatabaseOrder">> {
    return this._get(path`/database-orders/${orderId}`, undefined, options);
  }

  /**
   * Polls the order until it is provisioned and (by default) the database's
   * create operation has finished. Rejects with OrderFailedError or
   * OperationFailedError. Accepts an id or the body `databases.create` returned.
   */
  wait(ref: OrderRef, options: OrderWaitOptions<R<"getDatabaseOrder">> = {}): Promise<R<"getDatabaseOrder">> {
    const id = orderId(ref);
    return waitForOrder(this._client, (signal) => this.get(id, { signal }), `Database order ${id}`, options);
  }
}

/** Parameter groups: named sets of engine settings you attach to databases. */
export class DatabaseParameterGroups extends APIResource {
  /** Lists your parameter groups. */
  list(options?: RequestOptions): Promise<R<"listDatabaseParameterGroups">> {
    return this._get("/database-parameter-groups", undefined, options);
  }

  /** Creates a parameter group. */
  create(
    body: B<"createDatabaseParameterGroup">,
    options?: RequestOptions,
  ): Promise<R<"createDatabaseParameterGroup">> {
    return this._post("/database-parameter-groups", body, options);
  }

  /** Changes a parameter group. */
  update(
    groupId: string,
    body: B<"updateDatabaseParameterGroup">,
    options?: RequestOptions,
  ): Promise<R<"updateDatabaseParameterGroup">> {
    return this._patch(path`/database-parameter-groups/${groupId}`, body, options);
  }

  /** Deletes a parameter group. */
  delete(groupId: string, options?: RequestOptions): Promise<R<"deleteDatabaseParameterGroup">> {
    return this._delete(path`/database-parameter-groups/${groupId}`, options);
  }
}

/** Your own disk encryption keys for encrypted databases. */
export class DatabaseEncryptionKeys extends APIResource {
  /** Lists your disk encryption keys. */
  list(options?: RequestOptions): Promise<R<"listDatabaseEncryptionKeys">> {
    return this._get("/database-encryption-keys", undefined, options);
  }

  /** Creates a disk encryption key. */
  create(body: B<"createDatabaseEncryptionKey">, options?: RequestOptions): Promise<R<"createDatabaseEncryptionKey">> {
    return this._post("/database-encryption-keys", body, options);
  }

  /** Deletes a disk encryption key. */
  delete(keyId: string, options?: RequestOptions): Promise<R<"deleteDatabaseEncryptionKey">> {
    return this._delete(path`/database-encryption-keys/${keyId}`, options);
  }

  /** Enables a disk encryption key. */
  enable(keyId: string, options?: RequestOptions): Promise<R<"enableDatabaseEncryptionKey">> {
    return this._post(path`/database-encryption-keys/${keyId}/enable`, undefined, options);
  }

  /** Disables a disk encryption key. */
  disable(keyId: string, options?: RequestOptions): Promise<R<"disableDatabaseEncryptionKey">> {
    return this._post(path`/database-encryption-keys/${keyId}/disable`, undefined, options);
  }
}
