/* proto-ui.js — camada de interação genérica dos protótipos.
   Carregar em qualquer protótipo depois do HTML. Não guarda estado,
   não valida formulário e não finge persistência: só faz a tela
   responder ao clique, para a demo não quebrar a ilusão.

   Convenções que ela entende, sem precisar de JS por página:
   - grupos de .pill irmãos  → um ativo por grupo (classe .on)
   - .pill[data-filter]      → filtra linhas de tabela por data-tag
   - .proc > .hd input       → marca/desmarca expande o .inner e a classe .on
   - [data-clone]            → clona o bloco anterior do seletor informado
   - .appl .del              → remove o bloco, mantendo ao menos um
   - .drop                   → clicável, anexa um item fictício na lista irmã
                               (.drop[data-own] = a página cuida do próprio upload)
   - .list .item sem data-go → marca seleção dentro da lista
   - label.check exclusivo   → data-exclusive no input desmarca os irmãos
   - [data-toggle="#id"]     → mostra/esconde o alvo
   - botão sem data-go       → aviso discreto de que a ação é ilustrativa
*/
(function(){
  'use strict';

  /* ── aviso discreto ─────────────────────────────────────────────────── */
  var tip;
  function say(msg){
    if(!tip){
      tip = document.createElement('div');
      tip.className = 'ui-tip';
      document.body.appendChild(tip);
    }
    tip.textContent = msg;
    tip.classList.add('on');
    clearTimeout(say._t);
    say._t = setTimeout(function(){ tip.classList.remove('on'); }, 2200);
  }

  function screenOf(el){ return el.closest ? el.closest('.screen') : null; }

  /* ── pills: um ativo por grupo, com filtro opcional ─────────────────── */
  function pillGroup(pill){
    var out = [], n = pill.parentNode;
    if(!n) return [pill];
    [].forEach.call(n.children, function(c){ if(c.classList && c.classList.contains('pill')) out.push(c); });
    return out;
  }

  function applyFilter(pill){
    var tag = pill.getAttribute('data-filter');
    if(!tag) return;
    var scope = screenOf(pill) || document;
    var rows = scope.querySelectorAll('tr[data-tag], .list [data-tag], .lib [data-tag]');
    [].forEach.call(rows, function(r){
      var keep = tag === 'all' || (r.getAttribute('data-tag') || '').split(' ').indexOf(tag) > -1;
      r.style.display = keep ? '' : 'none';
    });
  }

  /* ── anexos fictícios ───────────────────────────────────────────────── */
  var dropN = 0;
  function dropClick(drop){
    dropN++;
    var scope = screenOf(drop) || document;
    var list = scope.querySelector('[data-attach-list]');
    if(!list){ say('Seleção de arquivo é ilustrativa neste protótipo'); return; }
    var row = document.createElement('div');
    row.className = 'doc mt';
    row.innerHTML = '<div class="ic">▤</div><div><b>Documento ' + dropN + '</b>' +
                    '<small>Anexado agora · arquivo fictício</small></div>';
    var mock = list.querySelector('.mock');
    if(mock) list.insertBefore(row, mock); else list.appendChild(row);
    say('Documento anexado (fictício)');
  }

  /* ── clique único, delegado ─────────────────────────────────────────── */
  document.addEventListener('click', function(e){
    var t = e.target;

    var pill = t.closest && t.closest('.pill');
    if(pill && !pill.hasAttribute('data-go')){
      pillGroup(pill).forEach(function(p){ p.classList.remove('on'); });
      pill.classList.add('on');
      applyFilter(pill);
      return;
    }

    var seco = t.closest && t.closest('.csec.fold > h4');
    if(seco){
      var sec = seco.parentNode;
      sec.classList.toggle('on');
      var hint = seco.querySelector('em');
      if(hint) hint.textContent = sec.classList.contains('on') ? 'esconder' : 'mostrar';
      return;
    }

    var rb = t.closest && t.closest('.rgroup button, .wstabs button');
    if(rb){
      [].forEach.call(rb.parentNode.children, function(c){ if(c.tagName === 'BUTTON') c.classList.remove('on'); });
      rb.classList.add('on');
      if(rb.hasAttribute('data-filter')) applyFilter(rb);
      return;
    }

    var sw = t.closest && t.closest('[data-sw]');
    if(sw && !sw.hasAttribute('data-sw-own')){
      sw.classList.toggle('on');
      return;
    }

    var del = t.closest && t.closest('.appl .del');
    if(del){
      var block = del.closest('.appl');
      var holder = block && block.parentNode;
      if(holder && holder.querySelectorAll('.appl').length > 1){
        block.remove();
        renumber(holder);
        say('Aplicação removida');
      } else {
        say('É preciso manter ao menos uma aplicação');
      }
      return;
    }

    var clone = t.closest && t.closest('[data-clone]');
    if(clone){
      var sel = clone.getAttribute('data-clone');
      var scope = screenOf(clone) || document;
      var all = scope.querySelectorAll(sel);
      var last = all[all.length - 1];
      if(last){
        var copy = last.cloneNode(true);
        [].forEach.call(copy.querySelectorAll('input, textarea'), function(i){
          if(i.type === 'checkbox' || i.type === 'radio') return;
          if(!i.hasAttribute('data-keep')) i.value = '';
        });
        last.parentNode.insertBefore(copy, last.nextSibling);
        renumber(last.parentNode);
        var first = copy.querySelector('input:not([type=checkbox]):not([type=radio])');
        if(first) first.focus();
      }
      return;
    }

    var drop = t.closest && t.closest('.drop');
    if(drop && !drop.hasAttribute('data-own')){ dropClick(drop); return; }
    if(drop) return;   // a página cuida do próprio upload

    var item = t.closest && t.closest('.list .item');
    if(item && !item.hasAttribute('data-go') && item.tagName === 'BUTTON'){
      var siblings = item.parentNode.querySelectorAll('.item');
      [].forEach.call(siblings, function(s){ s.classList.remove('sel'); });
      item.classList.add('sel');
      return;
    }

    var tog = t.closest && t.closest('[data-toggle]');
    if(tog){
      var target = document.querySelector(tog.getAttribute('data-toggle'));
      if(target) target.classList.toggle('on');
      return;
    }

    var btn = t.closest && t.closest('.btn');
    if(btn && !btn.hasAttribute('data-go') && !btn.closest('.demo-bar') && !btn.id){
      say('Ação ilustrativa · protótipo sem backend');
    }
  });

  function renumber(holder){
    var n = 0;
    [].forEach.call(holder.querySelectorAll('.appl .ah > span:first-child'), function(s){
      n++;
      s.textContent = n + '. Aplicação';
    });
  }

  /* ── checkboxes: expandir blocos e exclusividade ────────────────────── */
  document.addEventListener('change', function(e){
    var cb = e.target;
    if(!cb || cb.type !== 'checkbox') return;

    var proc = cb.closest && cb.closest('.proc');
    if(proc && cb.closest('.hd')){
      proc.classList.toggle('on', cb.checked);
      return;
    }

    if(cb.hasAttribute('data-exclusive')){
      var box = cb.closest('[data-exclusive-group]') || cb.closest('.card');
      if(box && cb.checked){
        [].forEach.call(box.querySelectorAll('input[type=checkbox]'), function(o){
          if(o !== cb) o.checked = false;
        });
      }
    } else {
      var box2 = cb.closest('[data-exclusive-group]') || cb.closest('.card');
      var ex = box2 && box2.querySelector('input[data-exclusive]');
      if(ex && cb.checked) ex.checked = false;
    }

    var group = cb.closest('[data-exclusive-group]');
    if(group) urgency(group);
  });

  /* ── triagem de urgência bloqueia a via assíncrona ──────────────────── */
  function urgency(group){
    var marked = [].some.call(group.querySelectorAll('input[type=checkbox]'), function(c){
      return c.checked && !c.hasAttribute('data-exclusive');
    });
    var scope = screenOf(group) || document;
    var async = scope.querySelector('[data-async]');
    if(!async) return;
    async.classList.toggle('off', marked);
    var warn = scope.querySelector('[data-async-warn]');
    if(warn) warn.style.display = marked ? '' : 'none';
    if(marked) say('Urgência marcada · resposta por escrito bloqueada');
  }

  document.addEventListener('click', function(e){
    var off = e.target.closest && e.target.closest('.off');
    if(off){
      e.stopPropagation();
      e.preventDefault();
      say('Com urgência marcada, só sala ao vivo ou encaminhamento');
    }
  }, true);

  /* ── hash navegável: voltar/avançar do navegador e links diretos ────── */
  window.addEventListener('hashchange', function(){
    var id = (location.hash || '').slice(1);
    if(!id) return;
    var screen = document.getElementById(id);
    if(!screen || screen.classList.contains('on')) return;
    var link = document.querySelector('.navlink[data-screen="' + id + '"]');
    if(link) link.click();
  });

  /* ── estado inicial coerente com o HTML ─────────────────────────────── */
  function init(){
    [].forEach.call(document.querySelectorAll('.proc'), function(p){
      var cb = p.querySelector('.hd input[type=checkbox]');
      if(cb) p.classList.toggle('on', cb.checked);
    });
    [].forEach.call(document.querySelectorAll('[data-exclusive-group]'), urgency);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
