// Upraví stránku podľa zmien od správcu (admin.html): skryje, upraví a doplní projekty
// a ku každému pridá farebnú guličku so stavom.
(function () {
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 1 0-20"/></svg>';
  var LABELS = { active: 'Aktívny', soon: 'Pripravuje sa', inactive: 'Neaktívny' };
  var ITEMS = '.cards-grid .card, .detail-list .detail';

  // Texty od správcu sa vkladajú cez textContent, nikdy ako HTML.
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function link(node, url) {
    node.href = url;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  }

  function setLook(item, site) {
    var box = item.querySelector('.card-icon');
    if (site.color) {
      [item, box].forEach(function (n) {
        n.style.setProperty('--icon-color', site.color);
        n.style.setProperty('--icon-bg', site.color + '22');
      });
    }
    if (site.icon) box.replaceChildren(el('span', 'card-symbol', site.icon));
  }

  function setStatus(item, status) {
    if (!LABELS[status]) status = 'active';
    var dot = el('span', 'status-dot status-' + status);
    dot.title = LABELS[status];
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', 'Stav: ' + LABELS[status]);
    if (item.classList.contains('card')) item.append(dot);
    else item.querySelector('h3').prepend(dot);

    if (status === 'inactive') {
      item.classList.add('is-inactive');
      var links = Array.from(item.querySelectorAll('a'));
      if (item.tagName === 'A') links.push(item);
      links.forEach(function (a) {
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
      });
    }
  }

  function blank(isCard) {
    var item = el(isCard ? 'a' : 'article', isCard ? 'card' : 'detail');
    var box = el('div', 'card-icon');
    box.innerHTML = ICON;
    var body = el('div', isCard ? 'card-body' : '');
    item.append(box, body);
    return item;
  }

  function card(site) {
    var a = link(blank(true), site.url);
    a.querySelector('.card-body').append(el('h3', 'card-title', site.name), el('p', 'card-desc', site.desc));
    var footer = el('div', 'card-footer');
    footer.append(el('span', 'card-link', 'Otvoriť projekt ↗'));
    a.append(footer);
    return a;
  }

  function detail(site) {
    var article = blank(false);
    var links = el('div', 'detail-links');
    links.append(link(el('a', 'card-link', 'Otvoriť projekt →'), site.url));
    article.lastChild.append(el('h3', '', site.name), el('p', '', site.desc), links);
    return article;
  }

  // Nahraná HTML stránka dostane dve voľby: otvoriť alebo stiahnuť. Vráti (prípadne nový) prvok.
  function fileActions(item, url) {
    if (!/^\/p\//.test(url || '')) return item;
    var open = link(el('a', 'card-link', 'Otvoriť ↗'), url);
    var save = el('a', 'card-link', 'Stiahnuť ↓');
    save.href = url + '?download';

    if (item.tagName !== 'A') {
      var first = item.querySelector('a.card-link');
      if (first) first.replaceWith(open, save);
      return item;
    }
    // Karta, ktorá je celá odkazom, nemôže obsahovať ďalšie odkazy.
    var box = el('div', item.className);
    box.style.cssText = item.style.cssText;
    Object.assign(box.dataset, item.dataset);
    box.append.apply(box, item.childNodes);
    var footer = box.querySelector('.card-footer');
    footer.classList.add('card-footer-split');
    footer.replaceChildren(open, save);
    if (item.parentNode) item.replaceWith(box);
    return box;
  }

  // Zmeny pôvodnej stránky z HTML. Dlhý popis v „O mne“ ostáva pôvodný.
  function edit(item, changes) {
    if (changes.name) item.querySelector('h3').textContent = changes.name;
    var desc = item.querySelector('.card-desc');
    if (changes.desc && desc) desc.textContent = changes.desc;
    if (changes.url) {
      var a = item.tagName === 'A' ? item : item.querySelector('a.card-link');
      if (a) a.href = changes.url;
    }
    setLook(item, changes);
  }

  function apply(data) {
    var grid = document.querySelector('.cards-grid');
    var list = document.querySelector('.detail-list');
    var edits = data.edits || {};

    document.querySelectorAll(ITEMS).forEach(function (item) {
      var name = item.querySelector('h3').textContent.trim();
      if (data.hidden.indexOf(name) !== -1) return item.remove();
      var changes = edits[name] || {};
      edit(item, changes);
      item = fileActions(item, changes.url);
      setStatus(item, changes.status || item.dataset.status);
    });

    data.added.forEach(function (site) {
      [[grid, card], [list, detail]].forEach(function (pair) {
        if (!pair[0]) return;
        var item = pair[1](site);
        item.style.cssText = '--icon-color: #7c3aed; --icon-bg: #f5f3ff;';
        setLook(item, site);
        item = fileActions(item, site.url);
        pair[0].append(item);
        setStatus(item, site.status);
        if (item.tagName === 'A' && window.bindTilt) window.bindTilt(item);
      });
    });

    var count = document.getElementById('project-count');
    if (count) count.textContent = document.querySelectorAll('.cards-grid .card').length;
  }

  fetch('/api/sites')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    // Bez API ostane pôvodný obsah stránky, len s predvolenými stavmi.
    .catch(function () { return { added: [], hidden: [], edits: {} }; })
    .then(apply);
})();
