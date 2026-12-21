/**
 * Send the packaged zip to Microsoft Edge Add-ons (the same zip the Chrome Web
 * Store gets, made by `npm run package`).
 *
 * Usage: npm run edge:upload     upload releases/rednote-exporter-v<version>.zip as the draft
 *        npm run edge:publish    submit the draft for review
 *
 * Two steps on purpose: an upload only replaces the draft, while a publish
 * goes to review and then to every user. The API cannot change the listing
 * (descriptions, images, the privacy form); that stays in Partner Center.
 *
 * Credentials: ~/.config/secrets/microsoft.env with EDGE_CLIENT_ID, EDGE_API_KEY and
 * EDGE_PRODUCT_ID (Partner Center → Edge → Publish API). The API key expires
 * and has to be made again there; an expired one shows up here as HTTP 401.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const API_ROOT = "https://api.addons.microsoftedge.microsoft.com/v1/products";
const SECRETS_FILE = join(homedir(), ".config/secrets/microsoft.env");
const POLL_INTERVAL_MS = 5000;
// An upload is checked within a minute or two; give up after ten.
const POLL_LIMIT = 120;

/** KEY=value lines, read as text: the file is never run through a shell, so a value can hold any character. */
function readSecrets() {
  const secrets = {};
  for (const line of readFileSync(SECRETS_FILE, "utf8").split("\n")) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match) secrets[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  for (const key of ["EDGE_CLIENT_ID", "EDGE_API_KEY", "EDGE_PRODUCT_ID"]) {
    if (!secrets[key]) throw new Error(`${key} is missing from ${SECRETS_FILE}`);
  }
  return secrets;
}

const secrets = readSecrets();
const productUrl = `${API_ROOT}/${secrets.EDGE_PRODUCT_ID}`;
const authHeaders = { Authorization: `ApiKey ${secrets.EDGE_API_KEY}`, "X-ClientID": secrets.EDGE_CLIENT_ID };

/**
 * Both upload and publish answer 202 with the operation's id in the Location
 * header and do the work afterwards, so a 202 alone says nothing about the
 * outcome: the operation has to be polled until it leaves InProgress.
 */
async function startOperation(url, init) {
  const response = await fetch(url, { ...init, headers: { ...authHeaders, ...init.headers } });
  if (response.status !== 202) {
    throw new Error(`HTTP ${response.status} from ${url}\n${await response.text()}`);
  }
  const operationId = response.headers.get("location");
  if (!operationId) throw new Error("202 without a Location header: no operation to follow");
  return operationId;
}

async function waitForOperation(statusUrl) {
  for (let attempt = 0; attempt < POLL_LIMIT; attempt++) {
    const response = await fetch(statusUrl, { headers: authHeaders });
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${statusUrl}\n${await response.text()}`);
    const operation = await response.json();
    if (operation.status !== "InProgress") return operation;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Still InProgress after ${(POLL_LIMIT * POLL_INTERVAL_MS) / 60000} minutes: ${statusUrl}`);
}

/** Prints the whole answer: a failure's reason is in fields (message, errorCode, errors) that vary by case. */
function report(step, operation) {
  console.log(JSON.stringify(operation, null, 2));
  if (operation.status !== "Succeeded") {
    console.error(`\n✗ ${step} did not succeed (status: ${operation.status}).`);
    process.exit(1);
  }
}

async function upload() {
  const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
  const zipPath = `releases/rednote-exporter-v${version}.zip`;
  const operationId = await startOperation(`${productUrl}/submissions/draft/package`, {
    method: "POST",
    headers: { "Content-Type": "application/zip" },
    body: readFileSync(zipPath),
  });
  console.log(`Uploading ${zipPath}, operation ${operationId}`);
  report("Upload", await waitForOperation(`${productUrl}/submissions/draft/package/operations/${operationId}`));
  console.log(`\n✓ ${zipPath} is the draft on Edge Add-ons. Not submitted: run "npm run edge:publish" for that.`);
}

async function publish() {
  const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
  const operationId = await startOperation(`${productUrl}/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Shown to the reviewer, not to users.
    body: JSON.stringify({
      notes: `Version ${version}. To test: open any post on www.xiaohongshu.com or www.rednote.com (no login needed), click the toolbar icon to open the side panel, then download the post or export the note list.`,
    }),
  });
  console.log(`Submitting the draft, operation ${operationId}`);
  report("Publish", await waitForOperation(`${productUrl}/submissions/operations/${operationId}`));
  console.log("\n✓ Submitted for review. Partner Center shows when it goes live.");
}

const command = process.argv[2];
if (command === "upload") await upload();
else if (command === "publish") await publish();
else {
  console.error("Usage: node scripts/edge.mjs upload|publish");
  process.exit(2);
}
