import { randomBytes, timingSafeEqual } from "node:crypto";
import { unlinkSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { atomicWrite } from "../src/cli/fsutil.js";
import { ensureSelfIgnore } from "../src/cli/state.js";
import { CONFIG_FILE } from "../src/cli/validate.js";
import { listProjects, projectTypes, sampleHeadings } from "./connect.js";
import { createConfigRepo, previewSave, save, type Stage } from "./persist.js";
import { choiceFile, workspaceState } from "./workspace.js";
import { createPanel, DEFAULT_CONSTRAINTS, read } from "./setup.js";

export { DRAFT_FILE } from "./setup.js";

const MAX_BODY = 1_000_000;
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface UiServer {
  url: string;
  close: () => Promise<void>;
  server: Server;
}

// A local control panel for liftoff.yaml. It only ever listens on 127.0.0.1, answers only requests that carry the
// session token and a local Host header, and writes through the same validator the CLI uses.
export async function startUi(opts: { root: string; page: string; wizard?: string; assetsDir?: string; port?: number }): Promise<UiServer> {
  const {
    root,
    draftFile,
    preview,
    state,
    apply,
    inside,
    included,
    onboarding,
    shareWith,
    writing,
    stageOf,
    cfgInsecure,
    setupState,
    panelState,
    poSetup,
    tlSetup,
  } = createPanel(opts);
  const token = randomBytes(24).toString("hex");
  let port = 0;

  async function body(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > MAX_BODY) return undefined;
      chunks.push(chunk as Buffer);
    }
    try {
      const v: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
    } catch {
      return undefined;
    }
  }

  const send = (res: ServerResponse, code: number, data: unknown) => {
    res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(JSON.stringify(data));
  };

  const server = createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? "";
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return send(res, 403, { ok: false, message: "forbidden host" });
      const url = new URL(req.url ?? "/", `http://${host}`);

      if (req.method === "GET" && url.pathname === "/") {
        if (!same(url.searchParams.get("t") ?? "", token)) return send(res, 403, { ok: false, message: "open the address liftoff-ui printed" });
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "content-security-policy":
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        });
        const st = state();
        const view = url.searchParams.get("view");
        const unsaved = (await previewSave(root, "po")).files.length > 0; // written by the guide, not saved: offer the save again, whatever the stage
        const wizard =
          opts.wizard !== undefined &&
          view !== "panel" &&
          (view === "wizard" || unsaved || stageOf(st.config as Record<string, any> | null, st.exists) !== "done");
        return void res.end((wizard ? opts.wizard! : opts.page).replaceAll("__TOKEN__", token));
      }

      if (!url.pathname.startsWith("/api/")) return send(res, 404, { ok: false, message: "not found" });
      if (!same(String(req.headers["x-liftoff-token"] ?? ""), token)) return send(res, 403, { ok: false, message: "bad token" });
      const route = `${req.method} ${url.pathname}`;
      if (route === "GET /api/state") return send(res, 200, await panelState());
      if (route === "GET /api/setup") return send(res, 200, await setupState());
      if (req.method !== "POST" && req.method !== "PUT" && req.method !== "DELETE") return send(res, 405, { ok: false, message: "method not allowed" });
      if (req.method !== "DELETE" && !String(req.headers["content-type"] ?? "").startsWith("application/json"))
        return send(res, 415, { ok: false, message: "send JSON" });
      const input = req.method === "DELETE" ? {} : await body(req);
      if (!input) return send(res, 400, { ok: false, message: "invalid or too large JSON body" });

      if (route.startsWith("POST /api/jira/")) {
        // the page may ask to skip the certificate check; the server grants it only for a Jira on this computer
        const asked = { ...input, insecure: input.insecure === true || cfgInsecure() };
        if (route === "POST /api/jira/projects") return send(res, 200, await listProjects(asked));
        if (route === "POST /api/jira/types") return send(res, 200, await projectTypes(asked));
        if (route === "POST /api/jira/sample") return send(res, 200, await sampleHeadings(asked));
      }
      if (route === "POST /api/setup/po" || route === "POST /api/setup/tl") {
        const [code, data] = await writing(() => (route.endsWith("/po") ? poSetup(input) : tlSetup(input)));
        return send(res, code, data);
      }
      if (route === "POST /api/save/preview" || route === "POST /api/save") {
        const stage: Stage = input.stage === "tl" ? "tl" : "po";
        if (route.endsWith("/preview"))
          return send(res, 200, { ok: true, ...(await previewSave(root, stage)), onboarding: await onboarding(), repositories: included() });
        return send(res, 200, await save(root, stage, input.files));
      }
      if (route === "POST /api/workspace/init") {
        // the setup already there goes into the first save; files that may hold a person's own keys only when LiftOff wrote them
        const config = state().config as { constraints?: { file?: string }; brain?: { dir?: string } } | null;
        const file = config?.constraints?.file ?? DEFAULT_CONSTRAINTS;
        const existing = [CONFIG_FILE, "AGENTS.md", "CLAUDE.md", file].filter((f) => {
          const abs = inside(f);
          return abs !== undefined && read(abs) !== undefined;
        });
        const brain = config?.brain?.dir ?? "brain";
        const made = await createConfigRepo(root, existing, { constraints: inside(file) ? file : DEFAULT_CONSTRAINTS, brain: inside(brain) ? brain : "brain" });
        return send(res, 200, made.ok ? { ...made, workspace: workspaceState(root) } : made);
      }
      if (route === "POST /api/workspace/share") return send(res, 200, await shareWith(input.key));
      if (route === "POST /api/workspace/skip") {
        ensureSelfIgnore(root); // the choice is personal: never committed
        atomicWrite(choiceFile(root), JSON.stringify({ skipped: true }) + "\n");
        return send(res, 200, { ok: true, workspace: workspaceState(root) });
      }
      if (route === "POST /api/validate") return send(res, 200, { ok: true, ...preview(input.patch) });
      if (route === "POST /api/apply") {
        const [code, data] = await writing(() => apply(input));
        return send(res, code, data);
      }
      if (route === "PUT /api/draft") {
        const text = JSON.stringify({ v: 1, savedAt: new Date().toISOString(), ...input });
        if (text.length > 256_000) return send(res, 413, { ok: false, message: "draft too large" });
        ensureSelfIgnore(root); // the draft is personal: never committed
        atomicWrite(draftFile, text + "\n");
        return send(res, 200, { ok: true });
      }
      if (route === "DELETE /api/draft") {
        try {
          unlinkSync(draftFile);
        } catch {
          // already gone
        }
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { ok: false, message: "not found" });
    } catch (e) {
      return send(res, 500, { ok: false, code: "internal", message: e instanceof Error ? e.message : "internal error" });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, "127.0.0.1", resolve); // never 0.0.0.0: this page can write to the project
  });
  const address = server.address();
  port = typeof address === "object" && address ? address.port : 0;
  return { server, url: `http://127.0.0.1:${port}/?t=${token}`, close: () => new Promise<void>((r) => server.close(() => r())) };
}
