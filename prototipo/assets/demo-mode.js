/* Modo demo: avança as telas sozinho, em loop, para apresentação em telão.
   Não conhece o fluxo de cada protótipo — usa os botões Próxima / Anterior e
   os links de tela que já existem na página. Basta incluir o script. */
(function(){
  var next = document.getElementById('next');
  var prev = document.getElementById('prev');
  var links = Array.prototype.slice.call(document.querySelectorAll('.navlink'));
  if(!next || !prev || !links.length) return;

  var SPEEDS = [8000, 14000, 22000];
  var speed = 14000;
  var on = false, paused = false, t0 = 0, raf = null, scrolled = false;

  var prog = document.createElement('div');
  prog.className = 'demo-prog';
  prog.innerHTML = '<i></i>';
  document.body.appendChild(prog);
  var fill = prog.querySelector('i');

  var bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.innerHTML =
    '<button data-d="prev" title="Tela anterior">←</button>' +
    '<button class="play" data-d="toggle" title="Pausar (espaço)">❚❚</button>' +
    '<button data-d="next" title="Próxima tela">→</button>' +
    '<span class="pos"></span>' +
    '<span class="sep"></span>' +
    '<span class="vbar">' +
      '<button data-s="0">Rápido</button>' +
      '<button data-s="1" class="on">Normal</button>' +
      '<button data-s="2">Lento</button>' +
    '</span>' +
    '<span class="sep"></span>' +
    '<button data-d="out" class="out" title="Sair (Esc)">Sair</button>';
  document.body.appendChild(bar);

  var toggleBtn = bar.querySelector('[data-d="toggle"]');
  var pos = bar.querySelector('.pos');

  function index(){
    var cur = document.querySelector('.screen.on');
    if(!cur) return 0;
    for(var i = 0; i < links.length; i++){ if(links[i].dataset.screen === cur.id) return i; }
    return 0;
  }
  // Roteiro opcional: a página pode definir window.DemoRoteiro = [{rotulo, fazer}]
  // para a demo executar passos (trocar ponto de cuidado, preencher, avançar)
  // em vez de só clicar em Próxima.
  var ri = 0;
  function rot(){ var r = window.DemoRoteiro; return (r && r.length) ? r : null; }
  function runRot(i){
    var r = rot(); ri = (i + r.length) % r.length;
    try{ r[ri].fazer(); }catch(err){ if(window.console) console.error(err); }
  }
  function refresh(){
    var r = rot();
    pos.textContent = r ? (ri + 1) + ' / ' + r.length + (r[ri].rotulo ? ' · ' + r[ri].rotulo : '')
                        : (index() + 1) + ' / ' + links.length;
  }
  function back(){
    if(rot()) runRot(ri - 1);
    else if(prev.disabled) links[links.length-1].click(); else prev.click();
    restart(); refresh();
  }

  function restart(){ t0 = Date.now(); scrolled = false; }

  function advance(){
    if(rot()) runRot(ri + 1);
    else if(next.disabled) links[0].click();
    else next.click();
    restart();
    refresh();
  }

  function tick(){
    if(!on){ return; }
    if(!paused){
      var el = Date.now() - t0;
      fill.style.width = Math.min(100, (el / speed) * 100) + '%';
      // desce a tela quando ela é mais alta que a janela, na metade do tempo
      if(!scrolled && el > speed * 0.45){
        scrolled = true;
        var extra = document.body.scrollHeight - window.innerHeight;
        if(extra > 120) window.scrollTo({ top: extra, behavior: 'smooth' });
      }
      if(el >= speed) advance();
    }
    raf = requestAnimationFrame(tick);
  }

  function start(){
    on = true; paused = false;
    document.body.classList.add('demo-on');
    prog.classList.remove('paused');
    toggleBtn.textContent = '❚❚';
    if(rot()) runRot(0);
    restart(); refresh(); wake();
    if(!raf) raf = requestAnimationFrame(tick);
  }
  function stop(){
    on = false; paused = false;
    document.body.classList.remove('demo-on','demo-idle');
    clearTimeout(idle);
    prog.classList.remove('paused');
    fill.style.width = '0';
    if(raf){ cancelAnimationFrame(raf); raf = null; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function pause(p){
    paused = p;
    prog.classList.toggle('paused', p);
    toggleBtn.textContent = p ? '▶' : '❚❚';
    if(!p) restart();
  }

  bar.addEventListener('click', function(e){
    var b = e.target.closest('button'); if(!b) return;
    if(b.dataset.s !== undefined){
      speed = SPEEDS[+b.dataset.s];
      bar.querySelectorAll('.vbar button').forEach(function(x){ x.classList.toggle('on', x === b); });
      restart(); return;
    }
    var d = b.dataset.d;
    if(d === 'out') stop();
    else if(d === 'toggle') pause(!paused);
    else if(d === 'next') advance();
    else if(d === 'prev') back();
  });

  var btn = document.createElement('button');
  btn.className = 'demo-btn';
  btn.innerHTML = '▶ Modo demo';
  btn.title = 'Avança as telas sozinho, em loop';
  btn.addEventListener('click', start);
  var tools = document.querySelector('.navtools');
  if(tools){
    var wrap = document.createElement('div');
    wrap.className = 'tool';
    wrap.innerHTML = '<span>Apresentação</span>';
    wrap.appendChild(btn);
    tools.insertBefore(wrap, tools.firstChild);
  }

  document.addEventListener('keydown', function(e){
    if(e.target.isContentEditable || /input|textarea/i.test(e.target.tagName)) return;
    if(!on){
      if(e.key === 'd' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); start(); }
      return;
    }
    if(e.key === 'Escape'){ stop(); }
    else if(e.key === ' '){ e.preventDefault(); pause(!paused); }
    else if(e.key === 'ArrowRight'){ e.preventDefault(); advance(); }
    else if(e.key === 'ArrowLeft'){ e.preventDefault(); back(); }
  });

  // a barra de controle some sozinha depois de alguns segundos parado
  var idle = null;
  function wake(){
    if(!on) return;
    document.body.classList.remove('demo-idle');
    clearTimeout(idle);
    idle = setTimeout(function(){ if(on) document.body.classList.add('demo-idle'); }, 3500);
  }
  ['mousemove','mousedown','keydown','touchstart','wheel'].forEach(function(ev){
    document.addEventListener(ev, wake, { passive: true });
  });

  links.forEach(function(l){ l.addEventListener('click', function(){ if(on){ restart(); refresh(); } }); });
  document.querySelectorAll('[data-go]').forEach(function(b){ b.addEventListener('click', function(){ if(on){ restart(); refresh(); } }); });
})();
