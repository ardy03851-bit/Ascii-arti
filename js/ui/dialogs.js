/* Ascii-arti — UI primitives: toasts, modals, prompts */
(function (AA) {
  'use strict';
  var U = AA.util;

  var toastRoot = null;
  function ensureToastRoot() {
    if (!toastRoot) {
      toastRoot = U.el('div', { id: 'toast-root' });
      document.body.appendChild(toastRoot);
    }
    return toastRoot;
  }

  var toastCount = 0;
  function toast(msg, opts) {
    opts = opts || {};
    var root = ensureToastRoot();
    var t = U.el('div', { class: 'toast' + (opts.error ? ' toast-error' : '') + (opts.action ? ' toast-action' : '') }, [
      U.el('span', { class: 'toast-msg', text: msg })
    ]);
    if (opts.action) {
      t.appendChild(U.el('button', {
        class: 'toast-btn', text: opts.action.label,
        onclick: function () { opts.action.onClick(); dismiss(); }
      }));
    }
    root.appendChild(t);
    var id = ++toastCount;
    var life = opts.duration || (opts.error ? 6000 : 3200);
    var timer = setTimeout(dismiss, life);
    function dismiss() {
      clearTimeout(timer);
      if (!t.parentNode) return;
      t.classList.add('toast-out');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 240);
    }
    /* cap visible toasts */
    while (root.children.length > 4) root.removeChild(root.firstChild);
    return { dismiss: dismiss };
  }

  /* ---------- modal ---------- */
  var modalStack = [];

  function openModal(opts) {
    opts = opts || {};
    var overlay = U.el('div', { class: 'modal-overlay' });
    var box = U.el('div', { class: 'modal' + (opts.wide ? ' modal-wide' : '') + (opts.large ? ' modal-large' : ''), role: 'dialog', 'aria-modal': 'true' });
    var titleId = U.uid('modal-title');

    var titleBar = U.el('div', { class: 'modal-title' }, [
      U.el('span', { text: opts.title || '' , id: titleId })
    ]);
    var closeBtn = U.el('button', { class: 'modal-x', 'aria-label': 'Close', text: '×' });
    titleBar.appendChild(closeBtn);
    box.appendChild(titleBar);

    var body = U.el('div', { class: 'modal-body' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    box.appendChild(body);

    var footer = null;
    if (opts.buttons && opts.buttons.length) {
      footer = U.el('div', { class: 'modal-footer' });
      opts.buttons.forEach(function (b) {
        var btn = U.el('button', {
          class: 'btn' + (b.primary ? ' btn-primary' : '') + (b.danger ? ' btn-danger' : ''),
          text: b.label
        });
        btn.addEventListener('click', function () {
          var r = b.onClick ? b.onClick(api) : undefined;
          if (r !== false) api.close();
        });
        footer.appendChild(btn);
      });
      box.appendChild(footer);
    }

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    var prevFocus = document.activeElement;
    var api = {
      el: box,
      body: body,
      overlay: overlay,
      close: function () {
        var idx = modalStack.indexOf(entry);
        if (idx >= 0) modalStack.splice(idx, 1);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (opts.onClose) opts.onClose();
        if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
        document.removeEventListener('keydown', onKey, true);
        AA.bus.emit('modal:closed');
      }
    };
    var entry = { api: api, opts: opts };
    modalStack.push(entry);

    function onKey(e) {
      if (modalStack[modalStack.length - 1] !== entry) return;
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); api.close(); }
      if (e.key === 'Enter' && opts.onEnter && !U.isTypingTarget(e.target)) {
        e.preventDefault();
        var r = opts.onEnter(api);
        if (r !== false) api.close();
      }
    }
    document.addEventListener('keydown', onKey, true);

    closeBtn.addEventListener('click', api.close);
    if (opts.dismissable !== false) {
      overlay.addEventListener('pointerdown', function (e) {
        if (e.target === overlay) api.close();
      });
    }
    setTimeout(function () {
      var focusEl = box.querySelector('[autofocus], input, textarea, select, button');
      if (focusEl) { try { focusEl.focus(); } catch (e) { /* ignore */ } }
    }, 30);

    AA.bus.emit('modal:opened', entry);
    return api;
  }

  function confirmDialog(message, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var done = false;
      var m = openModal({
        title: opts.title || 'Confirm',
        body: U.el('div', { class: 'confirm-body' }, [
          U.el('p', { text: message })
        ]),
        buttons: [
          { label: opts.cancelLabel || 'Cancel', onClick: function () { done = true; resolve(false); } },
          { label: opts.okLabel || 'OK', primary: !opts.danger, danger: opts.danger, onClick: function () { done = true; resolve(true); } }
        ],
        onClose: function () { if (!done) resolve(false); },
        onEnter: function () { done = true; resolve(true); }
      });
    });
  }

  function promptDialog(label, value, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var done = false;
      var input = U.el('input', { type: 'text', class: 'input', value: value || '', autofocus: true });
      if (opts.placeholder) input.placeholder = opts.placeholder;
      var m = openModal({
        title: opts.title || 'Input',
        body: U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: label }),
          input
        ]),
        buttons: [
          { label: 'Cancel', onClick: function () { done = true; resolve(null); } },
          { label: 'OK', primary: true, onClick: function () { done = true; resolve(input.value); }, }
        ],
        onClose: function () { if (!done) resolve(null); },
        onEnter: function () { done = true; resolve(input.value); }
      });
      setTimeout(function () { input.focus(); input.select(); }, 40);
    });
  }

  /* Confirm that honours the "confirm destructive actions" preference:
     runs fn immediately when confirmation is disabled. */
  function confirmDestructive(message, fn, opts) {
    var settings = (AA.state && AA.state.settings) || {};
    if (settings.confirmDestructive === false) { fn(); return Promise.resolve(true); }
    return confirmDialog(message, Object.assign({ danger: true, okLabel: 'Continue' }, opts || {}))
      .then(function (ok) { if (ok) fn(); return ok; });
  }

  AA.ui = AA.ui || {};
  AA.ui.toast = toast;
  AA.ui.openModal = openModal;
  AA.ui.confirm = confirmDialog;
  AA.ui.prompt = promptDialog;
  AA.ui.confirmDestructive = confirmDestructive;
})(window.AA);
