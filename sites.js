// Upraví stránku podľa zmien od správcu (admin.html): skryje odstránené a doplní pridané projekty.
(function () {
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 1 0-20"/></svg>';
  var COLOR = '--icon-color: #7c3aed; --icon-bg: #f5f3ff;';

  // Texty od správcu sa vkladajú cez textContent, nikdy ako HTML.
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function icon() {
    var node = el('div', 'card-icon');
    node.style.cssText = COLOR;
    node.innerHTML = ICON;
    return node;
  }

  function link(node, url) {
    node.href = url;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  }

  function card(site) {
    var a = link(el('a', 'card'), site.url);
    var body = el('div', 'card-body');
    body.append(el('h3', 'card-title', site.name), el('p', 'card-desc', site.desc));
    var footer = el('div', 'card-footer');
    footer.append(el('span', 'card-link', 'Otvoriť projekt ↗'));
    a.append(icon(), body, footer);
    return a;
  }

  function detail(site) {
    var article = el('article', 'detail');
    article.style.cssText = COLOR;
    var body = el('div');
    var links = el('div', 'detail-links');
    links.append(link(el('a', 'card-link', 'Otvoriť projekt →'), site.url));
    body.append(el('h3', '', site.name), el('p', '', site.desc), links);
    article.append(icon(), body);
    return article;
  }

  fetch('/api/sites')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var grid = document.querySelector('.cards-grid');
      var list = document.querySelector('.detail-list');

      document.querySelectorAll('.cards-grid .card, .detail-list .detail').forEach(function (item) {
        var title = item.querySelector('h3');
        if (title && data.hidden.indexOf(title.textContent.trim()) !== -1) item.remove();
      });

      data.added.forEach(function (site) {
        if (grid) {
          var node = card(site);
          grid.append(node);
          if (window.bindTilt) window.bindTilt(node);
        }
        if (list) list.append(detail(site));
      });

      var count = document.getElementById('project-count');
      if (count) count.textContent = document.querySelectorAll('.cards-grid .card').length;
    })
    .catch(function () { /* bez API ostane pôvodný obsah stránky */ });
})();
