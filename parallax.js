// Parallax, krajina v pozadí, karty a kontaktný formulár – spoločné pre index.html a o-mne.html.
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Hory (generované, vždy rovnaké) ---------- */
  function random(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }
  // Kreslí sa v pixeloch na presnú veľkosť vrstvy, takže sa vrcholy nikdy neorežú
  function ridge(seed, width, height) {
    var rnd = random(seed * 977 + 13);
    // [základňa, amplitúda (podiel výšky), rozostup vrcholov, výška smrekov]
    var cfg = { 1: [.4, .34, 120, 0], 2: [.45, .32, 100, 0], 3: [.52, .2, 70, 46], 4: [.62, .1, 55, 62], 5: [.4, .32, 130, 0], 6: [.5, .22, 80, 42] }[seed];
    var base = cfg[0] * height, amp = cfg[1] * height, step = cfg[2], pts = [];
    for (var i = 0; i * step <= width + 80 + step; i++) {
      pts.push([i * step - 40, base + (i % 2 ? -amp * (.25 + rnd() * .75) : amp * (rnd() * .45))]);
    }
    var d = 'M-40 ' + height + ' L' + pts[0][0] + ' ' + pts[0][1].toFixed(1);
    for (var k = 1; k < pts.length; k++) {
      var p = pts[k - 1], q = pts[k];
      for (var s = 1; s <= 4; s++) {
        var t = s / 4, jag = s < 4 ? (rnd() - .5) * 12 : 0;
        d += ' L' + (p[0] + (q[0] - p[0]) * t).toFixed(1) + ' ' + (p[1] + (q[1] - p[1]) * t + jag).toFixed(1);
      }
    }
    d += ' L' + pts[pts.length - 1][0] + ' ' + height + ' Z';
    // Predné vrstvy majú smreky
    if (cfg[3]) {
      var tall = Math.min(cfg[3], height * .3);
      for (var x = -20; x < width + 20; x += 10 + rnd() * 24) {
        var j = Math.floor((x + 40) / step), f = (x - pts[j][0]) / step;
        var y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f + 12;
        var h = tall * (.45 + rnd() * .55), w = h * .28;
        d += ' M' + (x - w).toFixed(1) + ' ' + y.toFixed(1) + ' L' + x.toFixed(1) + ' ' + (y - h).toFixed(1) + ' L' + (x + w).toFixed(1) + ' ' + y.toFixed(1) + ' Z';
      }
    }
    return d;
  }
  function drawRidges() {
    $$('[data-ridge]').forEach(function (el) {
      var box = getComputedStyle(el), w = parseFloat(box.width), h = parseFloat(box.height);
      el.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      el.innerHTML = '<path d="' + ridge(+el.getAttribute('data-ridge'), w, h) + '"/>';
    });
  }

  /* ---------- Hviezdy ---------- */
  var canvas = $('#stars');
  function drawStars() {
    var dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var g = canvas.getContext('2d'), rnd = random(4242);
    g.scale(dpr, dpr);
    for (var i = 0, n = Math.round(w * h / 4200); i < n; i++) {
      g.globalAlpha = .25 + rnd() * .75;
      g.fillStyle = rnd() > .88 ? '#c4b5fd' : '#fff';
      g.beginPath();
      g.arc(rnd() * w, rnd() * h * .72, rnd() > .96 ? 1.8 : .4 + rnd() * .8, 0, Math.PI * 2);
      g.fill();
    }
  }

  /* ---------- Parallax ---------- */
  var header = $('#header'), progress = $('#progress'), heroContent = $('#hero-content');
  var grid = $('#grid'), cells = [];
  var scenes = $$('[data-scene]').map(function (el) {
    return { el: el, items: $$('[data-depth], [data-x]', el) };
  });
  var heroLayers = $$('.hero [data-speed]');
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var queued = false;

  function frame() {
    queued = false;
    var y = window.scrollY, vh = innerHeight, vw = innerWidth;
    var max = root.scrollHeight - vh;
    header.classList.toggle('solid', y > 20);
    progress.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
    if (reduce) return;

    mouse.x += (mouse.tx - mouse.x) * .08;
    mouse.y += (mouse.ty - mouse.y) * .08;
    var strength = vw < 640 ? .7 : 1;

    // Najprv merania, potom zápisy
    var rects = scenes.map(function (s) { return s.el.getBoundingClientRect(); });
    var gridRect = grid && grid.getBoundingClientRect();

    if (rects[0].bottom > 0) {
      heroLayers.forEach(function (el) {
        var m = +el.getAttribute('data-mouse') || 0;
        var scale = m && el.classList.contains('range');
        if (scale) el.style.transformOrigin = '50% 100%';
        el.style.transform = 'translate3d(' + (mouse.x * m).toFixed(1) + 'px,' +
          (y * +el.getAttribute('data-speed') * strength + Math.max(0, mouse.y * m * .4)).toFixed(1) + 'px,0)' +
          (scale ? ' scale(1.07)' : '');
      });
      heroContent.style.transform = 'translate3d(' + (mouse.x * -6).toFixed(1) + 'px,' + (y * .38).toFixed(1) + 'px,0)';
      heroContent.style.opacity = Math.max(0, 1 - y / (vh * .65));
      heroContent.style.visibility = y > vh * .65 ? 'hidden' : '';
    }

    scenes.forEach(function (s, i) {
      var r = rects[i];
      if (r.bottom < -200 || r.top > vh + 200) return;
      // Pri vysokých sekciách by posun bez obmedzenia utiekol mimo
      var near = Math.max(-vh, Math.min(vh, r.top + r.height / 2 - vh / 2));
      s.items.forEach(function (el) {
        if (el.hasAttribute('data-x')) {
          var speed = +el.getAttribute('data-x');
          var base = speed > 0 ? -vw * .6 : 0;
          // Posun nesmie byť väčší než samotný nápis (dlhé zoznamy)
          var move = Math.max(-el.offsetWidth * .5, Math.min(el.offsetWidth * .5, (vh - r.top) * speed));
          el.style.transform = 'translate3d(' + (base + move).toFixed(1) + 'px,0,0)';
        } else {
          var depth = +el.getAttribute('data-depth');
          var spin = +el.getAttribute('data-spin') || 0;
          var shift = el.classList.contains('range') ? Math.max(0, -near * depth) : -near * depth * strength;
          el.style.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0)' + (spin ? ' rotate(' + (y * spin).toFixed(1) + 'deg)' : '');
        }
      });
    });

    // Stĺpce kariet sa hýbu rôznou rýchlosťou (len pri 2+ stĺpcoch)
    if (grid) {
      var cols = vw > 980 ? 3 : vw > 640 ? 2 : 1;
      var p = Math.max(-1, Math.min(1, (gridRect.top + gridRect.height / 2 - vh / 2) / ((gridRect.height + vh) / 2)));
      var factor = cols === 3 ? [20, 130, 55] : [10, 80];
      cells.forEach(function (cell, i) {
        cell.style.transform = cols === 1 ? '' : 'translate3d(0,' + (p * factor[i % cols]).toFixed(1) + 'px,0)';
        var cr = cell.getBoundingClientRect();
        if (cr.bottom > 0 && cr.top < vh) cell.style.setProperty('--wy', ((cr.top - vh / 2) * -.09).toFixed(1) + 'px');
      });
    }

    if (Math.abs(mouse.tx - mouse.x) > .002 || Math.abs(mouse.ty - mouse.y) > .002) queue();
  }
  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }

  /* ---------- Objavovanie a počítadlá ---------- */
  function count(el) {
    if (reduce) return;
    var start = null;
    el.dataset.running = '1';
    requestAnimationFrame(function step(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / 1200);
      // Cieľ sa číta priebežne, admin ho môže medzitým zmeniť
      el.textContent = Math.round(el.dataset.value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
      else delete el.dataset.running;
    });
  }
  $$('[data-count]').forEach(function (el) { el.dataset.value = el.textContent; });

  var io = 'IntersectionObserver' in window && new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      $$('[data-count]', en.target).forEach(count);
      io.unobserve(en.target);
    });
    // threshold 0: aj veľmi vysoký blok sa musí zobraziť
  }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });

  /* ---------- Karty ---------- */
  function setupCard(card) {
    card.dataset.ready = '1';
    var icon = card.querySelector('.card-icon svg');
    if (icon) {
      var mark = icon.cloneNode(true);
      mark.setAttribute('class', 'watermark');
      card.prepend(mark);
    }
    if (reduce || !fine) return;
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.style.setProperty('--ry', ((x - .5) * 8).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((.5 - y) * 6).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', function () {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  }

  // Volá sa aj zo sites.js po pridaní alebo skrytí projektov
  function refresh() {
    cells = $$('.cell');
    $$('.card').forEach(function (card) { if (!card.dataset.ready) setupCard(card); });
    $$('.reveal:not(.in)').forEach(function (el) {
      if (io) io.observe(el); else el.classList.add('in');
    });
    if ($('#n-all')) {
      var totals = {
        'n-all': $$('.cards-grid .card').length,
        'n-active': $$('.cards-grid .card > .status-active').length,
        'n-soon': $$('.cards-grid .card > .status-soon').length
      };
      // Kým sites.js nedoplní stavy, ostávajú čísla z HTML
      if ($('.cards-grid .card > .status-dot')) {
        Object.keys(totals).forEach(function (id) {
          var el = document.getElementById(id);
          el.dataset.value = totals[id];
          if (!el.dataset.running) el.textContent = totals[id];
        });
      }
    }
    queue();
  }
  window.portalRefresh = refresh;

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.more');
    if (!btn) return;
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', open);
    document.getElementById(btn.getAttribute('aria-controls')).classList.toggle('open', open);
    btn.querySelector('span').textContent = open ? '▴' : '▾';
  });

  // Odkaz „Návod na inštaláciu“ z O mne rovno otvorí návod
  function openFromHash() {
    var btn = location.hash === '#jutube' && $('#jutube .more[aria-expanded="false"]');
    if (btn) btn.click();
  }

  /* ---------- Spustenie ---------- */
  addEventListener('scroll', queue, { passive: true });
  var lastWidth = 0;
  function resize() {
    // Lišta mobilného prehliadača mení len výšku – krajinu netreba kresliť znova
    if (innerWidth !== lastWidth) { lastWidth = innerWidth; drawStars(); drawRidges(); }
    queue();
  }
  addEventListener('resize', resize);

  if (!reduce && fine) {
    addEventListener('pointermove', function (e) {
      mouse.tx = e.clientX / innerWidth * 2 - 1;
      mouse.ty = e.clientY / innerHeight * 2 - 1;
      queue();
    }, { passive: true });
  }

  /* ---------- Kontaktný formulár ---------- */
  var form = $('#contact-form'), status = $('#status');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    status.className = 'status';
    if (!form.checkValidity()) {
      status.textContent = 'Vyplňte prosím všetky polia správne.';
      status.classList.add('err');
      return;
    }
    var btn = form.querySelector('button');
    btn.disabled = true;
    status.textContent = 'Odosielam…';
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.success) throw new Error(d.message);
        form.reset();
        status.textContent = 'Ďakujem, správa bola odoslaná.';
        status.classList.add('ok');
      })
      .catch(function () {
        status.textContent = 'Odoslanie sa nepodarilo. Skúste to prosím neskôr.';
        status.classList.add('err');
      })
      .then(function () { btn.disabled = false; });
  });

  resize();
  refresh();
  openFromHash();
})();
