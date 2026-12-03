/* Home page: the "What I build" chips in the method's Build step (Ben's consolidated homepage, 3 Dec 2026).
   Tapping one opens Harvey and asks the question in its data-wb-ask, as the old What I build section did. */
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('[data-wb-ask]');if(!a)return;
  e.preventDefault();var D=window.BBAgentDesk;if(!D)return;D.open();
  var q=a.getAttribute('data-wb-ask');setTimeout(function(){D.ask(q)},450);
});
