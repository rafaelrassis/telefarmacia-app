/* proto-state.js — camada de estado dos protótipos clicáveis.
   Carregar ANTES do script da página. Não desenha nada: só guarda o
   estado do fluxo, cuida dos cronômetros por tela e padroniza os
   grupos de botão que todo protótipo repetia.

   O que ela resolve, e que estava copiado em cada página:
   - $(id), pad(n), mmss(seg), iniciais(nome), clone(obj)
   - Proto.store(baseFactory) → .st, .reset(), com cópia funda da base
   - Proto.timers.clear() / .every(ms, fn) → intervalos presos à tela
     atual, limpos no show() sem precisar de variáveis soltas
   - Proto.group(sel, onPick, {multi}) → grupos de .tgl/.pill/.rgroup
   - Proto.tri(el, valor, onPick) → Liberar / Parcial / Não liberar

   O que ela NÃO resolve: o render de cada tela. Isso é domínio de cada
   canal e não dá para compartilhar sem inventar um framework.
*/
(function(){
  'use strict';

  var timers = [];

  var Proto = {
    $: function(id){ return document.getElementById(id); },

    pad: function(n){ return (n < 10 ? '0' : '') + n; },

    mmss: function(seg){
      seg = Math.max(0, seg|0);
      return Proto.pad(Math.floor(seg/60)) + ':' + Proto.pad(seg%60);
    },

    iniciais: function(nome, max){
      return String(nome || '').trim().split(/\s+/)
        .map(function(p){ return p[0] || ''; }).join('')
        .slice(0, max || 2).toUpperCase();
    },

    clone: function(o){ return JSON.parse(JSON.stringify(o)); },

    /* Estado do fluxo. baseFactory devolve o objeto inicial; reset()
       recria a partir dele, para "Zerar o fluxo" não deixar sobra. */
    store: function(baseFactory){
      var api = { st: baseFactory(), reset: function(){ api.st = baseFactory(); return api.st; } };
      return api;
    },

    /* Cronômetros presos à tela: show() chama clear(), a tela que abre
       registra os seus com every(). Sem variáveis tCall/tFila soltas. */
    timers: {
      clear: function(){
        timers.forEach(function(t){ clearInterval(t); });
        timers = [];
      },
      every: function(ms, fn){
        var t = setInterval(fn, ms);
        timers.push(t);
        return t;
      }
    },

    /* Grupo de botões. Por padrão é exclusivo (um .on por grupo);
       com {multi:true} cada botão liga e desliga sozinho.
       onPick(valorDoDataAttr, ligado, botao). */
    group: function(sel, attr, onPick, opts){
      opts = opts || {};
      var bts = [].slice.call(document.querySelectorAll(sel));
      bts.forEach(function(b){
        b.addEventListener('click', function(){
          var on;
          if(opts.multi){
            on = b.classList.toggle('on');
          } else {
            bts.forEach(function(x){ x.classList.toggle('on', x === b); });
            on = true;
          }
          if(onPick) onPick(b.getAttribute(attr), on, b);
        });
      });
      return bts;
    },

    /* Tri-estado da decisão item por item: devolve o HTML dos três
       botões já marcados, para o render de cada canal só colar. */
    triHtml: function(valor, rotulos, opts){
      rotulos = rotulos || ['Entregue','Parcial','Não entregue'];
      opts = opts || {};
      var bomParcial = opts.parcialOk === true;   // parcial conta como liberado
      var chaves = ['ok','parcial','nao'];
      return '<div class="decide">' + chaves.map(function(k, i){
        var on = valor === k;
        var bom = k === 'ok' || (k === 'parcial' && bomParcial);
        var cls = on ? (bom ? 'ok' : 'bad') : '';
        var mk = on ? (bom ? '✓ ' : '✕ ') : '';
        return '<button data-d="' + k + '" class="' + cls + '">' + mk + rotulos[i] + '</button>';
      }).join('') + '</div>';
    },

    /* Liga os botões de um .decide já renderizado. */
    triBind: function(raiz, onPick){
      raiz.querySelectorAll('[data-d]').forEach(function(b){
        b.addEventListener('click', function(){ onPick(b.dataset.d); });
      });
    },

    /* Classe da linha conforme a decisão. */
    triCls: function(valor, opts){
      opts = opts || {};
      if(valor === 'nao') return ' no';
      if(valor === 'parcial') return opts.parcialOk ? ' yes' : ' no';
      return valor ? ' yes' : '';
    },

    /* Botão "Zerar o fluxo". */
    wireReset: function(id, fn){
      var el = Proto.$(id);
      if(el) el.addEventListener('click', fn);
    }
  };

  window.Proto = Proto;
})();
