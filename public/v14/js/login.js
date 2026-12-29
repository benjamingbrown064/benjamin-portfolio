/* v14 · /login, the client sign-in (clear version). Front end only, as before (19 Nov 2026): it checks the fields and
   shows its states (sign in, reset, link sent, signed in), but nothing is sent anywhere yet. The page is noindex and not
   linked. Moved unchanged from the earlier page's inline script. */
(function(){
var root=document.querySelector('.lg-l'),views=root.querySelectorAll('.lg-v');
function go(v){views.forEach(function(x){x.classList.toggle('on',x.dataset.v===v)});var f=root.querySelector('.lg-v.on input');if(f&&v!=='in')f.focus({preventScroll:true})}
root.addEventListener('click',function(e){var g=e.target.closest('[data-go]');if(g){if(g.dataset.go==='reset'){var a=document.getElementById('lg-em').value;if(a)document.getElementById('lg-em2').value=a}go(g.dataset.go)}});
var sh=root.querySelector('.lg-show'),pw=document.getElementById('lg-pw');
sh.addEventListener('click',function(){var on=pw.type==='password';pw.type=on?'text':'password';sh.textContent=on?'Hide':'Show';sh.setAttribute('aria-pressed',on)});
var okEmail=function(v){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())};
function check(inp,ok){var fd=inp.closest('.lg-fd');fd.classList.toggle('err',!ok);inp.setAttribute('aria-invalid',!ok);return ok}
root.querySelectorAll('input[required]').forEach(function(i){i.addEventListener('input',function(){if(i.closest('.lg-fd').classList.contains('err'))check(i,i.type==='email'?okEmail(i.value):!!i.value)})});
function busy(btn,then){btn.setAttribute('aria-busy','true');setTimeout(function(){btn.removeAttribute('aria-busy');then()},1100)}
function sent(t,to){root.querySelector('[data-sent-t]').textContent=t;root.querySelector('[data-sent-to]').textContent=to;go('sent')}
root.querySelector('[data-f="signin"]').addEventListener('submit',function(e){e.preventDefault();var em=document.getElementById('lg-em'),a=check(em,okEmail(em.value)),b=check(pw,!!pw.value);if(!a){em.focus();return}if(!b){pw.focus();return}busy(this.querySelector('[type=submit]'),function(){go('in')})});
root.querySelector('[data-magic]').addEventListener('click',function(){var em=document.getElementById('lg-em');pw.closest('.lg-fd').classList.remove('err');if(!check(em,okEmail(em.value))){em.focus();return}sent('We’ve sent you a sign-in link.',em.value.trim())});
root.querySelector('[data-f="reset"]').addEventListener('submit',function(e){e.preventDefault();var em=document.getElementById('lg-em2');if(!check(em,okEmail(em.value))){em.focus();return}busy(this.querySelector('[type=submit]'),function(){sent('We’ve sent you a reset link.',em.value.trim())})});
})();
