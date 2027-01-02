// Every operation in the public API spec must have an SDK method. The table
// maps each operationId to a call; the test runs it against a fake fetch and
// checks it reaches the spec's method and path.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { Pantech } from "../src/index.ts";
import { json, mockClient } from "./helpers.ts";

type Call = (c: Pantech) => unknown;
const X = "x_1";
const Y = "y_2";
const Z = "z_3";
const B = {} as never;

const table: Record<string, Call> = {
  // Account
  getMe: (c) => c.me.get(),
  // Billing
  getCredit: (c) => c.billing.credit.get(),
  createCreditPurchase: (c) => c.billing.credit.purchases.create(B),
  getCreditPurchase: (c) => c.billing.credit.purchases.get(X),
  listReceipts: (c) => c.billing.receipts.list(),
  getReceipt: (c) => c.billing.receipts.get(X),
  getReceiptPdf: (c) => c.billing.receipts.getPdf(X),
  getFocusExport: (c) => c.billing.focus.get("2026-11"),
  // Catalogue
  listRegions: (c) => c.regions.list(),
  listPlans: (c) => c.plans.list(),
  listImages: (c) => c.images.list(),
  getImage: (c) => c.images.get(X),
  createImage: (c) => c.images.create(B),
  updateImage: (c) => c.images.update(X, B),
  deleteImage: (c) => c.images.delete(X),
  listApps: (c) => c.apps.list(),
  getApp: (c) => c.apps.get(X),
  getIpPreset: (c) => c.ipPresets.get(X),
  getRateCard: (c) => c.pricing.rateCard(),
  listDiskOfferings: (c) => c.diskOfferings.list(),
  quoteDiskOffering: (c) => c.diskOfferings.quote(X),
  listDatabaseEngines: (c) => c.databaseEngines.list(),
  listKubernetesVersions: (c) => c.kubernetesVersions.list(),
  estimatePricing: (c) => c.pricing.estimate(B),
  // Usage
  getUsage: (c) => c.usage.get(),
  getUsageByResource: (c) => c.usage.byResource(),
  // Resource map
  getResourceMap: (c) => c.resourceMap.get(),
  // Goals
  listGoals: (c) => c.goals.list(),
  createGoal: (c) => c.goals.create(B),
  draftGoal: (c) => c.goals.draft(B),
  getGoal: (c) => c.goals.get(X),
  updateGoal: (c) => c.goals.update(X, B),
  deleteGoal: (c) => c.goals.delete(X),
  listGoalProposals: (c) => c.goals.proposals.list(X),
  approveGoalProposal: (c) => c.goals.proposals.approve(X, { version: 1 }),
  rejectGoalProposal: (c) => c.goals.proposals.reject(X),
  // Instances
  listInstances: (c) => c.instances.list(),
  createInstance: (c) => c.instances.create(B),
  getInstance: (c) => c.instances.get(X),
  getInstanceApp: (c) => c.instances.app.get(X),
  revealInstanceAppCredentials: (c) => c.instances.app.revealCredentials(X),
  openInstanceAppAdmin: (c) => c.instances.app.openAdmin(X),
  addInstanceAppSubnetRules: (c) => c.instances.app.addSubnetRules(X, { acknowledge_subnet_wide: true }),
  deleteInstance: (c) => c.instances.delete(X),
  openInstanceConsole: (c) => c.instances.openConsole(X),
  issueVolumeKeyCredential: (c) => c.instances.issueVolumeKeyCredential(X),
  getInstanceMetrics: (c) => c.instances.metrics(X),
  rebootInstance: (c) => c.instances.reboot(X),
  rebuildInstance: (c) => c.instances.rebuild(X, B),
  renameInstance: (c) => c.instances.rename(X, B),
  resizeInstance: (c) => c.instances.resize(X, B),
  changeInstanceSSHKey: (c) => c.instances.changeSshKey(X, B),
  restoreInstance: (c) => c.instances.restore(X, B),
  changeInstanceSecurityGroup: (c) => c.instances.changeSecurityGroup(X, B),
  attachInstancePrivateNetwork: (c) => c.instances.attachPrivateNetwork(X),
  detachInstancePrivateNetwork: (c) => c.instances.detachPrivateNetwork(X),
  getInstanceSnapshotSchedule: (c) => c.instances.getSnapshotSchedule(X),
  putInstanceSnapshotSchedule: (c) => c.instances.setSnapshotSchedule(X, B),
  listInstanceSnapshots: (c) => c.instances.snapshots.list(X),
  createInstanceSnapshot: (c) => c.instances.snapshots.create(X, B),
  openSSHAccess: (c) => c.instances.sshAccess.open(X),
  getSSHAccess: (c) => c.instances.sshAccess.get(X, Y),
  revokeSSHAccess: (c) => c.instances.sshAccess.revoke(X, Y),
  getInstanceAddressRotation: (c) => c.instances.dynamicIp.get(X),
  putInstanceAddressRotation: (c) => c.instances.dynamicIp.set(X, B),
  deleteInstanceAddressRotation: (c) => c.instances.dynamicIp.disable(X),
  rotateInstanceAddressNow: (c) => c.instances.dynamicIp.rotate(X),
  startInstance: (c) => c.instances.start(X),
  stopInstance: (c) => c.instances.stop(X),
  getInstanceUsage: (c) => c.instances.usage(X),
  getInstanceAccess: (c) => c.instances.access(X),
  getInstanceSizing: (c) => c.instances.sizing(X),
  getInstanceActivity: (c) => c.instances.activity(X),
  listInstanceVolumes: (c) => c.instances.listVolumes(X),
  // Instance orders
  listInstanceOrders: (c) => c.instanceOrders.list(),
  getInstanceOrder: (c) => c.instanceOrders.get(X),
  // Networks
  listNetworks: (c) => c.networks.list(),
  createNetwork: (c) => c.networks.create(B),
  quoteNetwork: (c) => c.networks.quote(),
  getNetwork: (c) => c.networks.get(X),
  deleteNetwork: (c) => c.networks.delete(X),
  listSubnets: (c) => c.networks.subnets.list(X),
  createSubnet: (c) => c.networks.subnets.create(X, B),
  getSubnet: (c) => c.networks.subnets.get(X),
  deleteSubnet: (c) => c.networks.subnets.delete(X),
  listFirewallRules: (c) => c.networks.firewallRules.list(X),
  createFirewallRule: (c) => c.networks.firewallRules.create(X, B),
  getFirewallRule: (c) => c.networks.firewallRules.get(X, Y),
  deleteFirewallRule: (c) => c.networks.firewallRules.delete(X),
  // Public IPs
  listPublicIPs: (c) => c.publicIps.list(),
  createPublicIP: (c) => c.publicIps.create(B),
  quotePublicIP: (c) => c.publicIps.quote(),
  getPublicIP: (c) => c.publicIps.get(X),
  deletePublicIP: (c) => c.publicIps.delete(X),
  attachPublicIP: (c) => c.publicIps.attach(X, B),
  detachPublicIP: (c) => c.publicIps.detach(X),
  listPortForwardingRules: (c) => c.publicIps.portForwardingRules.list(X),
  createPortForwardingRule: (c) => c.publicIps.portForwardingRules.create(X, B),
  getPortForwardingRule: (c) => c.publicIps.portForwardingRules.get(X, Y),
  deletePortForwardingRule: (c) => c.publicIps.portForwardingRules.delete(X),
  // Load balancers
  listLoadBalancers: (c) => c.loadBalancers.list(),
  createLoadBalancer: (c) => c.loadBalancers.create(B),
  getLoadBalancer: (c) => c.loadBalancers.get(X),
  updateLoadBalancer: (c) => c.loadBalancers.update(X, B),
  deleteLoadBalancer: (c) => c.loadBalancers.delete(X),
  setLoadBalancerSecurity: (c) => c.loadBalancers.setSecurity(X, B),
  listLoadBalancerWafEvents: (c) => c.loadBalancers.listWafEvents(X),
  // Tunnels
  listTunnels: (c) => c.tunnels.list(),
  createTunnel: (c) => c.tunnels.create(),
  getTunnel: (c) => c.tunnels.get(X),
  updateTunnel: (c) => c.tunnels.update(X, B),
  deleteTunnel: (c) => c.tunnels.delete(X),
  getTunnelSummary: (c) => c.tunnels.summary(),
  listTunnelDomains: (c) => c.tunnels.domains.list(X),
  addTunnelDomain: (c) => c.tunnels.domains.add(X, B),
  updateTunnelDomain: (c) => c.tunnels.domains.update(X, Y, B),
  removeTunnelDomain: (c) => c.tunnels.domains.remove(X, Y),
  verifyTunnelDomain: (c) => c.tunnels.domains.verify(X, Y),
  listTunnelCredentials: (c) => c.tunnels.credentials.list(),
  createTunnelCredential: (c) => c.tunnels.credentials.create(B),
  revokeTunnelCredential: (c) => c.tunnels.credentials.revoke(X),
  // Kubernetes
  listKubernetesClusters: (c) => c.kubernetes.list(),
  createKubernetesCluster: (c) => c.kubernetes.create(B),
  getKubernetesCluster: (c) => c.kubernetes.get(X),
  scaleKubernetesCluster: (c) => c.kubernetes.update(X, B),
  deleteKubernetesCluster: (c) => c.kubernetes.delete(X),
  upgradeKubernetesCluster: (c) => c.kubernetes.upgrade(X, B),
  resizeKubernetesClusterPlan: (c) => c.kubernetes.resizePlan(X, B),
  upgradeKubernetesClusterNetwork: (c) => c.kubernetes.upgradeNetwork(X, B),
  startKubernetesCluster: (c) => c.kubernetes.start(X),
  stopKubernetesCluster: (c) => c.kubernetes.stop(X),
  getKubernetesKubeconfig: (c) => c.kubernetes.getKubeconfig(X),
  listKubernetesClusterNodes: (c) => c.kubernetes.listNodes(X),
  getKubernetesWorkloads: (c) => c.kubernetes.getWorkloads(X),
  applyKubernetesManifest: (c) => c.kubernetes.applyManifest(X, B),
  getKubernetesLiveManifests: (c) => c.kubernetes.getLiveManifests(X),
  exposeKubernetesService: (c) => c.kubernetes.exposeService(X, B),
  syncKubernetesRouting: (c) => c.kubernetes.syncRouting(X),
  configureKubernetesEndpointAccess: (c) => c.kubernetes.configureEndpointAccess(X, B),
  listKubernetesNodePools: (c) => c.kubernetes.nodePools.list(X),
  createKubernetesNodePool: (c) => c.kubernetes.nodePools.create(X, B),
  scaleKubernetesNodePool: (c) => c.kubernetes.nodePools.scale(X, Y, B),
  deleteKubernetesNodePool: (c) => c.kubernetes.nodePools.delete(X, Y),
  listKubernetesAddons: (c) => c.kubernetes.addons.list(X),
  toggleKubernetesAddon: (c) => c.kubernetes.addons.toggle(X, Y, B),
  getKubernetesClusterCosts: (c) => c.kubernetes.getCosts(X),
  getKubernetesClusterCostRecommendations: (c) => c.kubernetes.getCostRecommendations(X),
  getKubernetesClusterCostInsights: (c) => c.kubernetes.getCostInsights(X),
  setKubernetesClusterCostInsights: (c) => c.kubernetes.setCostInsights(X, B),
  // Security groups
  listSecurityGroups: (c) => c.securityGroups.list(),
  createSecurityGroup: (c) => c.securityGroups.create(B),
  getSecurityGroup: (c) => c.securityGroups.get(X),
  deleteSecurityGroup: (c) => c.securityGroups.delete(X),
  replaceSecurityGroupRules: (c) => c.securityGroups.replaceRules(X, B),
  // Volumes
  listVolumes: (c) => c.volumes.list(),
  createVolume: (c) => c.volumes.create(B),
  getVolume: (c) => c.volumes.get(X),
  deleteVolume: (c) => c.volumes.delete(X),
  attachVolume: (c) => c.volumes.attach(X, B),
  detachVolume: (c) => c.volumes.detach(X),
  resizeVolume: (c) => c.volumes.resize(X, B),
  getVolumeSnapshotSchedule: (c) => c.volumes.getSnapshotSchedule(X),
  putVolumeSnapshotSchedule: (c) => c.volumes.setSnapshotSchedule(X, B),
  listVolumeSnapshots: (c) => c.volumes.snapshots.list(X),
  createVolumeSnapshot: (c) => c.volumes.snapshots.create(X, B),
  getVolumeUsage: (c) => c.volumes.usage(X),
  // Snapshots
  listSnapshots: (c) => c.snapshots.list(),
  quoteSnapshot: (c) => c.snapshots.quote({ size_gb: 10 }),
  getSnapshot: (c) => c.snapshots.get(X),
  deleteSnapshot: (c) => c.snapshots.delete(X),
  restoreSnapshot: (c) => c.snapshots.restore(X, B),
  getSnapshotUsage: (c) => c.snapshots.usage(X),
  // Databases
  listDatabases: (c) => c.databases.list(),
  createDatabase: (c) => c.databases.create(B),
  getDatabase: (c) => c.databases.get(X),
  deleteDatabase: (c) => c.databases.delete(X),
  replaceDatabaseAccessRules: (c) => c.databases.replaceAccessRules(X, B),
  setDatabaseSecurityGroups: (c) => c.databases.setSecurityGroups(X, B),
  changeDatabasePassword: (c) => c.databases.changePassword(X, B),
  resetDatabasePassword: (c) => c.databases.resetPassword(X),
  startDatabase: (c) => c.databases.start(X),
  stopDatabase: (c) => c.databases.stop(X),
  resizeDatabaseStorage: (c) => c.databases.resizeStorage(X, B),
  getDatabaseSnapshotSchedule: (c) => c.databases.getSnapshotSchedule(X),
  putDatabaseSnapshotSchedule: (c) => c.databases.setSnapshotSchedule(X, B),
  listDatabaseSnapshots: (c) => c.databases.snapshots.list(X),
  createDatabaseSnapshot: (c) => c.databases.snapshots.create(X, B),
  getDatabaseSnapshot: (c) => c.databases.snapshots.get(X, Y),
  deleteDatabaseSnapshot: (c) => c.databases.snapshots.delete(X, Y),
  listDatabaseOrders: (c) => c.databaseOrders.list(),
  getDatabaseOrder: (c) => c.databaseOrders.get(X),
  updateDatabase: (c) => c.databases.update(X, B),
  rebootDatabase: (c) => c.databases.reboot(X),
  resizeDatabase: (c) => c.databases.resize(X, B),
  getDatabaseMetrics: (c) => c.databases.metrics(X),
  listDatabaseMaintenance: (c) => c.databases.listMaintenance(X),
  applyDatabaseMaintenance: (c) => c.databases.applyMaintenance(X, Y),
  getDatabaseLogs: (c) => c.databases.logs(X),
  listDatabaseAlerts: (c) => c.databases.listAlerts(X),
  upsertDatabaseAlert: (c) => c.databases.putAlert(X, B),
  deleteDatabaseAlert: (c) => c.databases.deleteAlert(X, Y),
  createDatabaseUser: (c) => c.databases.createUser(X, B),
  deleteDatabaseUser: (c) => c.databases.deleteUser(X, Y),
  createLogicalDatabase: (c) => c.databases.createLogicalDatabase(X, B),
  deleteLogicalDatabase: (c) => c.databases.deleteLogicalDatabase(X, Y),
  listDatabaseReplicas: (c) => c.databases.listReplicas(X),
  createDatabaseReplica: (c) => c.databases.createReplica(X, B),
  promoteDatabaseReplica: (c) => c.databases.promote(X),
  failoverDatabase: (c) => c.databases.failover(X),
  configureDatabasePooling: (c) => c.databases.setPooling(X, B),
  listDatabasePrivateEndpoints: (c) => c.databases.listPrivateEndpoints(X),
  createDatabasePrivateEndpoint: (c) => c.databases.createPrivateEndpoint(X, B),
  deleteDatabasePrivateEndpoint: (c) => c.databases.deletePrivateEndpoint(X, Y),
  updateDatabaseExtensions: (c) => c.databases.setExtensions(X, B),
  getDatabaseInsights: (c) => c.databases.insights(X),
  getDatabaseRecommendations: (c) => c.databases.recommendations(X),
  upgradeDatabaseMajorVersion: (c) => c.databases.upgrade(X, B),
  listDatabaseBlueGreen: (c) => c.databases.listBlueGreen(X),
  createDatabaseBlueGreen: (c) => c.databases.createBlueGreen(X, B),
  switchoverDatabaseBlueGreen: (c) => c.databases.switchoverBlueGreen(X, Y),
  cancelDatabaseBlueGreen: (c) => c.databases.cancelBlueGreen(X, Y),
  mintDatabaseIAMToken: (c) => c.databases.createTemporaryLogin(X, B),
  exportDatabase: (c) => c.databases.export(X),
  listDatabaseExports: (c) => c.databases.listExports(X),
  listDatabaseParameterGroups: (c) => c.databaseParameterGroups.list(),
  createDatabaseParameterGroup: (c) => c.databaseParameterGroups.create(B),
  updateDatabaseParameterGroup: (c) => c.databaseParameterGroups.update(X, B),
  deleteDatabaseParameterGroup: (c) => c.databaseParameterGroups.delete(X),
  listDatabaseEncryptionKeys: (c) => c.databaseEncryptionKeys.list(),
  createDatabaseEncryptionKey: (c) => c.databaseEncryptionKeys.create(B),
  deleteDatabaseEncryptionKey: (c) => c.databaseEncryptionKeys.delete(X),
  enableDatabaseEncryptionKey: (c) => c.databaseEncryptionKeys.enable(X),
  disableDatabaseEncryptionKey: (c) => c.databaseEncryptionKeys.disable(X),
  // SSH keys
  listSSHKeys: (c) => c.sshKeys.list(),
  createSSHKey: (c) => c.sshKeys.create(B),
  getSSHKey: (c) => c.sshKeys.get(X),
  deleteSSHKey: (c) => c.sshKeys.delete(X),
  // Webhooks
  listWebhookEventTypes: (c) => c.webhooks.listEventTypes(),
  listWebhooks: (c) => c.webhooks.list(),
  createWebhook: (c) => c.webhooks.create(B),
  getWebhook: (c) => c.webhooks.get(X),
  updateWebhook: (c) => c.webhooks.update(X, B),
  deleteWebhook: (c) => c.webhooks.delete(X),
  testWebhook: (c) => c.webhooks.test(X),
  rotateWebhookSecret: (c) => c.webhooks.rotateSecret(X),
  listWebhookDeliveries: (c) => c.webhooks.deliveries.list(X),
  getWebhookDelivery: (c) => c.webhooks.deliveries.get(X, Y),
  redeliverWebhook: (c) => c.webhooks.deliveries.redeliver(X, Y),
  // Monitoring and alerts
  listAlertRules: (c) => c.alerts.rules.list(),
  getAlertRule: (c) => c.alerts.rules.get(X),
  createAlertRule: (c) => c.alerts.rules.create(B),
  updateAlertRule: (c) => c.alerts.rules.update(X, B),
  deleteAlertRule: (c) => c.alerts.rules.delete(X),
  testAlertRule: (c) => c.alerts.rules.test(X),
  listAlerts: (c) => c.alerts.list(),
  acknowledgeAlert: (c) => c.alerts.acknowledge(X),
  // Audit log
  listAuditLog: (c) => c.auditLog.list(),
  exportAuditLog: (c) => c.auditLog.export(),
  // Migrate
  listCloudConnections: (c) => c.migrate.connections.list(),
  createCloudConnection: (c) => c.migrate.connections.create(B),
  getCloudConnection: (c) => c.migrate.connections.get(X),
  updateCloudConnection: (c) => c.migrate.connections.update(X, B),
  deleteCloudConnection: (c) => c.migrate.connections.delete(X),
  listCloudScans: (c) => c.migrate.scans.list(X),
  startCloudScan: (c) => c.migrate.scans.start(X),
  getCloudScan: (c) => c.migrate.scans.get(X),
  listMigrations: (c) => c.migrate.migrations.list(),
  createMigration: (c) => c.migrate.migrations.create(B),
  getMigration: (c) => c.migrate.migrations.get(X),
  renameMigration: (c) => c.migrate.migrations.rename(X, B),
  deleteMigration: (c) => c.migrate.migrations.delete(X),
  updateMigrationItem: (c) => c.migrate.migrations.updateItem(X, B),
  exportMigrationTerraform: (c) => c.migrate.migrations.exportTerraform(X),
  sendMigrationInvites: (c) => c.migrate.migrations.sendInvites(X, B),
  createMigrationProposal: (c) => c.migrate.migrations.proposals.create(X),
  listMigrationProposals: (c) => c.migrate.migrations.proposals.list(X),
  getMigrationProposal: (c) => c.migrate.migrations.proposals.get(X, Y),
  applyMigrationProposal: (c) => c.migrate.migrations.proposals.apply(X, Y),
  listCloudProviders: (c) => c.migrate.providers.list(),
  createCloudAgentEnrollment: (c) => c.migrate.connections.enrollAgent(X),
  revokeCloudAgent: (c) => c.migrate.connections.revokeAgent(X),
  getCopyAccess: (c) => c.migrate.copyAccess.get(X),
  putCopyAccess: (c) => c.migrate.copyAccess.set(X, B),
  listBucketImports: (c) => c.migrate.bucketImports.list(),
  startBucketImport: (c) => c.migrate.bucketImports.start(B),
  getBucketImport: (c) => c.migrate.bucketImports.get(X),
  cancelBucketImport: (c) => c.migrate.bucketImports.cancel(X),
  resyncBucketImport: (c) => c.migrate.bucketImports.resync(X),
  startServerCopy: (c) => c.migrate.serverCopies.start(X, B),
  getServerCopyTemplate: (c) => c.migrate.serverCopies.getTemplate(X, B),
  listServerCopies: (c) => c.migrate.serverCopies.list(),
  getServerCopy: (c) => c.migrate.serverCopies.get(X),
  syncServerCopy: (c) => c.migrate.serverCopies.sync(X),
  cutOverServerCopy: (c) => c.migrate.serverCopies.cutOver(X),
  cancelServerCopy: (c) => c.migrate.serverCopies.cancel(X),
  startDatabaseImport: (c) => c.migrate.databaseImports.start(X, B),
  listDatabaseImports: (c) => c.migrate.databaseImports.list(),
  getDatabaseImport: (c) => c.migrate.databaseImports.get(X),
  checkDatabaseImportReadiness: (c) => c.migrate.databaseImports.checkReadiness(X),
  cutOverDatabaseImport: (c) => c.migrate.databaseImports.cutOver(X),
  cancelDatabaseImport: (c) => c.migrate.databaseImports.cancel(X),
  revokeDatabaseImportAccess: (c) => c.migrate.databaseImports.revokeAccess(X),
  startKubernetesMove: (c) => c.migrate.kubernetesMoves.start(X, B),
  listKubernetesMoves: (c) => c.migrate.kubernetesMoves.list(),
  getKubernetesMoveSourceAccess: (c) => c.migrate.kubernetesMoves.getSourceAccess(),
  getKubernetesMove: (c) => c.migrate.kubernetesMoves.get(X),
  previewKubernetesMove: (c) => c.migrate.kubernetesMoves.preview(X),
  applyKubernetesMove: (c) => c.migrate.kubernetesMoves.apply(X),
  syncKubernetesMoveVolumes: (c) => c.migrate.kubernetesMoves.syncVolumes(X),
  cutoverKubernetesMove: (c) => c.migrate.kubernetesMoves.cutOver(X, B),
  cancelKubernetesMove: (c) => c.migrate.kubernetesMoves.cancel(X),
  downloadKubernetesMoveManifests: (c) => c.migrate.kubernetesMoves.downloadManifests(X),
  // Certificates
  listCertificates: (c) => c.certificates.list(),
  requestCertificate: (c) => c.certificates.request(B),
  importCertificate: (c) => c.certificates.import(B),
  getCertificate: (c) => c.certificates.get(X),
  updateCertificate: (c) => c.certificates.update(X, B),
  deleteCertificate: (c) => c.certificates.delete(X),
  verifyCertificate: (c) => c.certificates.verify(X),
  reimportCertificate: (c) => c.certificates.reimport(X, B),
  exportCertificate: (c) => c.certificates.export(X),
  revokeCertificate: (c) => c.certificates.revoke(X),
  // Teams and access policies
  listIamMembers: (c) => c.iam.members.list(),
  listIamActions: (c) => c.iam.actions.list(),
  getIamSettings: (c) => c.iam.settings.get(),
  updateIamSettings: (c) => c.iam.settings.update(B),
  listIamTeams: (c) => c.iam.teams.list(),
  createIamTeam: (c) => c.iam.teams.create(B),
  getIamTeam: (c) => c.iam.teams.get(X),
  updateIamTeam: (c) => c.iam.teams.update(X, B),
  deleteIamTeam: (c) => c.iam.teams.delete(X),
  listIamTeamMembers: (c) => c.iam.teams.members.list(X),
  addIamTeamMember: (c) => c.iam.teams.members.add(X, Y),
  removeIamTeamMember: (c) => c.iam.teams.members.remove(X, Y),
  listIamPolicies: (c) => c.iam.policies.list(),
  createIamPolicy: (c) => c.iam.policies.create(B),
  getIamPolicy: (c) => c.iam.policies.get(X),
  updateIamPolicy: (c) => c.iam.policies.update(X, B),
  deleteIamPolicy: (c) => c.iam.policies.delete(X),
  listIamPolicyAttachments: (c) => c.iam.policies.attachments.list(X),
  attachIamPolicy: (c) => c.iam.policies.attachments.attach(X, B),
  detachIamPolicy: (c) => c.iam.policies.attachments.detach(X, Y as "team", Z),
  getIamEffectiveAccess: (c) => c.iam.effectiveAccess(X),
  simulateIamAccess: (c) => c.iam.simulate(B),
  // Serverless functions
  listFunctions: (c) => c.functions.list(),
  createFunction: (c) => c.functions.create(B),
  getFunction: (c) => c.functions.get(X),
  updateFunction: (c) => c.functions.update(X, B),
  deleteFunction: (c) => c.functions.delete(X),
  deployFunction: (c) => c.functions.deploy(X, B),
  invokeFunction: (c) => c.functions.invoke(X, {}),
  invokeFunctionAsync: (c) => c.functions.asyncInvocations.create(X, {}),
  listFunctionAsyncInvocations: (c) => c.functions.asyncInvocations.list(X),
  getFunctionAsyncInvocation: (c) => c.functions.asyncInvocations.get(X, Y),
  listFunctionVersions: (c) => c.functions.versions.list(X),
  activateFunctionVersion: (c) => c.functions.versions.activate(X, Y as unknown as number),
  listFunctionKeys: (c) => c.functions.keys.list(X),
  createFunctionKey: (c) => c.functions.keys.create(X, B),
  revokeFunctionKey: (c) => c.functions.keys.revoke(X, Y),
  listFunctionInvocations: (c) => c.functions.invocations.list(X),
  getFunctionInvocation: (c) => c.functions.invocations.get(X, Y),
  getFunctionMetrics: (c) => c.functions.metrics.get(X),
  listFunctionSchedules: (c) => c.functions.schedules.list(X),
  createFunctionSchedule: (c) => c.functions.schedules.create(X, B),
  updateFunctionSchedule: (c) => c.functions.schedules.update(X, Y, B),
  deleteFunctionSchedule: (c) => c.functions.schedules.delete(X, Y),
  listFunctionSecrets: (c) => c.functions.secrets.list(),
  setFunctionSecrets: (c) => c.functions.secrets.set([{ name: "A", value: "b" }]),
  deleteFunctionSecret: (c) => c.functions.secrets.delete(X),
  // Container registry
  getRegistryNamespace: (c) => c.registry.namespace.get(),
  setRegistryNamespace: (c) => c.registry.namespace.set(B),
  listRegistryRepositories: (c) => c.registry.repositories.list(),
  createRegistryRepository: (c) => c.registry.repositories.create(B),
  getRegistryRepository: (c) => c.registry.repositories.get(X),
  updateRegistryRepository: (c) => c.registry.repositories.update(X, B),
  deleteRegistryRepository: (c) => c.registry.repositories.delete(X),
  listRegistryTags: (c) => c.registry.tags.list(X),
  getRegistryTag: (c) => c.registry.tags.get(X, Y),
  deleteRegistryTag: (c) => c.registry.tags.delete(X, Y),
  listRegistryTokens: (c) => c.registry.tokens.list(),
  createRegistryToken: (c) => c.registry.tokens.create(B),
  deleteRegistryToken: (c) => c.registry.tokens.delete(X),
  // DNS
  listDNSZones: (c) => c.dns.zones.list(),
  createDNSZone: (c) => c.dns.zones.create(B),
  quoteDNSZones: (c) => c.dns.zones.quote(),
  getDNSZone: (c) => c.dns.zones.get(X),
  updateDNSZone: (c) => c.dns.zones.update(X, B),
  deleteDNSZone: (c) => c.dns.zones.delete(X),
  verifyDNSZone: (c) => c.dns.zones.verify(X),
  exportDNSZone: (c) => c.dns.zones.exportZoneFile(X),
  importDNSZone: (c) => c.dns.zones.importZoneFile(X, B),
  listDNSRecords: (c) => c.dns.records.list(X),
  createDNSRecord: (c) => c.dns.records.create(X, B),
  getDNSRecord: (c) => c.dns.records.get(X, Y),
  updateDNSRecord: (c) => c.dns.records.update(X, Y, B),
  deleteDNSRecord: (c) => c.dns.records.delete(X, Y),
  batchDNSRecords: (c) => c.dns.records.batch(X, B),
  // Domains
  listDomainTLDs: (c) => c.domains.listTlds(),
  searchDomains: (c) => c.domains.search({ query: "example" }),
  checkDomainTransfer: (c) => c.domains.checkTransfer({ name: "example.com" }),
  listDomains: (c) => c.domains.list(),
  registerDomain: (c) => c.domains.register(B),
  transferDomain: (c) => c.domains.transfer(B),
  getDomain: (c) => c.domains.get(X),
  updateDomain: (c) => c.domains.update(X, B),
  setDomainNameServers: (c) => c.domains.setNameServers(X, B),
  getDomainContact: (c) => c.domains.getContact(X),
  updateDomainContact: (c) => c.domains.updateContact(X, B),
  renewDomain: (c) => c.domains.renew(X),
  enableDomainPrivacy: (c) => c.domains.enablePrivacy(X),
  requestDomainAuthCode: (c) => c.domains.requestAuthCode(X),
  getDomainAuthCode: (c) => c.domains.getAuthCode(X),
  listDomainOrders: (c) => c.domains.orders.list(X),
  getDomainOrder: (c) => c.domains.orders.get(X),
  retryDomainOrderPayment: (c) => c.domains.orders.retryPayment(X),
  // Operations
  getOperation: (c) => c.operations.get(X),
  streamOperation: (c) => c.operations.stream(X).next(),
  // Object storage and buckets
  getObjectStorage: (c) => c.objectStorage.getStatus(),
  getObjectStorageUsage: (c) => c.objectStorage.getUsage(),
  updateObjectStorageSettings: (c) => c.objectStorage.updateSettings(B),
  listObjectStorageKeys: (c) => c.objectStorage.keys.list(),
  createObjectStorageKey: (c) => c.objectStorage.keys.create(B),
  revokeObjectStorageKey: (c) => c.objectStorage.keys.revoke(X),
  listBuckets: (c) => c.buckets.list(),
  listSharedBuckets: (c) => c.buckets.listShared(),
  createBucket: (c) => c.buckets.create(B),
  getBucket: (c) => c.buckets.get(X),
  updateBucket: (c) => c.buckets.update(X, B),
  deleteBucket: (c) => c.buckets.delete(X),
  getBucketStats: (c) => c.buckets.stats(X),
  emptyBucket: (c) => c.buckets.empty(X),
  getBucketCORS: (c) => c.buckets.getCors(X),
  putBucketCORS: (c) => c.buckets.setCors(X, B),
  getBucketLifecycle: (c) => c.buckets.getLifecycle(X),
  putBucketLifecycle: (c) => c.buckets.setLifecycle(X, B),
  getBucketTags: (c) => c.buckets.getTags(X),
  putBucketTags: (c) => c.buckets.setTags(X, B),
  getBucketObjectLock: (c) => c.buckets.getObjectLock(X),
  putBucketObjectLock: (c) => c.buckets.setObjectLock(X, B),
  listBucketObjects: (c) => c.buckets.objects.list(X),
  getBucketObjectMeta: (c) => c.buckets.objects.getMeta(X, { key: "a.txt" }),
  downloadBucketObject: (c) => c.buckets.objects.download(X, { key: "a.txt" }),
  presignBucketObjectDownload: (c) => c.buckets.objects.presignDownload(X, B),
  uploadBucketObject: (c) => c.buckets.objects.upload(X, { key: "a.txt" }, new Uint8Array([1, 2, 3])),
  presignBucketObjectUpload: (c) => c.buckets.objects.presignUpload(X, B),
  createBucketUploadForm: (c) => c.buckets.objects.createUploadForm(X, B),
  createBucketFolder: (c) => c.buckets.objects.createFolder(X, B),
  copyBucketObject: (c) => c.buckets.objects.copy(X, B),
  deleteBucketObjects: (c) => c.buckets.objects.delete(X, B),
  putBucketObjectTags: (c) => c.buckets.objects.setTags(X, B),
  setBucketObjectLock: (c) => c.buckets.objects.setLock(X, B),
  putBucketObjectVisibility: (c) => c.buckets.objects.setVisibility(X, B),
  restoreBucketObjectVersion: (c) => c.buckets.objects.restoreVersion(X, B),
  listBucketMultipartUploads: (c) => c.buckets.multipart.list(X),
  startBucketMultipartUpload: (c) => c.buckets.multipart.start(X, B),
  signBucketMultipartPart: (c) => c.buckets.multipart.signPart(X, B),
  signBucketMultipartParts: (c) => c.buckets.multipart.signParts(X, B),
  uploadBucketMultipartPart: (c) =>
    c.buckets.multipart.uploadPart(X, { key: "a.txt", upload_id: "u_1", part_number: 1 }, new Uint8Array([1, 2, 3])),
  completeBucketMultipartUpload: (c) => c.buckets.multipart.complete(X, B),
  abortBucketMultipartUpload: (c) => c.buckets.multipart.abort(X, B),
  listBucketShares: (c) => c.buckets.shares.list(X),
  createBucketShare: (c) => c.buckets.shares.create(X, B),
  revokeBucketShare: (c) => c.buckets.shares.revoke(X, Y),
  listBucketNotifications: (c) => c.buckets.notifications.list(X),
  createBucketNotification: (c) => c.buckets.notifications.create(X, B),
  updateBucketNotification: (c) => c.buckets.notifications.update(X, Y, B),
  deleteBucketNotification: (c) => c.buckets.notifications.delete(X, Y),
  listBucketDomains: (c) => c.buckets.domains.list(X),
  createBucketDomain: (c) => c.buckets.domains.create(X, B),
  updateBucketDomain: (c) => c.buckets.domains.update(X, Y, B),
  deleteBucketDomain: (c) => c.buckets.domains.delete(X, Y),
};

/**
 * Routes the SDK covers that the vendored spec may not list yet, keyed by
 * "METHOD /path". They match a spec operation by route, whatever its
 * operationId turns out to be.
 */
const byRoute: Record<string, Call> = {
  "DELETE /me": (c) => c.me.revoke(),
};

/**
 * Spec operations the SDK deliberately has no method for yet, with the
 * reason. `npm run generate` leaves out their types too.
 */
const notInSdk: Record<string, string> = JSON.parse(
  readFileSync(new URL("../scripts/not-in-sdk.json", import.meta.url), "utf8"),
);

interface SpecOperation {
  operationId: string;
  method: string;
  path: string;
}

type PathItems = Record<string, Record<string, unknown>>;

/**
 * The vendored spec, plus spec/pending/*.yaml where it lacks a route or
 * method: the same merge `npm run generate` does.
 */
function loadSpec(): { paths: PathItems } {
  const doc = parse(readFileSync(new URL("../spec/public-api.yaml", import.meta.url), "utf8"));
  const dir = new URL("../spec/pending/", import.meta.url);
  // spec/pending/ is absent (git keeps no empty folder) while nothing is pending.
  const files = existsSync(dir) ? readdirSync(dir) : [];
  for (const file of files.filter((f) => f.endsWith(".yaml"))) {
    const pending: { paths?: PathItems; "x-pending-replace-until"?: string } = parse(
      readFileSync(new URL(file, dir), "utf8"),
    );
    // A replace file only changes operations the spec already has; their routes stay the same.
    if (pending["x-pending-replace-until"] !== undefined) continue;
    for (const [route, item] of Object.entries(pending.paths ?? {})) {
      doc.paths[route] ??= {};
      for (const [key, value] of Object.entries(item)) doc.paths[route][key] ??= value;
    }
  }
  // Where the spec repeats an operationId on two routes, the SDK names one itself (as generate.mjs does).
  const renamed: Record<string, string> = JSON.parse(
    readFileSync(new URL("../scripts/renamed-operations.json", import.meta.url), "utf8"),
  );
  for (const [route, id] of Object.entries(renamed)) {
    if (route.startsWith("$")) continue;
    const [method = "", path = ""] = route.split(" ");
    const op = doc.paths[path]?.[method.toLowerCase()] as { operationId?: string } | undefined;
    if (op) op.operationId = id;
  }
  return doc;
}

function specOperations(): SpecOperation[] {
  const doc = loadSpec();
  const out: SpecOperation[] = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const method of ["get", "post", "put", "patch", "delete"]) {
      const op = item[method] as { operationId?: string } | undefined;
      if (op)
        out.push({
          operationId: op.operationId ?? "",
          method: method.toUpperCase(),
          path: path.replace(/^\/public\/v1/, ""),
        });
    }
  }
  return out;
}

/** The spec path with each `{param}` filled in the order the table's calls use: x_1, y_2, then z_3. */
function expectedPath(template: string): string {
  const ids = [X, Y, Z];
  let n = 0;
  return `/public/v1${template.replace(/\{[^}]+\}/g, () => ids[n++] ?? Z)}`;
}

/** Writes that change nothing and take no Idempotency-Key, so the SDK sends none. */
const noIdempotencyKey = new Set(["draftGoal", "revealInstanceAppCredentials"]);

const sse = 'event: operation\ndata: {"id":"x_1","status":"succeeded"}\n\n';

describe("spec coverage", () => {
  const ops = specOperations();

  it("reads the spec", () => {
    expect(ops.length).toBeGreaterThan(150);
  });

  it("maps every spec operation to an SDK method", () => {
    const missing = ops.filter(
      (op) => !table[op.operationId] && !byRoute[`${op.method} ${op.path}`] && !notInSdk[op.operationId],
    );
    expect(missing.map((op) => `${op.operationId} (${op.method} ${op.path})`)).toEqual([]);
  });

  it("leaves out only operations the spec has and the table does not", () => {
    const ids = new Set(ops.map((op) => op.operationId));
    expect(Object.keys(notInSdk).filter((id) => !ids.has(id) || table[id])).toEqual([]);
  });

  it("has no table entry for an operation the spec does not have", () => {
    const ids = new Set(ops.map((op) => op.operationId));
    expect(Object.keys(table).filter((id) => !ids.has(id))).toEqual([]);
  });

  for (const op of ops) {
    const call = table[op.operationId] ?? byRoute[`${op.method} ${op.path}`];
    if (!call) continue;
    it(`${op.operationId}: ${op.method} ${op.path}`, async () => {
      const { client, calls } = mockClient((c) =>
        c.url.pathname.endsWith("/events")
          ? new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } })
          : json(200, { data: [], next_cursor: null }),
      );
      await call(client);
      expect(calls).toHaveLength(1);
      expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(`${op.method} ${expectedPath(op.path)}`);
      const write = op.method !== "GET" && !noIdempotencyKey.has(op.operationId);
      expect(calls[0]?.headers.has("idempotency-key")).toBe(write);
    });
  }

  for (const [route, call] of Object.entries(byRoute)) {
    it(`${route} (added to the API; may precede the vendored spec)`, async () => {
      const { client, calls } = mockClient(() => new Response(null, { status: 204 }));
      await call(client);
      const [method, path] = route.split(" ");
      expect(`${calls[0]?.method} ${calls[0]?.url.pathname}`).toBe(`${method} /public/v1${path}`);
    });
  }
});
