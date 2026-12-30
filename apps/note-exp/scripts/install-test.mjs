/**
 * Installs the built extension into a browser that already has pages open, and
 * checks that a note opened before the install can be downloaded without
 * reloading it. Many people install while looking at the note they want.
 *
 * Usage: npm run build && npm run test:install -- [--only=<text>] [--shots=<dir>] [--dist=<dir>]
 *
 * Runs headless. Every address resolves to a server started here, so nothing
 * reaches Xiaohongshu, RedNote or our own stats; the stats the extension sends
 * are kept and checked instead. Needs a Chromium that takes extensions over the
 * debugging pipe: CHROMIUM_PATH, or the newest one Playwright has downloaded.
 */
import { spawn, execFileSync } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCENARIO_TIMEOUT_MS = 60_000;
// Longer than the 30 s the extension itself gives a file (FIRST_BYTE_TIMEOUT_MS
// in background.ts), so that a stuck one is reported with its own error code.
const DOWNLOAD_TIMEOUT_MS = 35_000;
const BROWSERS_AT_ONCE = 3;

const option = (name) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);

const DIST_DIR = resolve(option("dist") ?? join(APP_DIR, "dist"));

// ------------------------------------------------------------ Fake websites

const sampleNote = (kind) =>
  JSON.parse(readFileSync(join(APP_DIR, "demo", `single-note__INITIAL_STATE__.${kind}.json`), "utf8"));
const NOTES = { images: sampleNote("image"), video: sampleNote("video") };

const RED_NOTE = "https://www.rednote.com";
const XHS = "https://www.xiaohongshu.com";
const noteUrl = (origin, kind) => `${origin}/explore/${NOTES[kind].noteId}?xsec_token=test`;

/** A page as the site's server renders it: the note is in __INITIAL_STATE__. */
function pageHtml(path) {
  const note = Object.values(NOTES).find((candidate) => path.includes(candidate.noteId));
  const state = note
    ? { note: { currentNoteId: note.noteId, noteDetailMap: { [note.noteId]: { note } } } }
    : { feed: { feeds: [] } };
  const json = JSON.stringify(state).replace(/</g, "\\u003c");
  return `<!doctype html><meta charset="utf-8"><title>${note ? "note" : "home"}</title>
<script>window.__INITIAL_STATE__ = ${json};</script>`;
}

const MEDIA_BYTES = Buffer.alloc(4096, 7);

/** Serves every host. `pageLoads` counts documents, `stats` keeps our events. */
async function startServer(workDir) {
  const pageLoads = new Map();
  const stats = [];
  const handle = (request, response) => {
    const host = (request.headers.host ?? "").split(":")[0];
    if (host === "stats.lab115.com") {
      let body = "";
      request.on("data", (part) => (body += part));
      request.on("end", () => {
        if (request.method === "POST") {
          const { payload } = JSON.parse(body);
          stats.push({ name: payload.name, ...payload.data });
        }
        response.writeHead(200, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
          "Content-Type": "application/json",
        });
        response.end("{}");
      });
      return;
    }
    if (host === "www.rednote.com" || host === "www.xiaohongshu.com") {
      const address = `https://${host}${request.url}`;
      pageLoads.set(address, (pageLoads.get(address) ?? 0) + 1);
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end(pageHtml(request.url));
      return;
    }
    if (/xhscdn|rednotecdn/.test(host)) {
      response.writeHead(200, {
        "Content-Type": host.includes("video") ? "video/mp4" : "image/jpeg",
        "Content-Length": MEDIA_BYTES.length,
      });
      response.end(MEDIA_BYTES);
      return;
    }
    response.writeHead(404).end();
  };

  const keyFile = join(workDir, "key.pem");
  const certFile = join(workDir, "cert.pem");
  execFileSync(
    "openssl",
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-keyout", keyFile, "-out", certFile],
    { stdio: "ignore" },
  );
  const servers = [
    createHttpsServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, handle),
    createHttpServer(handle),
  ];
  const [securePort, plainPort] = await Promise.all(
    servers.map(
      (server) => new Promise((done) => server.listen(0, "127.0.0.1", () => done(server.address().port))),
    ),
  );
  return {
    pageLoads,
    stats,
    securePort,
    plainPort,
    close: () =>
      servers.forEach((server) => {
        server.closeAllConnections();
        server.close();
      }),
  };
}

// ----------------------------------------------------------------- Browser

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const roots = [join(homedir(), "Library/Caches/ms-playwright"), join(homedir(), ".cache/ms-playwright")];
  const programs = [
    "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-linux64/chrome",
    "chrome-linux/chrome",
  ];
  for (const root of roots.filter(existsSync)) {
    const builds = readdirSync(root)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((left, right) => Number(right.split("-")[1]) - Number(left.split("-")[1]));
    for (const build of builds) {
      const found = programs.map((program) => join(root, build, program)).find(existsSync);
      if (found) return found;
    }
  }
  throw new Error("No Chromium found: set CHROMIUM_PATH, or run `npx playwright install chromium`");
}

const sleep = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));

async function waitFor(description, check, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${description}`);
    await sleep(100);
  }
}

/** A headless browser driven over the debugging pipe, the only way to load an extension into a running one. */
function startBrowser(chromium, workDir, server) {
  const profileDir = join(workDir, "profile");
  const downloadDir = join(workDir, "downloads");
  mkdirSync(join(profileDir, "Default"), { recursive: true });
  mkdirSync(downloadDir);
  // Set as a preference, not through the debugger: that would replace the
  // file names the extension asks for.
  writeFileSync(
    join(profileDir, "Default", "Preferences"),
    JSON.stringify({ download: { default_directory: downloadDir, prompt_for_download: false } }),
  );
  const child = spawn(
    chromium,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "--no-first-run",
      "--no-default-browser-check",
      // Cookies are encrypted with a key from the system's keychain; without
      // these two, macOS holds back every page until someone allows that.
      "--use-mock-keychain",
      "--password-store=basic",
      "--disable-background-networking",
      "--disable-component-update",
      "--ignore-certificate-errors",
      `--host-resolver-rules=MAP *:443 127.0.0.1:${server.securePort}, MAP *:80 127.0.0.1:${server.plainPort}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1536,860",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
  );
  const exited = new Promise((done) => child.once("exit", done));
  const pending = new Map();
  let lastId = 0;
  let buffered = "";
  child.stdio[4].on("data", (part) => {
    buffered += part;
    for (let end = buffered.indexOf("\0"); end >= 0; end = buffered.indexOf("\0")) {
      const message = JSON.parse(buffered.slice(0, end));
      buffered = buffered.slice(end + 1);
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(`${request.method}: ${message.error.message}`));
      else request.resolve(message.result);
    }
  });
  child.stdio[3].on("error", () => {}); // the browser is gone; `exited` says so

  const send = (method, params = {}, sessionId) =>
    new Promise((resolveSend, reject) => {
      lastId += 1;
      pending.set(lastId, { resolve: resolveSend, reject, method });
      child.stdio[3].write(`${JSON.stringify({ id: lastId, method, params, sessionId })}\0`);
    });

  /** The page whose address matches, once it is there. */
  async function page(description, matches) {
    const target = await waitFor(description, async () => {
      const { targetInfos } = await send("Target.getTargets");
      return targetInfos.find((info) => info.type === "page" && matches(info.url));
    });
    const { sessionId } = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    const evaluate = async (expression, { gesture = false } = {}) => {
      const { result, exceptionDetails } = await send(
        "Runtime.evaluate",
        { expression, awaitPromise: true, returnByValue: true, userGesture: gesture },
        sessionId,
      );
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    return {
      targetId: target.targetId,
      evaluate,
      /** A real mouse click: chrome.sidePanel.open refuses anything less. */
      async click(expression) {
        const point = await evaluate(`(() => {
          const element = ${expression};
          element.scrollIntoView({ block: "center" });
          const box = element.getBoundingClientRect();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        })()`);
        for (const type of ["mousePressed", "mouseReleased"]) {
          await send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 }, sessionId);
        }
      },
      async screenshot(file) {
        const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
        writeFileSync(file, Buffer.from(data, "base64"));
      },
    };
  }

  return {
    send,
    page,
    downloadDir,
    async close() {
      child.kill();
      await exited;
    },
  };
}

// --------------------------------------------------------------- Scenarios

function filesUnder(directory) {
  return readdirSync(directory, { recursive: true })
    .map((name) => join(directory, name))
    .filter((path) => statSync(path).isFile());
}

const check = (condition, message) => {
  if (!condition) throw new Error(message);
};

/** Opens a tab and marks its page, so a reload in between would show. */
async function openPage(browser, url, { newWindow = false } = {}) {
  await browser.send("Target.createTarget", { url, newWindow });
  const page = await browser.page(url, (address) => address === url);
  // A new tab starts out as about:blank, which counts as loaded too.
  await waitFor("the page to load", () =>
    page.evaluate("!!window.__INITIAL_STATE__ && document.readyState === 'complete'"),
  );
  await page.evaluate("window.openedBeforeInstall = true");
  return page;
}

async function install(browser) {
  await browser.send("Extensions.loadUnpacked", { path: DIST_DIR });
  const welcome = await browser.page("the welcome page", (address) => address.includes("/welcome.html"));
  await waitFor("the welcome page's buttons", () => welcome.evaluate("!!document.querySelector('button')"));
  return welcome;
}

async function openPanel(browser) {
  const panel = await browser.page("the side panel", (address) => address.includes("/sidepanel.html"));
  // The target is listed before its document is there.
  await waitFor("the side panel to load", () =>
    panel.evaluate("!!globalThis.chrome?.tabs && !!document.querySelector('button')"),
  );
  return panel;
}

const activeTabUrl = (panel) =>
  panel.evaluate("chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => tab?.url)");

/** Downloads what the panel shows and checks the files that arrive. */
async function downloadNote({ browser, server, panel, page, url, kind }) {
  const note = NOTES[kind];
  const title = JSON.stringify(note.user.nickname ?? note.user.nickName);
  // Shown without touching a tab: the panel opens on the note by itself.
  await waitFor("the panel to show the note", () => panel.evaluate(`document.body.innerText.includes(${title})`));
  // The footer's download button is the panel's only primary button by now.
  await waitFor("the download button", () => panel.evaluate("!!document.querySelector('button.bg-brand:not([disabled])')"));
  await panel.click("[...document.querySelectorAll('button.bg-brand:not([disabled])')].at(-1)");

  const download = await waitFor(
    "the download to finish",
    () => server.stats.find((stat) => stat.name === "download"),
    DOWNLOAD_TIMEOUT_MS,
  ).catch(async (error) => {
    const state = await panel.evaluate(`chrome.downloads.search({}).then((items) => JSON.stringify({
      panel: document.body.innerText.slice(-120),
      downloads: items.map((item) => [item.state, item.bytesReceived, item.error ?? ""].join(" ")),
    }))`);
    throw new Error(`${error.message}; ${state}`);
  });
  check(download.failed === 0, `${download.failed} of ${download.files} files failed: ${download.fail_reason}`);
  const expected = note.imageList.length + 1 + (kind === "video" ? 1 : 0); // + the text file
  check(download.files === expected, `asked for ${download.files} files, the note has ${expected}`);
  const files = await waitFor("the files on disk", () => {
    const found = filesUnder(browser.downloadDir).filter((path) => !path.endsWith(".crdownload"));
    return found.length >= expected && found;
  });
  check(files.length === expected, `${files.length} files on disk instead of ${expected}`);
  check(new Set(files.map(dirname)).size === 1, "the files are not in one folder");
  check(dirname(files[0]) !== browser.downloadDir, "the files are not in the note's folder");
  for (const path of files) check(statSync(path).size > 0, `${basename(path)} is empty`);
  if (kind === "video") check(files.some((path) => path.endsWith(".mp4")), "no video among the files");

  check(await page.evaluate("window.openedBeforeInstall === true"), "the note's page was reloaded");
  check(server.pageLoads.get(url) === 1, `the note's page was loaded ${server.pageLoads.get(url)} times`);
  return `${files.length} files in "${basename(dirname(files[0]))}"`;
}

const event = (server, name) =>
  waitFor(`the ${name} stat`, () => server.stats.find((stat) => stat.name === name));

/** The toolbar icon's way in: on the note's own tab, without the welcome page's button. */
async function fromToolbar({ browser, server }, origin, kind) {
  const url = noteUrl(origin, kind);
  const page = await openPage(browser, url);
  const welcome = await install(browser);
  await welcome.evaluate(`chrome.tabs.query({ url: ${JSON.stringify(`${origin}/*`)} }).then(([tab]) => {
    window.noteTab = tab;
  })`);
  // Headless has no toolbar to click, so the panel is opened from a page of
  // ours; the note's tab comes to the front as it would be for a real click.
  await welcome.evaluate(
    `Promise.all([
      chrome.sidePanel.open({ windowId: window.noteTab.windowId }),
      chrome.tabs.update(window.noteTab.id, { active: true }),
    ]).then(() => true)`,
    { gesture: true },
  );
  const panel = await openPanel(browser);
  return downloadNote({ browser, server, panel, page, url, kind });
}

/** The welcome page's main button, with the note open since before the install. */
async function fromWelcome({ browser, server, shot }, origin, kind, { newWindow = false } = {}) {
  const url = noteUrl(origin, kind);
  const page = await openPage(browser, url, { newWindow });
  const welcome = await install(browser);
  await shot(welcome, "welcome-note-open");
  const opened = await event(server, "welcome_open");
  check(opened.tab === "note", `welcome_open says tab=${opened.tab}`);
  await welcome.click("document.querySelector('button')");
  const panel = await openPanel(browser);
  await waitFor("the note's tab to be in front", async () => (await activeTabUrl(panel)) === url);
  const clicked = await event(server, "welcome_click");
  check(clicked.to === "tab", `welcome_click says to=${clicked.to}`);
  const result = await downloadNote({ browser, server, panel, page, url, kind });
  await shot(panel, "panel-after-download");
  const panelOpened = await event(server, "popup_open");
  check(panelOpened.page === "note", `the panel opened over page=${panelOpened.page}`);
  return result;
}

const SCENARIOS = {
  "toolbar icon, image note, rednote.com": (context) => fromToolbar(context, RED_NOTE, "images"),
  "toolbar icon, video note, xiaohongshu.com": (context) => fromToolbar(context, XHS, "video"),
  "welcome button, image note, xiaohongshu.com": (context) => fromWelcome(context, XHS, "images"),
  "welcome button, video note, rednote.com": (context) => fromWelcome(context, RED_NOTE, "video"),
  "welcome button, note in another window": (context) =>
    fromWelcome(context, RED_NOTE, "images", { newWindow: true }),

  "welcome button, note preferred over a home page opened later": async (context) => {
    const { browser, server } = context;
    const url = noteUrl(RED_NOTE, "images");
    await openPage(browser, url);
    await openPage(browser, `${RED_NOTE}/explore`);
    const welcome = await install(browser);
    await event(server, "welcome_open");
    await welcome.click("document.querySelector('button')");
    const panel = await openPanel(browser);
    await waitFor("the note's tab to be in front", async () => (await activeTabUrl(panel)) === url);
    return "went to the note";
  },

  "welcome button, note closed meanwhile": async ({ browser, server }) => {
    const page = await openPage(browser, noteUrl(RED_NOTE, "images"));
    const welcome = await install(browser);
    await event(server, "welcome_open");
    await browser.send("Target.closeTarget", { targetId: page.targetId });
    await welcome.click("document.querySelector('button')");
    const panel = await openPanel(browser);
    await waitFor("the site's home page", async () => (await activeTabUrl(panel)) === `${RED_NOTE}/`);
    return "fell back to the home page";
  },

  "welcome button, no site open": async ({ browser, server, shot }) => {
    const welcome = await install(browser);
    await shot(welcome, "welcome-nothing-open");
    const opened = await event(server, "welcome_open");
    check(opened.tab === "none", `welcome_open says tab=${opened.tab}`);
    await welcome.click("document.querySelector('button')");
    const panel = await openPanel(browser);
    await waitFor("a site's home page", async () =>
      [`${RED_NOTE}/`, `${XHS}/`].includes(await activeTabUrl(panel)),
    );
    const clicked = await event(server, "welcome_click");
    check(clicked.to === "home", `welcome_click says to=${clicked.to}`);
    return "opened the home page with the panel";
  },
};

async function runScenario(chromium, name, run) {
  const workDir = mkdtempSync(join(tmpdir(), "note-exp-install-"));
  const startedAt = Date.now();
  let server;
  let browser;
  let timer;
  try {
    server = await startServer(workDir);
    browser = startBrowser(chromium, workDir, server);
    const shotsDir = option("shots");
    const shot = async (page, label) => {
      if (!shotsDir) return;
      mkdirSync(shotsDir, { recursive: true });
      await page.screenshot(join(shotsDir, `${label}--${name.replace(/[^a-z0-9]+/gi, "-")}.png`));
    };
    const detail = await Promise.race([
      run({ browser, server, shot }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("the scenario took too long")), SCENARIO_TIMEOUT_MS);
      }),
    ]);
    return { name, ok: true, detail, seconds: (Date.now() - startedAt) / 1000 };
  } catch (error) {
    return { name, ok: false, detail: error.message, seconds: (Date.now() - startedAt) / 1000 };
  } finally {
    clearTimeout(timer);
    await browser?.close();
    server?.close();
    // The browser may still be writing its profile as it goes down.
    rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

check(existsSync(join(DIST_DIR, "manifest.json")), "dist/ is missing: run `npm run build` first");
const chromium = findChromium();
const queue = Object.entries(SCENARIOS).filter(([name]) => name.includes(option("only") ?? ""));
let failures = 0;
await Promise.all(
  Array.from({ length: BROWSERS_AT_ONCE }, async () => {
    while (queue.length) {
      const [name, run] = queue.shift();
      const { ok, detail, seconds } = await runScenario(chromium, name, run);
      if (!ok) failures += 1;
      console.log(`${ok ? "ok  " : "FAIL"}  ${name}: ${detail} (${seconds.toFixed(1)} s)`);
    }
  }),
);
process.exitCode = failures ? 1 : 0;
