(function(){
  var docKey = window.PROTO_DOC_KEY || null;
  var doc = (docKey && window.PROTO_DOCS && window.PROTO_DOCS[docKey]) || null;
  var storageKey = docKey ? 'proto-doc-' + docKey : null;
  var apiUrl = docKey ? ('/api/doc?key=' + encodeURIComponent(docKey)) : null;
  var currentName = (doc && doc.name) || 'documento.txt';
  var remoteOk = false; // vira true assim que um GET ou POST no servidor funcionar

  var fabRight = document.createElement('button');
  fabRight.id = 'txtEditorFab';
  fabRight.className = 'txted-fab right';
  fabRight.type = 'button';
  fabRight.title = 'Abrir documento';
  fabRight.innerHTML = '📄';
  document.body.appendChild(fabRight);

  var fabLeft = document.createElement('button');
  fabLeft.id = 'txtEditorFabLeft';
  fabLeft.className = 'txted-fab left';
  fabLeft.type = 'button';
  fabLeft.title = 'Abrir documento';
  fabLeft.innerHTML = '📄';
  document.body.appendChild(fabLeft);

  var overlay = document.createElement('div');
  overlay.id = 'txtEditorOverlay';
  overlay.className = 'txted-overlay';
  overlay.dataset.side = 'right';
  overlay.innerHTML =
    '<div class="txted-panel">' +
      '<div class="txted-resize" id="txtedResize"></div>' +
      '<div class="txted-head">' +
        '<div class="txted-title">' +
          '<span class="txted-ic">📄</span>' +
          '<div><b id="txtedName">Documento</b><small id="txtedStatus">—</small></div>' +
        '</div>' +
        '<button type="button" class="txted-x" id="txtedClose" aria-label="Fechar">✕</button>' +
      '</div>' +
      '<div class="txted-bar">' +
        '<button type="button" class="txted-tb" data-cmd="bold" title="Negrito"><b>B</b></button>' +
        '<button type="button" class="txted-tb" data-cmd="italic" title="Itálico"><i>I</i></button>' +
        '<button type="button" class="txted-tb" data-cmd="underline" title="Sublinhado"><u>S</u></button>' +
        '<span class="txted-sep"></span>' +
        '<button type="button" class="txted-tb" data-cmd="formatBlock" data-val="H1" title="Título">T1</button>' +
        '<button type="button" class="txted-tb" data-cmd="formatBlock" data-val="H2" title="Subtítulo">T2</button>' +
        '<button type="button" class="txted-tb" data-cmd="formatBlock" data-val="P" title="Parágrafo">¶</button>' +
        '<span class="txted-sep"></span>' +
        '<button type="button" class="txted-tb" data-cmd="insertUnorderedList" title="Lista">• —</button>' +
        '<button type="button" class="txted-tb" data-cmd="insertOrderedList" title="Lista numerada">1. —</button>' +
        '<span class="txted-sep"></span>' +
        '<button type="button" class="txted-tb" id="txtedImgBtn" title="Inserir imagem">🖼️</button>' +
      '</div>' +
      '<div id="txtedArea" class="txted-area" contenteditable="true"></div>' +
      '<div class="txted-foot">' +
        '<input type="file" id="txtedInput" accept=".txt,.html,.docx,text/plain,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>' +
        '<input type="file" id="txtedImgInput" accept="image/*" hidden>' +
        '<button type="button" class="btn secondary sm" id="txtedOpen">Abrir arquivo…</button>' +
        '<button type="button" class="btn ghost sm" id="txtedNew">Novo</button>' +
        '<span class="txted-spacer"></span>' +
        '<button type="button" class="btn primary sm" id="txtedSave">Download</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  var area = overlay.querySelector('#txtedArea');
  var nameEl = overlay.querySelector('#txtedName');
  var statusEl = overlay.querySelector('#txtedStatus');
  var input = overlay.querySelector('#txtedInput');
  var imgInput = overlay.querySelector('#txtedImgInput');
  var panel = overlay.querySelector('.txted-panel');
  var resizeHandle = overlay.querySelector('#txtedResize');

  var MIN_W = 300;
  var GAP = 22;
  var width = parseInt(localStorage.getItem('proto-doc-width'), 10) || 420;

  function maxWidth(){ return Math.max(MIN_W, window.innerWidth - 320); }
  function applyWidth(w){
    width = Math.min(Math.max(w, MIN_W), maxWidth());
    panel.style.width = width + 'px';
    if(overlay.classList.contains('on')) pushBody();
  }
  function pushBody(){
    var pushed = (width + GAP) + 'px';
    document.body.style.marginLeft = overlay.dataset.side === 'left' ? pushed : '';
    document.body.style.marginRight = overlay.dataset.side === 'right' ? pushed : '';
  }
  function releaseBody(){
    document.body.style.marginLeft = '';
    document.body.style.marginRight = '';
  }
  applyWidth(width);

  function loadInitial(){
    var saved = storageKey ? localStorage.getItem(storageKey) : null;
    if(saved !== null){
      area.innerHTML = saved;
      nameEl.textContent = currentName;
      setStatus('Edições salvas neste navegador', false);
    } else if(doc){
      area.innerHTML = doc.html;
      nameEl.textContent = currentName;
      setStatus('Documento do protótipo', false);
    } else {
      nameEl.textContent = 'Nenhum documento';
      setStatus('Abra um arquivo ou comece a digitar', false);
    }

    if(apiUrl){
      fetch(apiUrl).then(function(r){
        if(r.status === 404){ remoteOk = true; return null; }
        if(!r.ok) throw new Error('status ' + r.status);
        return r.json();
      }).then(function(data){
        remoteOk = true;
        if(data && data.found){
          area.innerHTML = data.html;
          nameEl.textContent = currentName;
          setStatus('Carregado do servidor', false);
          if(storageKey) localStorage.setItem(storageKey, area.innerHTML);
        }
      }).catch(function(){
        // sem servidor disponível (ex: aberto como file:// ou fora do Vercel) — segue com o que já carregou localmente
      });
    }
  }
  loadInitial();

  function open(side){ overlay.dataset.side = side || 'right'; overlay.classList.add('on'); pushBody(); area.focus(); }
  function close(){ overlay.classList.remove('on'); releaseBody(); }

  function setStatus(text, isError){
    statusEl.textContent = text;
    statusEl.classList.toggle('txted-status-error', !!isError);
  }

  var saveTimer = null;
  function persist(){
    if(storageKey) localStorage.setItem(storageKey, area.innerHTML);
    if(!apiUrl) return;
    setStatus('Salvando…', false);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function(){
      fetch(apiUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({html: area.innerHTML})
      }).then(function(r){
        if(!r.ok) throw new Error('status ' + r.status);
        remoteOk = true;
        setStatus('Salvo no servidor às ' + new Date().toLocaleTimeString('pt-BR'), false);
      }).catch(function(){
        if(remoteOk){
          setStatus('Erro ao salvar no servidor — suas alterações ficaram só neste navegador', true);
        } else {
          setStatus('Sem servidor — salvo só neste navegador', false);
        }
      });
    }, 700);
  }

  fabRight.addEventListener('click', function(){ open('right'); });
  fabLeft.addEventListener('click', function(){ open('left'); });
  overlay.querySelector('#txtedClose').addEventListener('click', function(){ persist(); close(); });
  area.addEventListener('input', persist);

  var dragging = false, dragStartX = 0, dragStartW = 0;
  function dragMove(clientX){
    var delta = overlay.dataset.side === 'left' ? (clientX - dragStartX) : (dragStartX - clientX);
    applyWidth(dragStartW + delta);
  }
  function dragEnd(){
    if(!dragging) return;
    dragging = false;
    overlay.classList.remove('resizing');
    document.body.classList.remove('txted-resizing');
    localStorage.setItem('proto-doc-width', String(width));
  }
  resizeHandle.addEventListener('mousedown', function(e){
    dragging = true; dragStartX = e.clientX; dragStartW = width;
    overlay.classList.add('resizing');
    document.body.classList.add('txted-resizing');
    e.preventDefault();
  });
  window.addEventListener('mousemove', function(e){ if(dragging) dragMove(e.clientX); });
  window.addEventListener('mouseup', dragEnd);
  resizeHandle.addEventListener('touchstart', function(e){
    dragging = true; dragStartX = e.touches[0].clientX; dragStartW = width;
    overlay.classList.add('resizing');
    document.body.classList.add('txted-resizing');
  }, {passive:true});
  window.addEventListener('touchmove', function(e){ if(dragging) dragMove(e.touches[0].clientX); }, {passive:true});
  window.addEventListener('touchend', dragEnd);
  window.addEventListener('resize', function(){ applyWidth(width); });

  overlay.querySelectorAll('.txted-tb[data-cmd]').forEach(function(btn){
    btn.addEventListener('click', function(){
      area.focus();
      document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
      persist();
    });
  });

  overlay.querySelector('#txtedImgBtn').addEventListener('click', function(){ imgInput.click(); });
  imgInput.addEventListener('change', function(){
    var file = imgInput.files && imgInput.files[0];
    if(!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      area.focus();
      document.execCommand('insertImage', false, reader.result);
      persist();
    };
    reader.readAsDataURL(file);
    imgInput.value = '';
  });

  overlay.querySelector('#txtedOpen').addEventListener('click', function(){ input.click(); });
  input.addEventListener('change', function(){
    var file = input.files && input.files[0];
    if(!file) return;
    var name = file.name.toLowerCase();

    function loaded(){
      currentName = file.name;
      nameEl.textContent = file.name;
      setStatus('Carregado — edite e salve quando terminar', false);
      persist();
    }

    if(name.endsWith('.docx')){
      setStatus('Convertendo documento Word…', false);
      var reader1 = new FileReader();
      reader1.onload = function(){
        window.mammoth.convertToHtml({arrayBuffer: reader1.result}).then(function(result){
          area.innerHTML = result.value;
          loaded();
        }).catch(function(err){
          setStatus('Não foi possível ler este .docx (' + err.message + ')', true);
        });
      };
      reader1.readAsArrayBuffer(file);
    } else {
      var reader2 = new FileReader();
      reader2.onload = function(){
        if(name.endsWith('.html')){
          area.innerHTML = reader2.result;
        } else {
          area.textContent = reader2.result;
        }
        loaded();
      };
      reader2.readAsText(file);
    }
    input.value = '';
  });

  overlay.querySelector('#txtedNew').addEventListener('click', function(){
    if(!confirm('Tem certeza? O conteúdo atual deste documento será apagado.')) return;
    area.innerHTML = '';
    currentName = 'documento.html';
    nameEl.textContent = 'Novo documento';
    setStatus('Digite e salve quando terminar', false);
    persist();
    area.focus();
  });

  overlay.querySelector('#txtedSave').addEventListener('click', function(){
    var html = '<!DOCTYPE html><meta charset="utf-8"><title>' + currentName + '</title>' +
      '<style>body{font-family:system-ui,sans-serif;line-height:1.6;max-width:720px;margin:40px auto;padding:0 20px}img{max-width:100%}</style>' +
      area.innerHTML;
    var blob = new Blob([html], {type:'text/html;charset=utf-8'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var baseName = (currentName || 'documento').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = baseName + '.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus('Baixado em ' + new Date().toLocaleTimeString('pt-BR'), false);
  });

  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && overlay.classList.contains('on')){ persist(); close(); }
  });
})();
