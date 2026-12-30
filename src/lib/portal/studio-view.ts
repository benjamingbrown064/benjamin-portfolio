// The studio: Ben's side. Read with his token, which the database only honours after the second sign-in step (aal2).
// He edits a draft for each client; nothing reaches the client until one publish (cp_publish, 0018). Messages are the
// exception and send at once.
import { AREAS, STEPS, type FileRow, type Message, type Milestone, type Need, type Project, type Score, type Thread, type Update, bubble, composer, threadFiles } from "./client-view";
import { labelOf, size } from "./files";
import { ARROW, ago, day, esc, head1, longDay, notice, studioPage, when } from "./html";
import { type Db, enc } from "./rest";

type Client = { id: string; name: string; status: "setup" | "active" | "paused" | "finished" | "closed"; created_at: string };
type MemberRow = { id: string; client_id: string; user_id: string | null; email: string; name: string; role: "owner" | "member" | "finance"; invited_at: string; last_seen_at: string | null };
type Draft = { project_id: string; data: DraftData; updated_at: string };
export type DraftData = { project?: { title: string; step: number; focus: string }; update?: { done: string; next: string; risk: string; video_url: string }; milestones?: { step: number; title: string; due: string | null; status: string; moved_reason: string | null }[]; scores?: { area: number; today: number; target: number }[] };

const STATUS: Record<Client["status"], string> = { setup: "Setting up", active: "Live", paused: "Paused", finished: "Finished", closed: "Closed" };
const ROLE = { owner: "Owner", member: "Team member", finance: "Finance" } as const;
const since = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

function latestScores(scores: Score[]): Map<number, Score> {
  const m = new Map<number, Score>();
  for (const s of scores) if (!m.has(s.area)) m.set(s.area, s);
  return m;
}

/* ---------- today ---------- */

export async function today(db: Db, name: string, me: string): Promise<string> {
  const [clients, waiting, newFiles, ticked, drafts, projects, updates, members, needs, ms] = await Promise.all([
    db.rows<Client>("cp_clients", "select=id,name,status,created_at&order=name.asc&limit=500"),
    db.rows<Thread & { client_id: string }>("cp_threads", "select=id,client_id,topic,subject,status,created_at,last_at&status=eq.waiting_ben&order=last_at.asc&limit=200"),
    db.rows<FileRow>("cp_files", `select=id,client_id,name,created_at&from_staff=is.false&state=eq.ready&created_at=gte.${enc(since(7))}&order=created_at.desc&limit=50`),
    db.rows<Need & { client_id: string; done_by: string | null }>("cp_needs", `select=id,client_id,what,done_at,done_by&done_at=gte.${enc(since(7))}&order=done_at.desc&limit=50`),
    db.rows<{ project_id: string; updated_at: string }>("cp_drafts", "select=project_id,updated_at&limit=500"),
    db.rows<Project & { client_id: string }>("cp_projects", "select=id,client_id,title,step,focus,published_at&limit=500"),
    db.rows<{ client_id: string; published_at: string }>("cp_updates", "select=client_id,published_at&order=published_at.desc&limit=1000"),
    db.rows<MemberRow>("cp_members", "select=id,client_id,user_id,email,name,role,invited_at,last_seen_at&removed_at=is.null&limit=2000"),
    db.rows<{ client_id: string }>("cp_needs", "select=client_id&published_at=not.is.null&done_at=is.null&limit=2000"),
    db.rows<Milestone & { client_id: string }>("cp_milestones", "select=id,client_id,step,position,title,due,status&status=in.(now,next)&order=step.asc,position.asc&limit=2000"),
  ]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const cname = (id: string) => byId.get(id)?.name ?? "A client";
  const projOf = new Map(projects.map((p) => [p.client_id, p]));
  const lastUpd = new Map<string, string>();
  for (const u of updates) if (!lastUpd.has(u.client_id)) lastUpd.set(u.client_id, u.published_at);
  const draftFor = new Set(drafts.map((d) => projects.find((p) => p.id === d.project_id)?.client_id).filter(Boolean) as string[]);
  const items: string[] = [];
  const row = (title: string, small: string, chip: string, href: string, label: string) => `<li><div><b>${esc(title)}</b><small>${esc(small)}</small></div>${chip}<a class="bbtn sm" href="${esc(href)}">${esc(label)} ${ARROW}</a></li>`;
  for (const t of waiting) items.push(row(`${cname(t.client_id)}: ${t.subject}`, `${t.topic === "billing" ? "Billing message" : "Message"}, ${when(t.last_at)}`, '<span class="st open">Waiting on you</span>', `/studio/c/${t.client_id}?t=${t.id}#messages`, "Reply"));
  for (const f of newFiles) items.push(row(`${cname(f.client_id)} has sent a file`, `${f.name}, ${when(f.created_at)}`, '<span class="st now">New</span>', `/studio/c/${f.client_id}#files`, "Open"));
  for (const n of ticked) if (n.done_by !== me) items.push(row(`${cname(n.client_id)} ticked something off`, n.what, '<span class="st now">Done</span>', `/studio/c/${n.client_id}#needs`, "See"));
  for (const c of clients) {
    if (c.status !== "active") continue;
    const lu = lastUpd.get(c.id);
    if (draftFor.has(c.id)) items.push(row(`Unpublished changes for ${c.name}`, "A draft is waiting to be read and published", '<span class="st wait">Draft</span>', `/studio/c/${c.id}`, "Read it"));
    else if (!lu || Date.now() - new Date(lu).getTime() > 7 * 86400000) items.push(row(`Weekly update for ${c.name}`, lu ? `The last one was ${day(lu)}` : "No update published yet", '<span class="st open">Due</span>', `/studio/c/${c.id}#update`, "Write it"));
    const ppl = members.filter((m) => m.client_id === c.id && m.user_id);
    const seen = ppl.map((m) => m.last_seen_at).filter(Boolean).sort().pop();
    if (ppl.length && (!seen || Date.now() - new Date(seen).getTime() > 14 * 86400000) && Date.now() - new Date(c.created_at).getTime() > 14 * 86400000)
      items.push(row(`${c.name} has gone quiet`, seen ? `Nobody has signed in since ${day(seen)}` : "Nobody has signed in yet", '<span class="st wait">Quiet</span>', `/studio/c/${c.id}#people`, "See"));
  }
  let html = head1(`Studio · ${esc(longDay())}`, "Today", "What needs you, across every client.");
  html += `<section class="sec crow lt"><div class="wrap"><div class="cc ink"><div class="top"><p class="eyebrow">Needs you</p><span class="count">${items.length}</span></div><ul class="do">${items.join("") || '<li class="none"><span class="empty">Nothing needs you. Every client is up to date.</span></li>'}</ul></div></div></section>`;
  const rows = clients.filter((c) => c.status !== "closed").map((c) => {
    const p = projOf.get(c.id), step = p ? Math.min(3, Math.max(1, p.step)) : 1, next = ms.find((m) => m.client_id === c.id);
    const w = needs.filter((n) => n.client_id === c.id).length, lu = lastUpd.get(c.id);
    const chip = c.status !== "active" ? `<span class="st ${c.status === "setup" ? "wait" : "shut"}">${STATUS[c.status]}</span>` : !lu || Date.now() - new Date(lu).getTime() > 7 * 86400000 ? '<span class="st open">Update due</span>' : '<span class="st ">On track</span>';
    return `<a class="cl-row" href="/studio/c/${esc(c.id)}"><span><b>${esc(c.name)}</b><small>${esc(p?.title ?? "")}</small></span><span><b>Step ${step}, ${esc(STEPS[step - 1][0])}</b><small>${next ? `${esc(next.title)}${next.due ? `, ${esc(day(next.due))}` : ""}` : "No dates yet"}</small></span><span><b>${w ? `${w} waiting on them` : "Nothing waiting"}</b><small>${lu ? `Last update ${esc(day(lu))}` : "No update yet"}</small></span>${chip}</a>`;
  });
  html += `<section class="sec crow lt last"><div class="wrap"><div class="cc" id="clients"><div class="top"><p class="eyebrow">Clients</p><a class="bbtn pri sm" href="/studio/new">New client <span aria-hidden="true">+</span></a></div><div class="cl-list">${rows.join("") || '<p class="empty">No clients yet. Add the first one.</p>'}</div>${clients.some((c) => c.status === "closed") ? `<p class="hint">${clients.filter((c) => c.status === "closed").map((c) => `<a href="/studio/c/${esc(c.id)}">${esc(c.name)}</a>`).join(", ")} (closed)</p>` : ""}</div></div></section>`;
  return studioPage("Today · Studio", "today", name, html);
}

/* ---------- new client ---------- */

export function newClient(name: string): string {
  const html = head1("Studio", "New client", "Four answers. The three steps, ten areas and welcome list are filled in for you.") +
    `<section class="sec crow lt last"><div class="wrap"><form class="cc narrow" id="new-client" novalidate data-form="new-client"><div class="two"><div class="f"><label for="nc-c">Company</label><input id="nc-c" name="company" type="text" required maxlength="120" autocomplete="off"><p class="err" data-err="company" hidden>Add the company name.</p></div><div class="f"><label for="nc-p">Main contact</label><input id="nc-p" name="contact" type="text" required maxlength="80" autocomplete="off"><p class="err" data-err="contact" hidden>Add their name.</p></div></div>
<div class="f"><label for="nc-m">Their email</label><input id="nc-m" name="email" type="email" required maxlength="200" autocomplete="off"><p class="err" data-err="email" hidden>That email address does not look right.</p></div>
<div class="f"><label for="nc-a">Where the work starts</label><select id="nc-a" name="area">${AREAS.map((a, i) => `<option value="${i + 1}">${esc(a[0])}</option>`).join("")}</select></div><p class="hint">They are not told yet. You check the page first, make the client live, then send the invitation from People.</p><div class="acts"><button class="bbtn pri" type="submit">Set it up ${ARROW}</button></div><p class="fmsg" role="status" hidden></p></form></div></section>`;
  return studioPage("New client · Studio", "new", name, html);
}

/* ---------- one client ---------- */

export async function clientPageStudio(db: Db, name: string, me: string, id: string, url: URL): Promise<string | null> {
  const c = await db.one<Client>("cp_clients", `select=id,name,status,created_at&id=eq.${enc(id)}`);
  if (!c) return null;
  const pr = await db.one<Project>("cp_projects", `select=id,title,step,focus,published_at&client_id=eq.${enc(id)}&order=id.asc`);
  const [draft, ms, scores, upd, needs, files, ts, ppl, note, reads] = await Promise.all([
    pr ? db.one<Draft>("cp_drafts", `select=project_id,data,updated_at&project_id=eq.${enc(pr.id)}`) : null,
    pr ? db.rows<Milestone>("cp_milestones", `select=id,step,position,title,due,moved_reason,status&project_id=eq.${enc(pr.id)}&order=step.asc,position.asc`) : [],
    pr ? db.rows<Score>("cp_scores", `select=area,today,target,published_at&project_id=eq.${enc(pr.id)}&order=published_at.desc,id.desc&limit=400`) : [],
    pr ? db.one<Update>("cp_updates", `select=id,done,next,risk,video_url,published_at&project_id=eq.${enc(pr.id)}&order=published_at.desc`) : null,
    db.rows<Need & { done_by: string | null }>("cp_needs", `select=id,what,due,published_at,done_at,done_by&client_id=eq.${enc(id)}&order=done_at.desc.nullsfirst,due.asc.nullslast&limit=200`),
    db.rows<FileRow>("cp_files", `select=id,client_id,thread_id,name,mime,size_bytes,from_staff,uploaded_by,state,published_at,created_at&client_id=eq.${enc(id)}&order=created_at.desc&limit=500`),
    db.rows<Thread>("cp_threads", `select=id,topic,subject,status,created_at,last_at&client_id=eq.${enc(id)}&order=last_at.desc&limit=200`),
    db.rows<MemberRow>("cp_members", `select=id,client_id,user_id,email,name,role,invited_at,last_seen_at&client_id=eq.${enc(id)}&removed_at=is.null&order=invited_at.asc`),
    db.one<{ body: string }>("cp_private_notes", `select=body&client_id=eq.${enc(id)}`),
    db.rows<{ thread_id: string; read_at: string }>("cp_reads", "select=thread_id,read_at&limit=1000"),
  ]);
  const d: DraftData = draft?.data ?? {};
  const live = latestScores(scores);
  const P = d.project ?? { title: pr?.title ?? "", step: pr?.step ?? 1, focus: pr?.focus ?? "" };
  const U = d.update ?? { done: upd?.done ?? "", next: upd?.next ?? "", risk: upd?.risk ?? "", video_url: upd?.video_url ?? "" };
  const M = d.milestones ?? ms.map((m) => ({ step: m.step, title: m.title, due: m.due, status: m.status, moved_reason: m.moved_reason }));
  const S = d.scores ?? AREAS.map((_, i) => ({ area: i + 1, today: live.get(i + 1)?.today ?? 5, target: live.get(i + 1)?.target ?? 8 }));
  const changes: string[] = [];
  if (d.update && (d.update.done !== (upd?.done ?? "") || d.update.next !== (upd?.next ?? "") || d.update.risk !== (upd?.risk ?? "") || (d.update.video_url || "") !== (upd?.video_url ?? ""))) changes.push("the update");
  if (d.project && (d.project.title !== pr?.title || d.project.step !== pr?.step || (d.project.focus || "") !== (pr?.focus || ""))) changes.push("the project");
  const liveMs = JSON.stringify(ms.map((m) => [m.step, m.title, m.due, m.status, m.moved_reason ?? null]));
  if (d.milestones && JSON.stringify(d.milestones.map((m) => [m.step, m.title, m.due, m.status, m.moved_reason ?? null])) !== liveMs) changes.push("the milestones");
  if (d.scores && d.scores.some((s) => live.get(s.area)?.today !== s.today || live.get(s.area)?.target !== s.target)) changes.push("the scores");
  const draftNeeds = needs.filter((n) => !n.published_at).length, draftFiles = files.filter((f) => f.from_staff && !f.thread_id && f.state === "ready" && !f.published_at).length;
  if (draftNeeds) changes.push(`${draftNeeds} thing${draftNeeds === 1 ? "" : "s"} to ask for`);
  if (draftFiles) changes.push(`${draftFiles} file${draftFiles === 1 ? "" : "s"}`);
  if (pr && !pr.published_at && !changes.length) changes.push("the first version of the page");
  const owner = ppl.find((p) => p.role === "owner") ?? ppl[0];
  const step = Math.min(3, Math.max(1, P.step));
  const waitingOn = needs.filter((n) => n.published_at && !n.done_at).length;
  const lede = `${STATUS[c.status]}. Step ${step} of 3.${owner ? ` ${esc(owner.name.split(/\s+/)[0])} ${owner.last_seen_at ? `signed in ${esc(ago(owner.last_seen_at))}` : owner.user_id ? "has not signed in yet" : "is not invited yet"}.` : ""} <span id="lastpub">${pr?.published_at ? `Last published ${esc(day(pr.published_at))}` : "Not published yet"}</span>.`;
  const statusSel = `<label class="sr" for="cl-st">Client status</label><select id="cl-st" class="in1 stsel" data-status="${esc(c.id)}">${(Object.keys(STATUS) as Client["status"][]).map((s) => `<option value="${s}"${s === c.status ? " selected" : ""}>${STATUS[s]}</option>`).join("")}</select>`;
  const asClient = `<div class="ascl"><span>See as</span>${(["owner", "member", "finance"] as const).map((r) => `<a class="bbtn sm" href="/studio/c/${esc(c.id)}/as/${r}" target="_blank" rel="noopener">${ROLE[r]} ${ARROW}</a>`).join("")}</div>`;
  let html = `<section class="sec chead"><div class="wrap"><div class="ch"><div><p class="eyebrow"><a href="/studio#clients" class="plainlink">Clients</a> · ${esc(P.title || "No project")}</p><h1>${esc(c.name.replace(/[.]+$/, ""))}<i>.</i></h1></div><div class="chr"><p class="lede">${lede}</p><div class="chctl">${statusSel}${asClient}</div></div></div></div></section>`;
  if (c.status === "setup") html += `<section class="sec crow"><div class="wrap"><p class="banner">Setting up: nobody at ${esc(c.name)} can see this yet. Fill it in, look at it as the client, then set it to Live and send the invitation from People.</p></div></section>`;

  const tabs: [string, string, number?][] = [["update", "Update"], ["project", "Project"], ["scores", "Scores"], ["needs", "Needs from them", waitingOn], ["files", "Files"], ["messages", "Messages", ts.filter((t) => t.status === "waiting_ben").length], ["people", "People"], ["private", "Private notes"]];
  html += `<section class="sec crow lt last"><div class="wrap"><div id="one" data-client="${esc(c.id)}" data-project="${esc(pr?.id ?? "")}" data-seen="${esc(draft?.updated_at ?? "")}" data-drafted="${esc(Object.keys(d).join(","))}"><div class="stabs" role="tablist" aria-label="${esc(c.name)}">${tabs.map(([k, l, n], i) => `<button type="button" role="tab" data-pane="${k}" aria-selected="${i === 0}" aria-controls="pane-${k}">${esc(l)}${n ? `<span class="n">${n}</span>` : ""}</button>`).join("")}</div><div class="gap20"></div>`;

  // update
  html += `<div class="pane" id="pane-update" data-pane-id="update" role="tabpanel"><div class="cg a"><div class="cc"><div class="top"><p class="eyebrow">This week's update</p><span class="st wait">${changes.includes("the update") ? "Draft" : upd ? `Published ${esc(day(upd.published_at))}` : "Not written yet"}</span></div><p class="srcs">Change anything. Nothing goes out until you publish.</p>
<div class="f"><label for="u-done">Done</label><textarea id="u-done" data-d="update.done" maxlength="4000">${esc(U.done)}</textarea></div>
<div class="f"><label for="u-next">Next</label><textarea id="u-next" data-d="update.next" maxlength="4000">${esc(U.next)}</textarea></div>
<div class="f"><label for="u-risk">At risk (leave empty if nothing is)</label><textarea id="u-risk" data-d="update.risk" maxlength="4000">${esc(U.risk)}</textarea></div>
<div class="f"><label for="u-vid">Video link (optional)</label><input id="u-vid" type="url" data-d="update.video_url" placeholder="https://" maxlength="500" value="${esc(U.video_url ?? "")}"><p class="err" data-err="video" hidden>A video link must start with https://</p></div></div>
<div class="cc ink upd"><div class="top"><p class="eyebrow">What ${esc(owner?.name.split(/\s+/)[0] ?? "they")} will see</p></div><h2>This week<i>.</i></h2><div><h4>Done</h4><p class="t" id="p-done"></p></div><div><h4>Next</h4><p class="t" id="p-next"></p></div><div><h4>At risk</h4><p class="t" id="p-risk"></p></div></div></div></div>`;

  // project
  const mst = (m: (typeof M)[number]) => `<li data-was="${esc(m.due ?? "")}"><button type="button" class="stbtn" data-s="${esc(m.status)}" aria-label="Status: ${esc(m.status)}. Change it">${m.status === "done" ? "Done" : m.status === "now" ? "Now" : "Next"}</button><input class="in1 nm" value="${esc(m.title)}" placeholder="What happens" aria-label="Milestone" maxlength="200"><input class="in1 dt" type="date" value="${esc(m.due ?? "")}" aria-label="Date"><button type="button" class="dl" data-x aria-label="Remove milestone">×</button><input class="in1 why" ${m.moved_reason ? "" : "hidden "}placeholder="Why has it moved? The client sees this." aria-label="Why the date moved" maxlength="500" value="${esc(m.moved_reason ?? "")}"></li>`;
  html += `<div class="pane" id="pane-project" data-pane-id="project" role="tabpanel" hidden><div class="cc"><div class="top"><p class="eyebrow">The project</p></div><div class="two"><div class="f"><label for="pj-t">What it is called</label><input id="pj-t" data-d="project.title" maxlength="160" value="${esc(P.title)}"></div><div class="f"><label for="pj-s">Where it is</label><select id="pj-s" data-d="project.step">${STEPS.map((s, i) => `<option value="${i + 1}"${i + 1 === step ? " selected" : ""}>Step ${i + 1}, ${esc(s[0])}</option>`).join("")}</select></div></div><div class="f"><label for="pj-f">In focus</label><input id="pj-f" data-d="project.focus" maxlength="160" value="${esc(P.focus ?? "")}"></div></div>
<div class="cc"><div class="top"><p class="eyebrow">Steps and milestones</p></div><p class="hint">Tap a status to change it. If a date moves later, you are asked for the reason.</p>${STEPS.map((s, i) => `<p class="stephead"><span>0${i + 1}</span>${esc(s[0])}</p><ul class="mst" data-step="${i + 1}">${M.filter((m) => m.step === i + 1).map(mst).join("")}</ul><button type="button" class="bbtn sm" data-add="${i + 1}">Add a milestone <span aria-hidden="true">+</span></button>`).join("")}</div>
<template id="mst-new">${mst({ step: 1, title: "", due: null, status: "next", moved_reason: null })}</template></div>`;

  // scores
  html += `<div class="pane" id="pane-scores" data-pane-id="scores" role="tabpanel" hidden><div class="cc"><div class="top"><p class="eyebrow">Scorecard</p></div><p class="hint">Each time you publish, the old scores are kept, so the client can see the movement.</p><div class="scrs">${S.map((s) => {
    const a = AREAS[s.area - 1]?.[0] ?? "";
    const st = (k: "today" | "target", label: string) => `<span class="stepper"><small>${label}</small><button type="button" data-step="-1" aria-label="${esc(a)}, ${label}, one lower">−</button><output data-k="${k}">${s[k]}</output><button type="button" data-step="1" aria-label="${esc(a)}, ${label}, one higher">+</button></span>`;
    return `<div class="scr" data-area="${s.area}"><span class="n">${String(s.area).padStart(2, "0")}</span><span class="nm">${esc(a)}</span>${st("today", "Today")}${st("target", "Target")}</div>`;
  }).join("")}</div></div></div>`;

  // needs
  html += `<div class="pane" id="pane-needs" data-pane-id="needs" role="tabpanel" hidden><div class="cg a"><div class="cc"><div class="top"><p class="eyebrow">Waiting on them</p></div><ul class="do needs2">${needs.map((n) => `<li><div><b>${esc(n.what)}</b><small>${n.done_at ? `Done ${esc(day(n.done_at))}` : n.published_at ? n.due ? `By ${esc(day(n.due))}` : "No date" : `Draft, not sent yet${n.due ? ` · by ${esc(day(n.due))}` : ""}`}</small></div>${n.done_at ? '<span class="st shut">Done</span>' : `<button class="bbtn sm" type="button" data-need-rm="${esc(n.id)}">Remove</button>`}</li>`).join("") || '<li class="none"><span class="empty">Nothing is waiting on them.</span></li>'}</ul></div>
<form class="cc" novalidate data-form="need-add"><div class="top"><p class="eyebrow">Ask for something</p></div><div class="f"><label for="nd-w">What do you need?</label><input id="nd-w" name="what" maxlength="300" placeholder="Send the brand guidelines"><p class="err" data-err="what" hidden>Say what you need first.</p></div><div class="f"><label for="nd-d">By when</label><input id="nd-d" name="due" type="date"></div><p class="hint">It goes to them when you publish.</p><div class="acts"><button class="bbtn pri" type="submit">Add it <span aria-hidden="true">+</span></button></div><p class="fmsg" role="status" hidden></p></form></div></div>`;

  // files
  const fstate = (f: FileRow) => f.state === "checking" ? '<span class="st wait">Checking</span>' : f.state === "blocked" ? '<span class="st shut">Refused</span>' : f.published_at ? "" : '<span class="st wait">Draft</span>';
  html += `<div class="pane" id="pane-files" data-pane-id="files" role="tabpanel" hidden><div class="cc" data-upload data-client="${esc(c.id)}"><div class="top"><p class="eyebrow">Files</p><label class="bbtn pri sm" for="s-file">Add files <span aria-hidden="true">+</span></label><input class="sr" type="file" id="s-file" multiple accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov"></div>
<p class="warnline"><b>Not virus scanned.</b> Files are checked for size and that their contents match their type, and they always download rather than open. No virus scanner is connected yet: open client files with care.</p><p class="fmsg" id="f-msg" role="status" hidden></p>
<ul class="frows">${files.filter((f) => f.state !== "blocked" || f.from_staff === false).map((f) => `<li><span class="ft">${esc(labelOf(f.mime).label)}</span><span class="fn"><b>${esc(f.name)}</b><small>${f.from_staff ? "From you" : "From them"}${f.thread_id ? " · in a message" : ""} · ${esc(day(f.created_at, true))} · ${esc(size(f.size_bytes))} · not virus scanned</small></span>${fstate(f)}${f.state === "ready" ? `<a class="dl" href="/api/portal/file/${esc(f.id)}" download aria-label="Download ${esc(f.name)}">↓</a>` : ""}</li>`).join("") || '<li class="none"><span class="empty">No files yet.</span></li>'}</ul></div></div>`;

  // messages
  const readAt = new Map(reads.map((r) => [r.thread_id, r.read_at]));
  const pick = url.searchParams.get("t");
  const cur = url.searchParams.has("new") ? null : ts.find((t) => t.id === pick) ?? null;
  let tview = "";
  if (cur) {
    const [msgs, tf] = await Promise.all([
      db.rows<Message>("cp_messages", `select=id,thread_id,author_id,author_name,from_staff,body,created_at&thread_id=eq.${enc(cur.id)}&order=created_at.asc&limit=1000`),
      db.rows<FileRow>("cp_files", `select=id,client_id,thread_id,name,mime,size_bytes,from_staff,uploaded_by,state,published_at,created_at&thread_id=eq.${enc(cur.id)}&state=eq.ready&order=created_at.asc`),
    ]);
    tview = `<article class="thread" data-thread="${esc(cur.id)}" data-read="${esc(cur.id)}"><header><a class="tbtn back" href="/studio/c/${esc(c.id)}#messages">← All messages</a><div><p class="eyebrow">${cur.topic === "billing" ? "Billing" : "Project"} · Started ${esc(day(cur.created_at, true))}</p><h2>${esc(cur.subject.replace(/[.?!]+$/, ""))}<i>.</i></h2></div>${cur.status === "closed" ? '<span class="st shut">Closed</span>' : cur.status === "waiting_ben" ? '<span class="st open">Waiting on you</span>' : '<span class="st wait">With them</span>'}</header><div class="msgs">${msgs.map((m) => bubble(m, m.from_staff, "studio")).join("")}</div>${threadFiles(tf)}${cur.status === "closed" ? '<p class="shutnote">Closed. Write below to reopen it.</p>' : ""}${composer({ id: `r-${cur.id}`, keep: `thread:${cur.id}`, thread: cur.id, client: c.id, disabled: false, closed: cur.status === "closed" })}${cur.status !== "closed" ? `<p class="tacts"><button type="button" class="tbtn" data-close="${esc(cur.id)}">Close this conversation</button></p>` : ""}</article>`;
  } else {
    tview = `<form class="newreq" novalidate data-form="thread" data-client="${esc(c.id)}"><header><div><p class="eyebrow">New message to ${esc(c.name)}</p><h2>Start a conversation<i>.</i></h2></div></header><fieldset class="kinds"><legend>Which kind?</legend><label><input type="radio" name="topic" value="project" checked><span>Project (owner and team)</span></label><label><input type="radio" name="topic" value="billing"><span>Billing (owner and finance)</span></label></fieldset>
<div><label class="flab" for="sq-s">In a line</label><input id="sq-s" name="subject" type="text" maxlength="160" autocomplete="off" data-keep="new:subject:${esc(c.id)}"><p class="ferr" data-err="subject" hidden>A line, please.</p></div><div><label class="flab" for="sq-d">The message</label><textarea id="sq-d" name="body" rows="5" maxlength="8000" data-keep="new:body:${esc(c.id)}"></textarea><p class="ferr" data-err="body" hidden>Write a line or two first.</p></div><div><label class="flab" for="sq-f">Files (optional)</label><input id="sq-f" type="file" name="files" multiple accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov"></div><p class="hint">Messages send at once. They get an email that says there is a new message, with no text in it.</p><div class="acts"><button class="bbtn pri" type="submit">Send it ${ARROW}</button></div><p class="fmsg" role="status" hidden></p></form>`;
  }
  const unread = (t: Thread) => !readAt.has(t.id) || new Date(t.last_at) > new Date(readAt.get(t.id)!);
  html += `<div class="pane" id="pane-messages" data-pane-id="messages" role="tabpanel" hidden><div class="sup${cur ? " reading" : ""}"><div class="cc tlist"><div class="top"><p class="eyebrow">Conversations</p><a class="bbtn pri sm" href="/studio/c/${esc(c.id)}?new=1#messages">New message <span aria-hidden="true">+</span></a></div><ul class="tks">${ts.map((t) => `<li><a class="tk" href="/studio/c/${esc(c.id)}?t=${esc(t.id)}#messages" aria-current="${cur?.id === t.id}"><span class="tn"><b>${unread(t) && cur?.id !== t.id ? '<i class="dot" aria-label="Unread"></i>' : ""}${esc(t.subject)}</b><small>${t.topic === "billing" ? "Billing · " : ""}${esc(when(t.last_at))}</small></span>${t.status === "closed" ? '<span class="st shut">Closed</span>' : t.status === "waiting_ben" ? '<span class="st open">Waiting on you</span>' : '<span class="st wait">With them</span>'}</a></li>`).join("") || '<li class="none"><p class="empty">No messages yet.</p></li>'}</ul></div><div class="cc tview">${tview}</div></div></div>`;

  // people
  const isLive = c.status === "active" || c.status === "paused" || c.status === "finished";
  html += `<div class="pane" id="pane-people" data-pane-id="people" role="tabpanel" hidden><div class="cg a"><div class="cc"><div class="top"><p class="eyebrow">Who can sign in</p></div><ul class="do" id="ppl">${ppl.map((p) => `<li data-member="${esc(p.id)}"><div><b>${esc(p.name)}</b><small>${esc(p.email)} · ${p.user_id ? p.last_seen_at ? `signed in ${esc(ago(p.last_seen_at))}` : "invited, not signed in yet" : "not invited yet"}</small></div><label class="sr" for="rl-${esc(p.id)}">Role for ${esc(p.name)}</label><select id="rl-${esc(p.id)}" class="in1 rolesel" data-role="${esc(p.id)}">${(["owner", "member", "finance"] as const).map((r) => `<option value="${r}"${r === p.role ? " selected" : ""}>${ROLE[r]}</option>`).join("")}</select>${p.user_id ? "" : `<button class="bbtn sm pri" type="button" data-invite="${esc(p.id)}"${isLive ? "" : " disabled title=\"Set the client to Live first\""}>Send the invitation</button>`}<button class="bbtn sm" type="button" data-rm="${esc(p.id)}">Remove</button></li>`).join("") || '<li class="none"><span class="empty">Nobody yet.</span></li>'}</ul><p class="hint">Owner: everything. Team member: project, files and project messages. Finance: billing messages only. Removing someone signs them out everywhere at once.</p></div>
<form class="cc" novalidate data-form="invite" data-client="${esc(c.id)}"><div class="top"><p class="eyebrow">Invite someone</p></div><div class="f"><label for="iv-n">Name</label><input id="iv-n" name="name" maxlength="80" autocomplete="off"><p class="err" data-err="name" hidden>Add their name.</p></div><div class="f"><label for="iv-m">Email</label><input id="iv-m" name="email" type="email" maxlength="200" autocomplete="off"><p class="err" data-err="email" hidden>That email address does not look right.</p></div><div class="f"><label for="iv-r">What they can see</label><select id="iv-r" name="role"><option value="member">Team member</option><option value="owner">Owner</option><option value="finance">Finance</option></select></div><p class="hint">${isLive ? "They get an email with a link to sign in. No password." : "The client is not live yet: they are added now and you send the invitation once it is."}</p><div class="acts"><button class="bbtn pri" type="submit">${isLive ? "Send the invitation" : "Add them"} ${ARROW}</button></div><p class="fmsg" role="status" hidden></p></form></div></div>`;

  // private notes
  html += `<div class="pane" id="pane-private" data-pane-id="private" role="tabpanel" hidden><div class="cc priv"><div class="top"><p class="eyebrow">Private notes · Never shown to the client</p><span class="saved" id="pn-s" aria-live="polite"></span></div><div class="f"><label for="pn">Notes for you and your agents</label><textarea id="pn" class="tall" maxlength="20000" data-notes="${esc(c.id)}">${esc(note?.body ?? "")}</textarea></div></div></div>`;

  html += `<div class="pub" id="pub"${changes.length ? "" : " hidden"} role="status"><p id="pub-t">${changes.length ? `Not published yet: ${esc(changes.join(", "))}.` : ""}</p><button class="bbtn pri sm" type="button" id="pub-go"${pr ? "" : " disabled"}>Publish ${ARROW}</button></div></div></div></section>`;
  return studioPage(`${c.name} · Studio`, "client", name, html);
}

/* ---------- two authenticators ---------- */

export function security(name: string, fs: { id: string; friendly_name?: string; created_at: string; status: string }[]): string {
  const ok = fs.filter((f) => f.status === "verified");
  const html = head1("Studio", "Sign-in security", "Two authenticator apps, so losing a phone does not lock you out.") +
    `<section class="sec crow lt last"><div class="wrap"><div class="cg a"><div class="cc"><div class="top"><p class="eyebrow">Your authenticators</p><span class="count">${ok.length}</span></div><ul class="do">${ok.map((f) => `<li><div><b>${esc(f.friendly_name || "Authenticator")}</b><small>Added ${esc(day(f.created_at, true))}</small></div>${ok.length > 2 ? `<button class="bbtn sm" type="button" data-factor-rm="${esc(f.id)}">Remove</button>` : ""}</li>`).join("")}</ul><p class="hint">You need two. To replace one, add the new one first, then remove the old. If both are lost, the last resort is resetting them from the Supabase dashboard.</p><div class="acts"><a class="bbtn pri" href="/login/two-step?add=1">Add an authenticator ${ARROW}</a></div></div>
<div class="cc"><div class="top"><p class="eyebrow">Sessions</p></div><p class="sub">A studio sign-in lasts 12 hours.</p><div class="acts"><button class="bbtn" type="button" data-signout>Sign out ${ARROW}</button><button class="bbtn" type="button" data-signout="everywhere">Sign out everywhere ${ARROW}</button></div></div></div></div></section>`;
  return studioPage("Security · Studio", "security", name, html);
}

export const studioNotFound = (name: string) => studioPage("Not found · Studio", "clients", name, notice("Studio", "Not found", ["That client is not here."], `<a class="bbtn pri" href="/studio">Back to today ${ARROW}</a>`));
