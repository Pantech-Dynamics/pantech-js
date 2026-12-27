// Gives a service on your own machine a public HTTPS address with Pantech
// Tunnel, and creates the credential the pantech-tunnel client logs in with.
//
//   PANTECH_API_KEY=PAN_… node examples/tunnel.ts myapp 3000 [credential-file]
//
// Why: your service gets a public URL without opening a port on your router
// or firewall; the client connects out to Pantech and traffic comes back
// through that connection.
//
// The credential's secret is shown only once: it is written to
// credential-file (default tunnel-credential.txt, readable by you alone),
// never printed. Tunnels are a preview, enabled per organization: until then
// this fails with TUNNELS_NOT_ENABLED.
import { writeFileSync } from "node:fs";
import { isPantechError, Pantech } from "@pantechdynamic/sdk";

const [name, port = "3000", credentialFile = "tunnel-credential.txt"] = process.argv.slice(2);
if (!name) {
  console.error("Usage: node examples/tunnel.ts <name> [port] [credential-file]");
  process.exit(2);
}

const client = new Pantech();

try {
  let tunnel = null;
  for await (const t of client.tunnels.listAll()) {
    if (t.name === name) tunnel = t;
  }
  tunnel ??= await client.tunnels.create({ name, description: `Local port ${port}` });
  console.log(`Tunnel ${tunnel.name}: ${tunnel.url} (${tunnel.status})`);

  // Sent once and never retried: the API never sends a secret twice.
  const credential = await client.tunnels.credentials.create({ name: `${name}-machine` });
  if (credential.secret === null) throw new Error("No secret in the answer; create the credential again.");
  writeFileSync(credentialFile, credential.secret, { mode: 0o600 });
  console.log(`Credential ${credential.id}: secret written to ${credentialFile}`);

  // The secret goes in on standard input, never as an argument, so it stays
  // out of shell history and the process list.
  console.log("\nOn the machine that runs the service:");
  console.log(`  pantech-tunnel login --credential - < ${credentialFile}`);
  console.log(`  pantech-tunnel http ${port} --name ${tunnel.name}`);

  const summary = await client.tunnels.summary();
  console.log(
    `\nThis month: ${summary.tunnels} of ${summary.max_tunnels} tunnels, ${summary.data_bytes} bytes carried.`,
  );
} catch (err) {
  if (!isPantechError(err)) throw err;
  if (err.code === "TUNNELS_NOT_ENABLED") {
    console.error("Pantech Tunnel is not enabled for your organization yet. Ask support to turn it on.");
  } else if (err.code === "TUNNEL_NAME_TAKEN") {
    console.error(`The name ${name} is taken. Choose another one.`);
  } else {
    console.error(`${err.status ?? ""} ${err.code ?? ""}: ${err.detail ?? err.message}`);
  }
  process.exitCode = 1;
}
