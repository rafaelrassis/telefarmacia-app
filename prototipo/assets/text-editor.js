(function(){
  var fileHandle = null;
  var currentName = 'documento.txt';

  var fab = document.createElement('button');
  fab.id = 'txtEditorFab';
  fab.className = 'txted-fab';
  fab.type = 'button';
  fab.title = 'Abrir arquivo de texto';
  fab.innerHTML = '📄';
  document.body.appendChild(fab);

  var overlay = document.createElement('div');
  overlay.id = 'txtEditorOverlay';
  overlay.className = 'txted-overlay';
  overlay.innerHTML =
    '<div class="txted-panel">' +
      '<div class="txted-head">' +
        '<div class="txted-title">' +
          '<span class="txted-ic">📄</span>' +
          '<div><b id="txtedName">Nenhum arquivo aberto</b><small id="txtedStatus">Abra um .txt para editar</small></div>' +
        '</div>' +
        '<button type="button" class="txted-x" id="txtedClose" aria-label="Fechar">✕</button>' +
      '</div>' +
      '<textarea id="txtedArea" class="txted-area" placeholder="Abra um arquivo de texto ou comece a digitar aqui…" spellcheck="false"></textarea>' +
      '<div class="txted-foot">' +
        '<input type="file" id="txtedInput" accept=".txt,text/plain" hidden>' +
        '<button type="button" class="btn secondary sm" id="txtedOpen">Abrir arquivo…</button>' +
        '<button type="button" class="btn ghost sm" id="txtedNew">Novo</button>' +
        '<span class="txted-spacer"></span>' +
        '<button type="button" class="btn primary sm" id="txtedSave">Salvar como…</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  var area = overlay.querySelector('#txtedArea');
  var nameEl = overlay.querySelector('#txtedName');
  var statusEl = overlay.querySelector('#txtedStatus');
  var input = overlay.querySelector('#txtedInput');

  function open(){ overlay.classList.add('on'); area.focus(); }
  function close(){ overlay.classList.remove('on'); }

  fab.addEventListener('click', open);
  overlay.querySelector('#txtedClose').addEventListener('click', close);
  overlay.addEventListener('click', function(e){ if(e.target === overlay) close(); });

  overlay.querySelector('#txtedOpen').addEventListener('click', function(){ input.click(); });

  input.addEventListener('change', function(){
    var file = input.files && input.files[0];
    if(!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      area.value = reader.result;
      currentName = file.name;
      nameEl.textContent = file.name;
      statusEl.textContent = 'Carregado — edite e salve quando terminar';
    };
    reader.readAsText(file);
    input.value = '';
  });

  overlay.querySelector('#txtedNew').addEventListener('click', function(){
    area.value = '';
    currentName = 'documento.txt';
    nameEl.textContent = 'Novo documento';
    statusEl.textContent = 'Digite e salve quando terminar';
    area.focus();
  });

  overlay.querySelector('#txtedSave').addEventListener('click', function(){
    var blob = new Blob([area.value], {type:'text/plain;charset=utf-8'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = currentName || 'documento.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    statusEl.textContent = 'Salvo em ' + new Date().toLocaleTimeString('pt-BR');
  });

  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && overlay.classList.contains('on')) close();
  });
})();
