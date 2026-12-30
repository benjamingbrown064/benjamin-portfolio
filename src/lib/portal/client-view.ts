// The client area: overview, progress, files, messages and account. Read as the signed-in person, so the database
// decides what is in each list. When Ben looks "as the client" from the studio, the same pages are read with his token,
// so every query below also carries the published-only filters the client's own rules would apply.
import { DOWNLOAD, HERE, PLAY, PLUS, UPLOAD } from "./icons";
import { labelOf, size } from "./files";
import { ARROW, LINK_ARROW, type ClientNav, clientPage, day, esc, head1, notice, para, when } from "./html";
import { type Db, enc } from "./rest";

export type Role = "owner" | "member" | "finance";
export type View = { db: Db; clientId: string; company: string; status: string; role: Role; me: string; myName: string; myEmail: string; base: string; preview: ClientNav["preview"] };

export const AREAS: [string, string, string][] = [
  ["Business management and strategy", "Progress against the plan", "Direction"], ["Financial", "Net margin, days to close the month", "Direction"],
  ["Operations", "Hours of manual work per job", "Foundations"], ["Data", "Share of data clean and in the business brain", "Foundations"],
  ["Compliance and governance", "Open gaps against the standard", "Foundations"], ["Product development", "Time from idea to release", "Customer"],
  ["Marketing and brand", "Cost per qualified lead", "Customer"], ["Sales", "Leads that become sales", "Customer"],
  ["Customer support", "Time to answer, customers kept", "Customer"], ["Technical development", "Time from request to live", "Build"],
];
export const STEPS: [string, string, string, string][] = [
  ["Find the one percent", "I score every area of the business and put a price on getting each one 1% better.", "ben-stair.jpg", "50% 30%"],
  ["Build it in", "Agents, assistants and systems, built into the tools your team opens every morning.", "ben-team-table.jpg", "60% 40%"],
  ["Hand it over", "It ships with the training and the documents to run it. When something needs fixing, your team fixes it. They don't call me.", "ben-studio.jpg", "50% 30%"],
];

export type Project = { id: string; title: string; step: number; focus: string | null; published_at: string | null };
export type Milestone = { id: string; step: number; position: number; title: string; due: string | null; moved_reason: string | null; status: "done" | "now" | "next" };
export type Score = { area: number; today: number; target: number; published_at: string };
export type Update = { id: string; done: string; next: string; risk: string; video_url: string | null; published_at: string };
export type Need = { id: string; what: string; due: string | null; published_at: string | null; done_at: string | null };
export type Thread = { id: string; topic: "project" | "billing"; subject: string; status: "waiting_ben" | "waiting_client" | "closed"; created_at: string; last_at: string };
export type Message = { id: string; thread_id: string; author_id: string | null; author_name: string; from_staff: boolean; body: string; created_at: string };
export type FileRow = { id: string; client_id: string; thread_id: string | null; name: string; mime: string; size_bytes: number; from_staff: boolean; uploaded_by: string | null; state: string; published_at: string | null; created_at: string };

const sees = (role: Role, topic: "project" | "billing") => (topic === "project" ? role !== "finance" : role !== "member");
const topics = (role: Role) => (["project", "billing"] as const).filter((t) => sees(role, t));

async function project(v: View): Promise<Project | null> {
  if (!sees(v.role, "project")) return null;
  return v.db.one<Project>("cp_projects", `select=id,title,step,focus,published_at&client_id=eq.${enc(v.clientId)}&published_at=not.is.null&order=published_at.desc`);
}
async function threads(v: View): Promise<Thread[]> {
  return v.db.rows<Thread>("cp_threads", `select=id,topic,subject,status,created_at,last_at&client_id=eq.${enc(v.clientId)}&topic=in.(${topics(v.role).join(",")})&order=last_at.desc&limit=200`);
}
async function reads(v: View): Promise<Map<string, string>> {
  if (v.preview) return new Map();
  const r = await v.db.rows<{ thread_id: string; read_at: string }>("cp_reads", "select=thread_id,read_at&limit=1000");
  return new Map(r.map((x) => [x.thread_id, x.read_at]));
}
async function files(v: View, ts: Thread[]): Promise<FileRow[]> {
  const all = await v.db.rows<FileRow>("cp_files", `select=id,client_id,thread_id,name,mime,size_bytes,from_staff,uploaded_by,state,published_at,created_at&client_id=eq.${enc(v.clientId)}&state=eq.ready&published_at=not.is.null&order=created_at.desc&limit=500`);
  const open = new Set(ts.map((t) => t.id));
  return all.filter((f) => (f.thread_id ? open.has(f.thread_id) : sees(v.role, "project")));
}
const isUnread = (t: Thread, r: Map<string, string>) => !r.has(t.id) || new Date(t.last_at) > new Date(r.get(t.id)!);

export async function unreadCount(v: View): Promise<number> {
  if (v.preview) return 0;
  const [ts, r] = await Promise.all([threads(v), reads(v)]);
  return ts.filter((t) => isUnread(t, r)).length;
}

function nav(v: View, here: string, unread: number): ClientNav {
  return { base: v.base, here, role: v.role, unread, who: v.myName, company: v.company, email: v.myEmail, preview: v.preview };
}
const intro = (v: View, title: string, lede: string) => head1(`Client area · ${esc(v.company)}`, title, lede);
const dis = (v: View) => (v.preview ? " disabled" : "");

function stateBanner(v: View): string {
  if (v.status === "paused") return `<section class="sec crow"><div class="wrap"><p class="banner">The project is paused for now. Everything stays here, and messages still reach me.</p></div></section>`;
  if (v.status === "finished") return `<section class="sec crow"><div class="wrap"><p class="banner">The project is finished. Everything stays here for you, and messages still reach me.</p></div></section>`;
  return "";
}

const chip = (t: Thread, side: "client" | "studio") =>
  t.status === "closed" ? '<span class="st shut">Closed</span>' : (t.status === "waiting_client") === (side === "client") ? '<span class="st wait">Waiting on you</span>' : `<span class="st open">${side === "client" ? "With Ben" : "With them"}</span>`;

function fileRow(v: View, f: FileRow): string {
  const t = labelOf(f.mime);
  const from = f.from_staff ? "From Ben" : f.uploaded_by === v.me ? "From you" : "From your team";
  return `<li data-who="${f.from_staff ? "ben" : "you"}"><span class="ft">${esc(t.label)}</span><span class="fn"><b>${esc(f.name)}</b><small>${from} · ${esc(day(f.created_at, true))}</small></span><a class="dl" href="/api/portal/file/${esc(f.id)}" download aria-label="Download ${esc(f.name)}">${DOWNLOAD}</a></li>`;
}

/* ---------- overview ---------- */

export async function overview(v: View): Promise<string> {
  const [pr, ts, r] = await Promise.all([project(v), threads(v), reads(v)]);
  const unread = ts.filter((t) => isUnread(t, r)).length;
  if (v.role === "finance") return messagesHome(v, ts, r, unread);
  const [upd, needs, ms, fl] = pr
    ? await Promise.all([
        v.db.one<Update>("cp_updates", `select=id,done,next,risk,video_url,published_at&project_id=eq.${enc(pr.id)}&order=published_at.desc`),
        v.db.rows<Need>("cp_needs", `select=id,what,due,published_at,done_at&client_id=eq.${enc(v.clientId)}&published_at=not.is.null&done_at=is.null&order=due.asc.nullslast&limit=50`),
        v.db.rows<Milestone>("cp_milestones", `select=id,step,position,title,due,moved_reason,status&project_id=eq.${enc(pr.id)}&order=step.asc,position.asc`),
        files(v, ts),
      ])
    : [null, [], [], await files(v, ts)];
  const first = v.myName.split(/\s+/)[0] || v.myName;
  let html = intro(v, `Welcome back, ${first}`, "Your project, files and messages, in one place.") + stateBanner(v);
  if (!pr) {
    html += notice("Your project", "Nothing here yet", ["I am setting up your project. When the first update is ready, it shows here, and you get an email."], `<a class="bbtn pri" href="${esc(v.base)}/messages">Send me a message ${ARROW}</a>`);
    return clientPage("Overview · Client area", nav(v, "", unread), html);
  }
  const needsCard = `<div class="cc needs"><div class="top"><p class="eyebrow">Needs you</p><span class="count">${needs.length}</span></div><ul class="do" id="cl-needs">${
    needs.length
      ? needs.map((n) => `<li><div><b>${esc(n.what)}</b>${n.due ? `<small>By ${esc(day(n.due))}</small>` : ""}</div><button class="bbtn sm" type="button" data-need="${esc(n.id)}"${dis(v)}>Mark as done</button></li>`).join("")
      : '<li class="none"><span class="empty">Nothing. It is all with me.</span></li>'
  }</ul></div>`;
  const u = upd
    ? `<div class="cc ink upd"><div class="top"><p class="eyebrow">Latest update · ${esc(day(upd.published_at))}</p></div><h2>This week<i>.</i></h2>${(["done", "next", "risk"] as const).filter((k) => upd[k]).map((k) => `<div><h4>${k === "done" ? "Done" : k === "next" ? "Next" : "At risk"}</h4><p class="t">${para(upd[k])}</p></div>`).join("")}${upd.video_url ? `<div><a class="bbtn" href="${esc(upd.video_url)}" target="_blank" rel="noopener noreferrer">Watch the video ${ARROW}</a></div>` : ""}</div>`
    : `<div class="cc ink upd"><div class="top"><p class="eyebrow">Latest update</p></div><h2>This week<i>.</i></h2><p class="sub">No update yet. The first one comes at the end of the first week.</p></div>`;
  const step = Math.min(3, Math.max(1, pr.step));
  const nextM = ms.find((m) => m.status === "now") ?? ms.find((m) => m.status === "next");
  const stand = `<div class="cc ink stand"><div class="top"><p class="eyebrow">Your project · ${esc(pr.title)}</p><span class="st now">Step ${step} of 3</span></div><h2>${esc(STEPS[step - 1][0])}<i>.</i></h2><p class="sub">${esc(STEPS[step - 1][1])}</p><ol class="steps3">${STEPS.map((s, i) => `<li class="${i + 1 < step ? "done" : i + 1 === step ? "now" : "next"}"><i></i><b>${i + 1}</b><span>${esc(s[0])}</span></li>`).join("")}</ol><dl class="next">${nextM ? `<div><dt>Next</dt><dd>${esc(nextM.title)}</dd></div>${nextM.due ? `<div><dt>When</dt><dd>${esc(day(nextM.due, true))}</dd></div>` : ""}` : ""}${pr.focus ? `<div><dt>In focus</dt><dd>${esc(pr.focus)}</dd></div>` : ""}</dl><div class="acts"><a class="bbtn pri" href="${esc(v.base)}/progress">See progress ${ARROW}</a></div></div>`;
  const contact = `<div class="cc photo"><img src="/portal/img/ben-office.jpg" alt="Ben Brown" loading="lazy" style="object-position:50% 22%"><div class="tx"><p class="eyebrow">Your contact</p><h2>Ben Brown<i>.</i></h2><p class="clk"><span>York <b data-clock="Europe/London">--:--</b></span><span>Costa Mesa <b data-clock="America/Los_Angeles">--:--</b></span></p><p class="sub">A reply within one working day, from a person.</p><div class="acts"><a class="bbtn pri" href="/contact">Grab a coffee ${ARROW}</a><a class="bbtn" href="${esc(v.base)}/messages?new=1">Send a message ${ARROW}</a></div></div></div>`;
  const filesCard = `<div class="cc"><div class="top"><p class="eyebrow">Files · Latest</p><span class="count">${fl.length}</span></div>${fl.length ? `<ul class="frows">${fl.slice(0, 3).map((f) => fileRow(v, f)).join("")}</ul>` : '<p class="empty">No files yet.</p>'}<a class="link more" href="${esc(v.base)}/files">All files ${LINK_ARROW}</a></div>`;
  const open = ts.filter((t) => t.status !== "closed");
  const msgCard = `<div class="cc"><div class="top"><p class="eyebrow">Messages · Open</p><span class="count">${open.length}</span></div>${open.length ? `<ul class="trows">${open.slice(0, 3).map((t) => `<li><a href="${esc(v.base)}/messages?t=${esc(t.id)}"><span class="tn"><b>${isUnread(t, r) ? '<i class="dot" aria-label="Unread"></i>' : ""}${esc(t.subject)}</b><small>${esc(when(t.last_at))}</small></span>${chip(t, "client")}</a></li>`).join("")}</ul>` : '<p class="empty">Nothing open. Ask me anything.</p>'}<a class="link more" href="${esc(v.base)}/messages">All messages ${LINK_ARROW}</a></div>`;
  html += `<section class="sec crow"><div class="wrap"><div class="cg a">${needsCard}${u}</div></div></section>`;
  html += `<section class="sec crow"><div class="wrap"><div class="cg a">${stand}${contact}</div></div></section>`;
  html += `<section class="sec crow last"><div class="wrap"><div class="cg a">${filesCard}${msgCard}</div></div></section>`;
  return clientPage("Overview · Client area", nav(v, "", unread), html);
}

function messagesHome(v: View, ts: Thread[], r: Map<string, string>, unread: number): string {
  const open = ts.filter((t) => t.status !== "closed");
  const first = v.myName.split(/\s+/)[0] || v.myName;
  const html = intro(v, `Welcome back, ${first}`, "Billing messages with Ben, in one place.") + stateBanner(v) +
    `<section class="sec crow last"><div class="wrap"><div class="cg a"><div class="cc"><div class="top"><p class="eyebrow">Billing · Open</p><span class="count">${open.length}</span></div>${open.length ? `<ul class="trows">${open.map((t) => `<li><a href="${esc(v.base)}/messages?t=${esc(t.id)}"><span class="tn"><b>${isUnread(t, r) ? '<i class="dot" aria-label="Unread"></i>' : ""}${esc(t.subject)}</b><small>${esc(when(t.last_at))}</small></span>${chip(t, "client")}</a></li>`).join("")}</ul>` : '<p class="empty">Nothing open.</p>'}<a class="link more" href="${esc(v.base)}/messages">All messages ${LINK_ARROW}</a></div><div class="cc"><div class="top"><p class="eyebrow">Invoices</p></div><p class="sub">Invoices come here soon. Until then they arrive by email as before.</p></div></div></div></section>`;
  return clientPage("Overview · Client area", nav(v, "", unread), html);
}

/* ---------- progress ---------- */

export async function progress(v: View): Promise<string> {
  const unread = await unreadCount(v);
  const pr = await project(v);
  let html = intro(v, "Progress", "Where the project is, what is done and what is next.") + stateBanner(v);
  if (!pr) return clientPage("Progress · Client area", nav(v, "/progress", unread), html + notice("Progress", "Nothing here yet", ["The steps and the scorecard show here once I have published the first version."]));
  const [ms, scores] = await Promise.all([
    v.db.rows<Milestone>("cp_milestones", `select=id,step,position,title,due,moved_reason,status&project_id=eq.${enc(pr.id)}&order=step.asc,position.asc`),
    v.db.rows<Score>("cp_scores", `select=area,today,target,published_at&project_id=eq.${enc(pr.id)}&order=published_at.desc,id.desc&limit=400`),
  ]);
  const step = Math.min(3, Math.max(1, pr.step));
  const acc = STEPS.map((s, i) => {
    const n = i + 1, st = n < step ? "Done" : n === step ? "Now" : "Next";
    const list = ms.filter((m) => m.step === n);
    return `<a href="#step-${n}" id="step-${n}" class="${n === step ? "on" : ""}" role="button" aria-label="Step ${n}, ${esc(s[0])}. ${st}" aria-expanded="${n === step}">
<img class="ph" src="/portal/img/${s[2]}" alt="" style="object-position:${s[3]}" loading="lazy"><span class="shade" aria-hidden="true"></span>
<span class="spine" aria-hidden="true"><span class="nm2"><span class="num">0${n}</span><b>${esc(s[0])}</b></span><span class="plus">${PLUS}</span></span>
<span class="story"><span class="row1"><span class="tag">Step ${n} of 3 · ${st}</span><span>0${n} / 03</span></span><span class="bot"><span class="txt"><span class="hl">${esc(s[0])}.</span><span class="sm">${esc(s[1])}</span></span>
<span class="ms">${list.map((m) => `<span class="m ${m.status}"><i></i><span>${esc(m.title)}${m.moved_reason ? `<small class="moved">Moved: ${esc(m.moved_reason)}</small>` : ""}</span><time>${esc(day(m.due))}</time></span>`).join("") || '<span class="m next"><i></i><span>Dates to come</span><time></time></span>'}</span></span></span></a>`;
  }).join("");
  html += `<section class="sec crow open"><div class="wrap"><div class="sh csh"><p class="eyebrow">Three steps · ${esc(pr.title)}</p><h2>Step ${step} of 3<i>.</i></h2><div class="lede"><p class="pick">Choose a step to see what is in it.</p></div></div><div class="acc pacc" id="pacc">${acc}</div></div></section>`;
  // The latest score for each area, and the one before it for the movement.
  const latest = new Map<number, Score>(), before = new Map<number, Score>();
  for (const s of scores) { if (!latest.has(s.area)) latest.set(s.area, s); else if (!before.has(s.area)) before.set(s.area, s); }
  if (latest.size) {
    let lastGrp = "", rows = "";
    const gaps = [...latest.values()].map((s) => s.target - s.today);
    const start = [...latest.values()].sort((a, b) => b.target - b.today - (a.target - a.today))[0]?.area;
    AREAS.forEach((a, i) => {
      const s = latest.get(i + 1);
      if (!s) return;
      if (a[2] !== lastGrp) { lastGrp = a[2]; const span = AREAS.map((x, j) => [x[2], j + 1] as const).filter((x) => x[0] === a[2]).map((x) => x[1]); rows += `<p class="grp"><span>${esc(a[2])}</span><span>${String(span[0]).padStart(2, "0")}${span.length > 1 ? ` to ${String(span[span.length - 1]).padStart(2, "0")}` : ""}</span></p>`; }
      const gap = Math.max(0, s.target - s.today), id = String(i + 1).padStart(2, "0"), pace = gap >= 3 ? "Behind" : gap <= 1 ? "Ahead" : "In step";
      const was = before.get(i + 1), moved = was && was.today !== s.today ? `${s.today > was.today ? "Up" : "Down"} ${Math.abs(s.today - was.today)} since ${day(was.published_at)}` : "";
      rows += `<button type="button" class="r${gap >= 3 ? " behind" : ""}" id="sc-${id}" aria-expanded="false" aria-controls="scd-${id}" style="--v:${s.today * 10}%;--t:${s.target * 10}%;--d:${(i * 0.08).toFixed(2)}s">${start === i + 1 && gaps.some((g) => g > 0) ? `<span class="here pen write">Start here${HERE}</span>` : ""}<span class="n">${id}</span><span class="nm">${esc(a[0])}<small>${esc(a[1])}</small></span><span class="trk" role="img" aria-label="Today ${s.today} out of 10, target ${s.target}"><i class="gap"></i><i class="fill"></i><i class="tgt"></i></span><span class="val">${s.today}<em>→ ${s.target}</em></span><span class="pace">${pace}</span></button>
<div class="rd" id="scd-${id}" role="region" aria-labelledby="sc-${id}" hidden><div class="in"><div class="top"><p class="eyebrow">${id} · ${esc(a[2])}</p><p class="gp">Gap to close: ${gap} point${gap === 1 ? "" : "s"}</p></div>${gap >= 3 ? '<p class="why">Behind pace, so it moves to the front of the queue.</p>' : ""}<dl><div><dt>Scored</dt><dd>${esc(day(s.published_at, true))}${moved ? `. ${esc(moved)}.` : ""}</dd></div></dl></div></div>`;
    });
    html += `<section class="sec crow open last"><div class="wrap"><div class="sh csh"><p class="eyebrow">The scorecard · Your ten areas</p><h2>Every area,<br>in step<i>.</i></h2><div class="lede"><p>Lifting one area puts pressure on the next. So all ten sit on one scorecard, and the work goes to whichever is furthest behind.</p><p class="pick">Choose an area for the detail.</p></div></div><div class="scd acc2" id="scd"><ul class="key"><li class="kn"><i></i>Today</li><li class="kt"><i></i>Target</li><li class="kg"><i></i>Gap to close</li><li class="kb"><i></i>Behind pace</li></ul>${rows}</div></div></section>`;
  }
  return clientPage("Progress · Client area", nav(v, "/progress", unread), html);
}

/* ---------- files ---------- */

export async function filesPage(v: View): Promise<string> {
  const ts = await threads(v);
  const [fl, unread] = await Promise.all([files(v, ts), unreadCount(v)]);
  const ben = fl.filter((f) => f.from_staff).length;
  const card = (f: FileRow) => {
    const t = labelOf(f.mime), from = f.from_staff ? "From Ben" : f.uploaded_by === v.me ? "From you" : "From your team";
    return `<li class="fcard" data-who="${f.from_staff ? "ben" : "you"}"><span class="ft big ${t.kind === "film" ? "doc" : t.kind}"><u></u><em>${esc(t.label)}</em>${t.kind === "film" ? `<i>${PLAY}</i>` : ""}</span><span class="fn"><b>${esc(f.name)}</b><small>${from} · ${esc(day(f.created_at, true))}</small></span><span class="fm"><span>${esc(size(f.size_bytes))}</span><a class="dl" href="/api/portal/file/${esc(f.id)}" download aria-label="Download ${esc(f.name)}">${DOWNLOAD}</a></span></li>`;
  };
  let html = intro(v, "Files", "Everything I have sent you and everything you have sent me, newest first.") + stateBanner(v);
  html += `<section class="sec crow lt last"><div class="wrap">
<div class="ftop"><div class="filt" role="group" aria-label="Show"><button type="button" data-who="all" aria-pressed="true">All <span>${fl.length}</span></button><button type="button" data-who="ben" aria-pressed="false">From Ben <span>${ben}</span></button><button type="button" data-who="you" aria-pressed="false">From you <span>${fl.length - ben}</span></button></div></div>
<ul class="fgrid" id="fgrid"${fl.length ? "" : " hidden"}>${fl.map(card).join("")}</ul>
<p class="ents-none" id="f-none"${fl.length ? " hidden" : ""}>${fl.length ? "Nothing filed under that yet." : "No files yet. Anything I send you, or you send me, shows here."}</p>
${v.role === "finance" ? "" : `<div class="cc drop" id="drop" data-upload data-client="${esc(v.clientId)}"><div class="dz"><span class="dzi">${UPLOAD}</span><div><h3>Send me a file<i>.</i></h3><p>Drop files here, or choose them. Up to five at a time, 50 MB each: PDF, Word, Excel, PowerPoint, CSV, text, pictures and films. For a longer film, send a link in a message.</p></div><label class="bbtn pri${v.preview ? " off" : ""}" for="f-in">Choose files ${ARROW}</label><input id="f-in" type="file" multiple class="sr" accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov"${dis(v)}></div><p class="fmsg" id="f-msg" role="status" hidden></p></div>`}
</div></section>`;
  return clientPage("Files · Client area", nav(v, "/files", unread), html);
}

/* ---------- messages ---------- */

export function bubble(m: Message, mine: boolean, side: "client" | "studio"): string {
  const who = m.from_staff ? (side === "studio" && mine ? "You" : "Ben") : mine ? "You" : m.author_name;
  const av = m.from_staff ? '<img class="av" src="/portal/img/ben-office.jpg" alt="" loading="lazy">' : `<span class="av${mine ? " me" : ""}">${esc((m.author_name || "?").slice(0, 1).toUpperCase())}</span>`;
  return `<div class="msg ${mine ? "you" : "ben"}">${mine ? "" : av}<div class="bub"><p class="mh"><b>${esc(who)}</b><time datetime="${esc(m.created_at)}">${esc(when(m.created_at))}</time></p><p>${para(m.body)}</p></div>${mine ? av : ""}</div>`;
}

export function threadFiles(fl: FileRow[]): string {
  return fl.length ? `<div class="tfiles"><p class="eyebrow">Files in this conversation</p><ul class="frows">${fl.map((f) => `<li><span class="ft">${esc(labelOf(f.mime).label)}</span><span class="fn"><b>${esc(f.name)}</b><small>${f.from_staff ? "From Ben" : "From the client side"} · ${esc(day(f.created_at))}</small></span><a class="dl" href="/api/portal/file/${esc(f.id)}" download aria-label="Download ${esc(f.name)}">${DOWNLOAD}</a></li>`).join("")}</ul></div>` : "";
}

export function composer(o: { id: string; keep: string; thread?: string; client: string; disabled: boolean; closed?: boolean; label?: string }): string {
  const d = o.disabled ? " disabled" : "";
  return `<form class="reply" novalidate data-form="reply" data-thread="${esc(o.thread ?? "")}" data-client="${esc(o.client)}"><label class="sr" for="${esc(o.id)}">${esc(o.label ?? "Your reply")}</label><textarea id="${esc(o.id)}" name="body" rows="2" maxlength="8000" placeholder="${o.closed ? "Write to reopen it" : "Write a reply"}" data-keep="${esc(o.keep)}"${d}></textarea><label class="attach${o.disabled ? " off" : ""}" title="Attach files"><input type="file" multiple class="sr" name="files" accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov"${d}><span aria-hidden="true">+</span><span class="sr">Attach files</span></label><button class="bbtn pri sm" type="submit"${d}>Send ${ARROW}</button><p class="fmsg" role="status" hidden></p></form>`;
}

export async function messages(v: View, url: URL): Promise<string> {
  const ts = await threads(v);
  const r = await reads(v);
  const unread = ts.filter((t) => isUnread(t, r)).length;
  const wantNew = url.searchParams.has("new");
  const pick = url.searchParams.get("t");
  const cur = wantNew ? null : ts.find((t) => t.id === pick) ?? (pick ? null : ts[0] ?? null);
  const notFound = Boolean(pick && !cur);
  const list = ts.length
    ? ts.map((t) => `<li><a class="tk" href="${esc(v.base)}/messages?t=${esc(t.id)}" aria-current="${cur?.id === t.id}"><span class="tn"><b>${isUnread(t, r) && cur?.id !== t.id ? '<i class="dot" aria-label="Unread"></i>' : ""}${esc(t.subject)}</b><small>${t.topic === "billing" ? "Billing · " : ""}${esc(when(t.last_at))}</small></span>${chip(t, "client")}</a></li>`).join("")
    : '<li class="none"><p class="empty">No messages yet.</p></li>';
  let view = "";
  if (cur) {
    const [ms, fl] = await Promise.all([
      v.db.rows<Message>("cp_messages", `select=id,thread_id,author_id,author_name,from_staff,body,created_at&thread_id=eq.${enc(cur.id)}&order=created_at.asc&limit=1000`),
      v.db.rows<FileRow>("cp_files", `select=id,client_id,thread_id,name,mime,size_bytes,from_staff,uploaded_by,state,published_at,created_at&thread_id=eq.${enc(cur.id)}&state=eq.ready&published_at=not.is.null&order=created_at.asc`),
    ]);
    view = `<article class="thread" data-thread="${esc(cur.id)}" data-read="${v.preview ? "" : esc(cur.id)}"><header><a class="tbtn back" href="${esc(v.base)}/messages">← All messages</a><div><p class="eyebrow">${cur.topic === "billing" ? "Billing" : "Project"} · Started ${esc(day(cur.created_at, true))}</p><h2>${esc(cur.subject.replace(/[.?!]+$/, ""))}<i>.</i></h2></div>${chip(cur, "client")}</header>
<div class="msgs">${ms.map((m) => bubble(m, m.author_id === v.me, "client")).join("")}</div>${threadFiles(fl)}
${cur.status === "closed" ? '<p class="shutnote">This conversation is closed. Write below to reopen it.</p>' : ""}
${composer({ id: `r-${cur.id}`, keep: `thread:${cur.id}`, thread: cur.id, client: v.clientId, disabled: Boolean(v.preview), closed: cur.status === "closed" })}
${cur.status !== "closed" && !v.preview ? `<p class="tacts"><button type="button" class="tbtn" data-close="${esc(cur.id)}">Close this conversation</button></p>` : ""}</article>`;
  } else {
    const both = topics(v.role).length > 1;
    view = notFound
      ? notice("Messages", "Not found", ["That conversation is not here, or you do not have access to it."])
      : `<form class="newreq" id="new" novalidate data-form="thread" data-client="${esc(v.clientId)}"><header><a class="tbtn back" href="${esc(v.base)}/messages">← All messages</a><div><p class="eyebrow">New message</p><h2>What is it about<i>?</i></h2></div></header>
${both ? `<fieldset class="kinds"><legend>Which kind?</legend><label><input type="radio" name="topic" value="project" checked${dis(v)}><span>The project</span></label><label><input type="radio" name="topic" value="billing"${dis(v)}><span>Billing</span></label></fieldset>` : `<input type="hidden" name="topic" value="${topics(v.role)[0]}">`}
<div><label class="flab" for="nq-s">In a line</label><input id="nq-s" name="subject" type="text" maxlength="160" autocomplete="off" data-keep="new:subject:${esc(v.clientId)}"${dis(v)}><p class="ferr" data-err="subject" hidden>A line, please, so I know what it is about.</p></div>
<div><label class="flab" for="nq-d">The detail</label><textarea id="nq-d" name="body" rows="5" maxlength="8000" placeholder="Start anywhere." data-keep="new:body:${esc(v.clientId)}"${dis(v)}></textarea><p class="fhint">Bullet points are fine. So is a single line.</p><p class="ferr" data-err="body" hidden>Write a line or two first.</p></div>
<div><label class="flab" for="nq-f">Files (optional)</label><input id="nq-f" type="file" name="files" multiple accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov"${dis(v)}><p class="fhint">Up to five, 50 MB each.</p></div>
<div class="acts"><button class="bbtn pri" type="submit"${dis(v)}>Send it ${ARROW}</button><a class="tbtn" href="${esc(v.base)}/messages">Cancel</a></div><p class="fmsg" role="status" hidden></p></form>`;
  }
  const html = intro(v, "Messages", "Ask, tell or send me anything. Every message reaches me, and the replies stay here.") + stateBanner(v) +
    `<section class="sec crow lt last"><div class="wrap"><div class="sup${cur || wantNew || notFound ? " reading" : ""}" id="sup"><div class="cc tlist"><div class="top"><p class="eyebrow">Your conversations</p><a class="bbtn pri sm${v.preview ? " off" : ""}" href="${esc(v.base)}/messages?new=1">New message <span aria-hidden="true">+</span></a></div><ul class="tks" id="tks">${list}</ul><p class="fine">A reply within one working day, from a person.</p></div><div class="cc tview" id="tview">${view}</div></div></div></section>`;
  return clientPage("Messages · Client area", nav(v, "/messages", unread), html);
}

/* ---------- account ---------- */

export async function account(v: View, others: { client_id: string; client: string | null }[]): Promise<string> {
  const unread = await unreadCount(v);
  const people = v.role === "owner"
    ? await v.db.rows<{ id: string; name: string; email: string; role: Role; user_id: string | null }>("cp_members", `select=id,name,email,role,user_id&client_id=eq.${enc(v.clientId)}&removed_at=is.null&order=invited_at.asc`)
    : [];
  const roleName = (r: Role) => (r === "owner" ? "Owner" : r === "member" ? "Team member" : "Finance");
  const can = v.role === "owner" ? "Everything for your company: the project, files and all messages." : v.role === "member" ? "The project, files and project messages." : "Billing messages.";
  let html = intro(v, "Your account", "Who you are signed in as, and who else has access.");
  html += `<section class="sec crow lt last"><div class="wrap"><div class="cg a">
<div class="cc"><div class="top"><p class="eyebrow">Signed in as</p></div><dl class="acct-dl"><div><dt>Name</dt><dd>${esc(v.myName)}</dd></div><div><dt>Email</dt><dd>${esc(v.myEmail)}</dd></div><div><dt>Company</dt><dd>${esc(v.company)}</dd></div><div><dt>Access</dt><dd>${roleName(v.role)}. ${can}</dd></div></dl>
${others.length > 1 ? `<p class="hint">You have access to more than one company.</p><div class="acts">${others.map((o) => `<button class="bbtn sm" type="button" data-switch="${esc(o.client_id)}"${o.client_id === v.clientId ? " aria-pressed=\"true\"" : ""}${dis(v)}>${esc(o.client ?? "")}</button>`).join("")}</div>` : ""}
<div class="acts"><button class="bbtn" type="button" data-signout${dis(v)}>Sign out ${ARROW}</button><button class="bbtn" type="button" data-signout="everywhere"${dis(v)}>Sign out everywhere ${ARROW}</button></div><p class="hint">"Everywhere" signs you out on every device, including this one.</p></div>
<div class="cc"><div class="top"><p class="eyebrow">Who has access</p></div>${v.role === "owner" ? `<ul class="do">${people.map((p) => `<li><div><b>${esc(p.name)}${p.user_id === v.me ? " (you)" : ""}</b><small>${esc(p.email)} · ${roleName(p.role)}</small></div></li>`).join("")}</ul><p class="hint">To add someone, change what they can see or take access away, send me a message and I will do it the same day.</p><div class="acts"><a class="bbtn" href="${esc(v.base)}/messages?new=1">Ask Ben ${ARROW}</a></div>` : `<p class="sub">Only you are shown here. The owner of your company's account can see everyone who has access.</p>`}</div>
</div></div></section>`;
  return clientPage("Account · Client area", nav(v, "/account", unread), html);
}
