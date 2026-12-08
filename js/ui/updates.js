/* Ascii-arti — update log / changelog */
(function (AA) {
  'use strict';
  var U = AA.util;

  var UPDATES = (window.AA_CHANGELOG && window.AA_CHANGELOG.entries) || [];
  var VERSION = (window.AA_CHANGELOG && window.AA_CHANGELOG.version) || '1.4.0';
  AA.VERSION = VERSION;

  function updatesDialog() {
    var root = U.el('div', {});
    UPDATES.forEach(function (u) {
      var entry = U.el('div', { class: 'changelog-entry' });
      var head = U.el('div', {}, [
        U.el('span', { class: 'changelog-ver', text: 'v' + u.version }),
        u.tag === 'current' ? U.el('span', { class: 'changelog-tag new', text: 'Latest' })
          : (u.tag === 'initial' ? U.el('span', { class: 'changelog-tag', text: 'Initial' }) : null)
      ]);
      entry.appendChild(head);
      entry.appendChild(U.el('div', { class: 'changelog-date', text: u.date }));
      var list = U.el('ul', { class: 'changelog-list' });
      u.items.forEach(function (it) { list.appendChild(U.el('li', { text: it })); });
      entry.appendChild(list);
      root.appendChild(entry);
    });

    AA.ui.openModal({
      title: 'Update log',
      body: root,
      wide: true,
      buttons: [
        { label: 'Close', primary: true }
      ]
    });
  }

  AA.ui.updatesDialog = updatesDialog;
  AA.UPDATES = UPDATES;
})(window.AA);
