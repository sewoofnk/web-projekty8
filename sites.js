// Upraví stránku podľa zmien od správcu (admin.html): skryje, upraví a doplní projekty
// a ku každému pridá farebnú guličku so stavom.
(function () {
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 1 0-20"/></svg>';
  var LABELS = { active: 'Aktívny', soon: 'Pripravuje sa', inactive: 'Neaktívny' };
  var ITEMS = '.cards-grid .card, .detail-list .detail';

  // Štítok a popis pre projekty pridané cez admin. Popis vyplnený v admine má vždy prednosť.
  var EXTRA = {
    'Tvorba WEBu': ['Nástroj', 'Stavebnica webov z blokov s náhľadom a stiahnutím HTML a CSS.'],
    'Orbita': ['Hra', 'Denná hra so zadaniami – čím zriedkavejšia odpoveď, tým hlbší ponor.'],
    'Hernička': ['Hry pre deti', 'Mini hry pre najmenších.'],
    'Dobrodruzstvo': ['Hra', 'Python dobrodružstvo: skákacia hra po lietajúcich ostrovoch s mincami a levelmi.'],
    'SLOVOhra': ['Logická hra', 'Hlavolam, v ktorom sa pravidlá skladajú zo slov a dajú sa meniť. Dôjdi k vlajke alebo si vytvor vlastný level.'],
    'Môj Obchod': ['Hra', 'Otvor si vlastný obchod: dopĺňaj regály, riaď tím, ceny a akcie a plň úlohy.'],
    'Monument': ['Hlavolam', 'Optické ilúzie: otáčaj a posúvaj stavbu, až kým sa cesta spojí.'],
    'HEX-PULSE DEMO': ['Ukážka', 'Vyskúšaj trezor HEX-Pulse s vymyslenými dátami – bez registrácie.'],
    'Spiš-Drive': ['Hra', 'Jazda autom po Spišských Vlachoch a Krompachoch v 3D, na počítači aj mobile.'],
    'Mesto-3D': ['3D nástroj', 'Vyber miesto na mape, vytvor 3D model mesta a ulož ho ako GLB, OBJ alebo STL.']
  };

  // Screenshoty ku kartám hlavnej stránky (priečinok shots). Obrázok nahraný v admine má prednosť.
  var SHOTS = {
    'FlightRadar': 'flightradar',
    '8šport': '8sport',
    'Betstats': 'betstats',
    'Hex\u2011Pulse': 'hex-pulse',
    'Filmy': 'filmy',
    'FinStats': 'finstats',
    'Jutube': 'jutube',
    'Ignition Plane': 'ignition',
    'Cloudy': 'cloudy',
    'Tvorba WEBu': 'tvorba-webu',
    'Orbita': 'orbita',
    'Hernička': 'hernicka',
    'Dobrodruzstvo': 'dobrodruzstvo',
    'SLOVOhra': 'slovohra',
    'Môj Obchod': 'obchod',
    'Monument': 'monument',
    'HEX-PULSE DEMO': 'hex-pulse-demo',
    'Spiš-Drive': 'spis-drive',
    'Mesto-3D': 'mesto-3d'
  };
  function shotFor(item, name) {
    return item.classList.contains('card') && SHOTS[name] ? '/shots/' + SHOTS[name] + '.jpg' : '';
  }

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
    if (site.color) item.style.setProperty('--icon-color', site.color);
    if (site.icon) {
      box.replaceChildren(el('span', 'card-symbol', site.icon));
      var mark = item.querySelector('.watermark');
      if (mark) mark.remove();
    }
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
      item.querySelectorAll('a').forEach(function (a) {
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
      });
    }
  }

  function about(site) {
    var extra = EXTRA[site.name] || [];
    var isFile = /^\/p\//.test(site.url);
    return {
      tag: extra[0] || (isFile ? 'Mini projekt' : 'Web'),
      desc: site.desc || extra[1] || (isFile ? 'Interaktívna stránka – otvor ju a vyskúšaj.' : 'Webový projekt – otvor ho a vyskúšaj.')
    };
  }

  // Obrázok ukážky sa na karte ukáže po prejdení myšou (na mobile po ťuknutí)
  function addShot(item, url) {
    if (!/^\/(img|shots)\//.test(url || '')) return;
    var img = el('img', 'card-shot');
    img.src = url;
    img.alt = '';
    img.loading = 'lazy';
    item.classList.add('has-shot');
    item.prepend(img);
  }

  function iconBox() {
    var box = el('div', 'card-icon');
    box.innerHTML = ICON;
    return box;
  }

  function card(site) {
    var info = about(site);
    var article = el('article', 'glass card');
    var footer = el('div', 'links card-footer');
    footer.append(link(el('a', 'link card-link', 'Otvoriť ↗'), site.url));
    article.append(iconBox(), el('span', 'tag', info.tag), el('h3', 'card-title', site.name), el('p', 'card-desc', info.desc), footer);

    var cell = el('div', 'cell');
    var reveal = el('div', 'reveal');
    reveal.append(article);
    cell.append(reveal);
    return { outer: cell, item: article };
  }

  function detail(site) {
    var info = about(site);
    var article = el('article', 'glass detail reveal');
    var body = el('div');
    var links = el('div', 'detail-links');
    links.append(link(el('a', 'link card-link', 'Otvoriť projekt →'), site.url));
    body.append(el('h3', '', site.name), el('span', 'detail-tag', info.tag), el('p', '', info.desc), links);
    article.append(iconBox(), body);
    return { outer: article, item: article };
  }

  // Zmeny pôvodnej stránky z HTML. Dlhý popis v „O mne“ ostáva pôvodný.
  function edit(item, changes) {
    if (changes.name) item.querySelector('h3').textContent = changes.name;
    var desc = item.querySelector('.card-desc');
    if (changes.desc && desc) desc.textContent = changes.desc;
    if (changes.url) {
      var a = item.querySelector('a.card-link');
      if (a) a.href = changes.url;
    }
    setLook(item, changes);
    addShot(item, changes.image || shotFor(item, item.dataset.key));
  }

  // Zoradí karty podľa poradia z adminu. Čo v ňom nie je, ostane na konci v pôvodnom poradí.
  function sort(box, order) {
    if (!box || !order || !order.length) return;
    var place = function (node) {
      var i = order.indexOf((node.querySelector('[data-key]') || node).dataset.key);
      return i === -1 ? order.length : i;
    };
    Array.from(box.children)
      .sort(function (a, b) { return place(a) - place(b); })
      .forEach(function (node) { box.append(node); });
  }

  // Panel vo výbere projektov sleduje zmeny z adminu: skrytý či neaktívny projekt z výberu zmizne.
  function showcase(name, hidden, changes, status) {
    var panel = document.querySelector('.show[data-project="' + name + '"]');
    if (!panel) return;
    if (hidden || status === 'inactive') return panel.remove();
    if (changes.url) panel.querySelector('a').href = changes.url;
    if (changes.name) panel.querySelector('b').textContent = changes.name;
    if (changes.color) panel.style.setProperty('--c', changes.color);
  }

  // iOS ukáže :hover po ťuknutí, len ak stránka počúva dotyky
  document.addEventListener('touchstart', function () {}, { passive: true });

  // Veľké panely podľa výberu z adminu: existujúce si nechajú kresbu, ostatné sa vytvoria z karty
  function pick(data) {
    var track = document.querySelector('.show-track');
    if (!track) return;
    var cards = {};
    document.querySelectorAll('.cards-grid .card').forEach(function (card) { cards[card.dataset.key] = card; });
    var panels = {};
    track.querySelectorAll('.show').forEach(function (panel) { panels[panel.dataset.key] = panel; });
    var keys = data.featured || Object.keys(panels).concat('Betstats');

    Object.keys(panels).forEach(function (key) {
      if (keys.indexOf(key) === -1) panels[key].remove();
    });
    keys.forEach(function (key) {
      var card = cards[key];
      // skrytý alebo neaktívny projekt vo výbere nie je
      var source = card && card.querySelector('a.card-link[href]');
      if (!source) return;
      var shot = card.querySelector('.card-shot');
      var panel = panels[key];
      if (!panel) {
        panel = el('article', 'show');
        panel.dataset.key = key;
        panel.style.setProperty('--c', card.style.getPropertyValue('--icon-color') || '#7c3aed');
        var art = el('div', 'art art-icon');
        var icon = card.querySelector('.card-icon').firstElementChild;
        if (icon) art.append(icon.cloneNode(true));
        var text = el('div', 'show-text');
        var tag = el('span', 'tag', card.querySelector('.tag').textContent + ' · ');
        tag.append(el('b', '', card.querySelector('h3').textContent));
        text.append(tag, el('h3', '', card.querySelector('h3').textContent),
          el('p', '', card.querySelector('.card-desc').textContent), link(el('a', 'btn primary', 'Otvoriť ↗'), source.href));
        panel.append(art, text);
        track.append(panel);
      }
      if (shot) {
        var img = el('img', 'art art-shot');
        img.src = shot.getAttribute('src');
        img.alt = '';
        panel.classList.add('has-shot');
        panel.querySelector('.art').after(img);
      }
    });
  }

  function apply(data) {
    var grid = document.querySelector('.cards-grid');
    var list = document.querySelector('.detail-list');
    var edits = data.edits || {};

    document.querySelectorAll(ITEMS).forEach(function (item) {
      var name = item.querySelector('h3').textContent.trim();
      item.dataset.key = name;
      var changes = edits[name] || {};
      var hidden = data.hidden.indexOf(name) !== -1;
      showcase(name, hidden, changes, changes.status || item.dataset.status);
      if (hidden) return (item.closest('.cell') || item).remove();
      edit(item, changes);
      setStatus(item, changes.status || item.dataset.status);
    });

    data.added.forEach(function (site) {
      [[grid, card], [list, detail]].forEach(function (pair) {
        if (!pair[0]) return;
        var made = pair[1](site);
        made.item.dataset.key = site.id;
        made.item.style.setProperty('--icon-color', '#7c3aed');
        setLook(made.item, site);
        addShot(made.item, site.image || shotFor(made.item, site.name));
        pair[0].append(made.outer);
        setStatus(made.item, site.status);
      });
    });

    pick(data);
    sort(grid, data.order);
    sort(list, data.order);
    sort(document.querySelector('.show-track'), data.order);
    var picks = document.querySelector('.showcase');
    if (picks && !picks.querySelector('.show')) picks.remove();

    if (window.portalRefresh) window.portalRefresh();
  }

  /* Anonymné počítadlo: jedna návšteva za reláciu a otvorenia projektov */
  function hit(name) {
    if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([JSON.stringify({ name: name })], { type: 'application/json' }));
  }
  try {
    if (!sessionStorage.getItem('counted')) {
      sessionStorage.setItem('counted', '1');
      hit('');
    }
  } catch (e) {}
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a.card-link[href], .show a[href]');
    if (!a) return;
    var box = a.closest('.card, .detail, .show');
    var title = box && box.querySelector(box.classList.contains('show') ? 'b' : 'h3');
    if (title) hit(title.textContent.trim());
  });

  fetch('/api/sites')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    // Bez API ostane pôvodný obsah stránky, len s predvolenými stavmi.
    .catch(function () { return { added: [], hidden: [], edits: {} }; })
    .then(apply);
})();
