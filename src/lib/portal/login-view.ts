// /login: email, then a six-digit code (the sample's sign-in, version 2). /login/two-step: Ben's authenticator app.
import { ARROW, esc, plainPage } from "./html";
import { FILES, MESSAGES, OVERVIEW, PROGRESS } from "./icons";

export function loginPage(o: { next: string; out: boolean; removed?: boolean }): string {
  const note = o.out ? '<p class="banner sm" role="status">You were signed out. Sign in again to carry on; anything you were typing is kept on this device.</p>' : "";
  const html = `<h1 class="sr">Client area sign in</h1><section class="sec soft login login2" style="--pt:96px;--pb:clamp(24px,2.4vw,32px)"><div class="wrap lg2">
  <div class="lcard form lt" data-login data-next="${esc(o.next)}">
    <div class="lview" id="v-mail"><p class="eyebrow">Client area</p><h2 tabindex="-1">Sign in<i>.</i></h2>${note}<p class="sub">Enter your email and I'll send you a six-digit code. No password to remember.</p>
<form class="lf" id="mail-form" novalidate><div><label class="fl2" for="lm">Email</label><input id="lm" name="email" type="email" autocomplete="email" placeholder="you@company.com" maxlength="200"><p class="ferr" id="lm-e" hidden>Enter the email address you use with the studio.</p></div><button class="bbtn pri" type="submit">Email me a code ${ARROW}</button><p class="ferr" id="mail-x" role="alert" hidden></p></form>
<p class="foot2"><span>Not a client yet? <a href="/contact">Start a project →</a></span><span>Trouble signing in? <a href="mailto:hello@benjaminbrown.co">hello@benjaminbrown.co</a></span></p></div>
    <div class="lview" id="v-code" hidden><p class="eyebrow">Client area</p><h2 tabindex="-1">Check your inbox<i>.</i></h2><p class="sub">If that address has access, a code is on its way. It works once, for the next 10 minutes.</p>
<form class="lf" id="code-form" novalidate><div><label class="fl2" for="lc">Six-digit code</label><input class="code6" id="lc" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><p class="ferr" id="lc-e" hidden>Enter all six digits.</p></div><label class="keep"><input type="checkbox" id="keep" checked> Keep me signed in on this device</label><button class="bbtn pri" type="submit">Sign in ${ARROW}</button><button class="bbtn" type="button" id="again">Send a new code</button><p class="ferr" id="code-x" role="alert" hidden></p></form>
<p class="foot2"><span><button type="button" id="other" class="linkbtn">Use a different email</button></span></p></div>
    <div class="lview" id="v-in" hidden><p class="eyebrow">Client area</p><h2 tabindex="-1">Welcome back<i>.</i></h2><p class="sub">Taking you to your client area.</p></div>
  </div>
  <div class="lcard photo dk">
    <img src="/portal/img/ben-studio-wide.jpg" alt="Ben in the studio at night" style="object-position:50% 30%">
    <p class="eyebrow top">Clients only</p>
    <div class="tx"><h2>Everything for your project, in one place<i>.</i></h2>
      <ul class="inside"><li>${OVERVIEW}<span>Updates</span></li><li>${PROGRESS}<span>Progress</span></li><li>${FILES}<span>Files</span></li><li>${MESSAGES}<span>Messages</span></li></ul></div>
  </div>
</div></section>`;
  return plainPage("Sign in · Client area", html, { login: true });
}

/** The second step. `mode`: "enrol" (no authenticator yet, or adding the second), "verify" (pass it). */
export function twoStepPage(o: { mode: "enrol" | "verify"; count: number; factors: { id: string; name: string }[]; enrol?: { id: string; qr: string; secret: string }; next: string }): string {
  const qr = o.enrol?.qr && /^data:image\/svg\+xml[;,]/.test(o.enrol.qr) ? o.enrol.qr : "";
  const body = o.mode === "enrol" && o.enrol
    ? `<p class="eyebrow">Studio · Second step</p><h2 tabindex="-1">${o.count === 0 ? "Add your authenticator" : "Add a second authenticator"}<i>.</i></h2><p class="sub">${o.count === 0 ? "The studio needs a code from an authenticator app as well as the email code. Set up two (a phone and a second device or password manager), so losing one does not lock you out." : "Now a second one, on another device or in a password manager. Then the studio opens."}</p>
${qr ? `<p class="qr"><img src="${esc(qr)}" alt="QR code for the authenticator app" width="180" height="180"></p>` : ""}<p class="sub">Or type this key into the app: <code class="key">${esc(o.enrol.secret)}</code></p>
<form class="lf" data-form="mfa" data-factor="${esc(o.enrol.id)}" data-next="${esc(o.next)}" novalidate><div><label class="fl2" for="mc">The six-digit code it shows</label><input class="code6" id="mc" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><p class="ferr" data-err="code" hidden>Enter all six digits.</p></div><button class="bbtn pri" type="submit">Check it ${ARROW}</button><p class="ferr" data-x role="alert" hidden></p></form>`
    : `<p class="eyebrow">Studio · Second step</p><h2 tabindex="-1">Your authenticator<i>.</i></h2><p class="sub">Type the code from your authenticator app.</p>
<form class="lf" data-form="mfa" data-factor="${esc(o.factors[0]?.id ?? "")}" data-next="${esc(o.next)}" novalidate>${o.factors.length > 1 ? `<div><label class="fl2" for="mf">Which app</label><select id="mf" name="factor" class="in1">${o.factors.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join("")}</select></div>` : ""}<div><label class="fl2" for="mc">Six-digit code</label><input class="code6" id="mc" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><p class="ferr" data-err="code" hidden>Enter all six digits.</p></div><button class="bbtn pri" type="submit">Open the studio ${ARROW}</button><p class="ferr" data-x role="alert" hidden></p></form>`;
  const html = `<section class="sec soft login login2" style="--pt:96px;--pb:clamp(24px,2.4vw,32px)"><div class="wrap lg2"><div class="lcard form lt"><div class="lview">${body}<p class="foot2"><span><button type="button" class="linkbtn" data-signout>Sign out</button></span></p></div></div>
<div class="lcard photo dk"><img src="/portal/img/ben-studio-wide.jpg" alt="" style="object-position:50% 30%"><p class="eyebrow top">Studio</p><div class="tx"><h2>Two steps, every time<i>.</i></h2></div></div></div></section>`;
  return plainPage("Second step · Studio", html, { login: true });
}
