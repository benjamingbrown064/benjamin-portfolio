// Which page each address shows, and who may see it.
import { clientOf, errorPage, offPage, withPage } from "./context";
import { account, filesPage, messages, overview, progress, type Role, type View } from "./client-view";
import { ARROW, esc, notice, plainPage } from "./html";
import { page, redirect } from "./http";
import { loginPage, twoStepPage } from "./login-view";
import { audit, signDownload } from "./service";
import { PortalError, as, enc, enrolTotp, factors, isId, unenrol } from "./rest";
import { type Session, getSession, isSession } from "./session";
import { clientPageStudio, newClient, security, studioNotFound, today } from "./studio-view";
import { portalEnabled } from "./config";

const signOutBtn = `<button class="bbtn pri" type="button" data-signout>Sign out ${ARROW}</button>`;

function noAccess(state: "none" | "setup" | "closed" | "removed"): Response {
  const m = {
    setup: ["Nearly ready", "Your client area is being set up. You get an email as soon as it is open."],
    closed: ["Closed", "This client area is closed. If you need anything from it, email hello@benjaminbrown.co."],
    removed: ["No access", "You no longer have access to a client area. If that is a mistake, email hello@benjaminbrown.co."],
    none: ["No access", "This address does not have a client area. If that is a mistake, email hello@benjaminbrown.co."],
  }[state];
  return page(plainPage(m[0], notice("Client area", m[0], [esc(m[1])], signOutBtn)), { status: 403 });
}

async function renderClient(v: View, sub: string[], url: URL, s: Session | null): Promise<string | null> {
  const p = sub.join("/");
  if (p === "") return overview(v);
  if (p === "progress" && v.role !== "finance") return progress(v);
  if (p === "files" && v.role !== "finance") return filesPage(v);
  if (p === "messages") return messages(v, url);
  if (p === "account") return account(v, s ? s.me.members.filter((m) => ["active", "paused", "finished"].includes(m.status)) : []);
  return null;
}

const notHere = () => page(plainPage("Not found", notice("Client area", "Not found", ["That page is not here, or you do not have access to it."], `<a class="bbtn pri" href="/client">Go to your client area ${ARROW}</a>`)), { status: 404 });

/** /client, /client/progress|files|messages|account */
export function clientRoute(request: Request, sub: string[]): Promise<Response> {
  return withPage(request, "client", async (s) => {
    if (s.me.staff_user) return redirect(s.me.staff ? "/studio" : "/login/two-step");
    const c = clientOf(s, request);
    if (!c.ok) return noAccess(c.state);
    const v: View = { db: as(s.token), clientId: c.ctx.clientId, company: c.ctx.company, status: c.ctx.status, role: c.ctx.role, me: s.me.user_id, myName: c.ctx.member.name, myEmail: c.ctx.member.email, base: "/client", preview: null };
    const html = await renderClient(v, sub, new URL(request.url), s);
    return html ? page(html) : notHere();
  });
}

/** Studio pages need the second step passed and two authenticators set up. */
async function staffOnly(s: Session): Promise<Response | null> {
  if (!s.me.staff_user) return redirect("/client");
  if (!s.me.staff) return redirect("/login/two-step?next=/studio");
  const ok = (await factors(s.token)).filter((f) => f.status === "verified").length;
  if (ok < 2) return redirect("/login/two-step");
  return null;
}

/** /studio, /studio/new, /studio/security, /studio/c/<id>, /studio/c/<id>/as/<role>[/page] */
export function studioRoute(request: Request, sub: string[]): Promise<Response> {
  return withPage(request, "studio", async (s) => {
    const stop = await staffOnly(s);
    if (stop) return stop;
    const db = as(s.token), name = s.me.staff_name ?? "Ben", url = new URL(request.url);
    if (sub.length === 0) return page(await today(db, name, s.me.user_id));
    if (sub.length === 1 && sub[0] === "new") return page(newClient(name));
    if (sub.length === 1 && sub[0] === "security") return page(security(name, await factors(s.token)));
    if (sub[0] === "c" && isId(sub[1])) {
      if (sub.length === 2) {
        const html = await clientPageStudio(db, name, s.me.user_id, sub[1], url);
        return html ? page(html) : page(studioNotFound(name), { status: 404 });
      }
      if (sub[2] === "as" && ["owner", "member", "finance"].includes(sub[3])) {
        const c = await db.one<{ id: string; name: string; status: string }>("cp_clients", `select=id,name,status&id=eq.${enc(sub[1])}`);
        if (!c) return page(studioNotFound(name), { status: 404 });
        const role = sub[3] as Role, base = `/studio/c/${c.id}/as/${role}`;
        const v: View = { db, clientId: c.id, company: c.name, status: c.status, role, me: s.me.user_id, myName: "Preview", myEmail: "", base, preview: { client: c.name, back: `/studio/c/${c.id}`, role } };
        const html = await renderClient(v, sub.slice(4), url, null);
        return html ? page(html) : notHere();
      }
    }
    return page(studioNotFound(name), { status: 404 });
  });
}

/** /login: the sign-in. Someone already signed in goes straight on. */
export async function loginRoute(request: Request): Promise<Response> {
  if (!portalEnabled()) return offPage();
  const url = new URL(request.url);
  const next = url.searchParams.get("next") ?? "";
  try {
    const s = await getSession(request);
    if (isSession(s) && !url.searchParams.has("out")) return redirect(s.me.staff_user ? (s.me.staff ? "/studio" : "/login/two-step") : "/client", s.cookies);
    return page(loginPage({ next: /^\/(client|studio)/.test(next) ? next : "", out: url.searchParams.has("out") }), { cookies: isSession(s) ? [] : s.cookies });
  } catch {
    return page(loginPage({ next: "", out: false }));
  }
}

/** /login/two-step: Ben's authenticator. Enrol the first, pass it, then enrol the second. */
export function twoStepRoute(request: Request): Promise<Response> {
  return withPage(request, "two-step", async (s) => {
    if (!s.me.staff_user) return redirect("/client");
    const url = new URL(request.url), next = /^\/studio/.test(url.searchParams.get("next") ?? "") ? url.searchParams.get("next")! : "/studio";
    const all = await factors(s.token), ok = all.filter((f) => f.status === "verified");
    const list = ok.map((f, i) => ({ id: f.id, name: f.friendly_name || `Authenticator ${i + 1}` }));
    if (ok.length && !s.me.staff) return page(twoStepPage({ mode: "verify", count: ok.length, factors: list, next }));
    if (s.me.staff && ok.length >= 2 && !url.searchParams.has("add")) return redirect(next);
    // Unfinished set-ups are cleared first, then a fresh one is started.
    for (const f of all.filter((x) => x.status !== "verified")) await unenrol(s.token, f.id);
    const enrol = await enrolTotp(s.token, `Authenticator ${ok.length + 1} · ${new Date().toISOString().slice(0, 10)}`);
    if (!enrol) throw new PortalError(502, "enrol");
    return page(twoStepPage({ mode: "enrol", count: ok.length, factors: list, enrol, next }));
  });
}

/** GET /api/portal/file/<id>: the file, as a one-minute link that always downloads. The read is as the signed-in person:
 *  if their own token cannot see the row, there is no link. */
export function downloadRoute(request: Request, id: string): Promise<Response> {
  return withPage(request, "download", async (s) => {
    if (!isId(id)) return notHere();
    if (s.me.staff_user && !s.me.staff) return redirect("/login/two-step");
    const row = await as(s.token).one<{ id: string; path: string; client_id: string; name: string; published_at: string | null }>("cp_files", `select=id,path,client_id,name,published_at&id=eq.${enc(id)}&state=eq.ready`);
    if (!row) return notHere();
    const url = await signDownload({ ...row, __checked: true } as Parameters<typeof signDownload>[0]);
    await audit("download", s.me.user_id, row.client_id, row.id).catch(() => undefined);
    return new Response(null, { status: 303, headers: { Location: url, "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" } });
  });
}

export { errorPage };
