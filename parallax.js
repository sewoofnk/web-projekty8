// Animácie riadené skrolovaním, krajina v pozadí, karty a kontaktný formulár – spoločné pre index.html a o-mne.html.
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

  /* ---------- Pomôcky ---------- */
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  // Úsek a–b celkového priebehu prevedený na 0–1
  function part(p, a, b) { return clamp((p - a) / (b - a)); }
  function ease(t) { return t * t * (3 - 2 * t); }

  /* ---------- Prvky ---------- */
  var header = $('#header'), progress = $('#progress'), heroContent = $('#hero-content');
  var intro = $('.intro'), second = $('#hero-second'), hint = $('.scroll-hint');
  var grid = $('#grid'), cells = [], scrubbed = [];
  var statement = $('.statement'), words = [];
  var showcase = $('.showcase'), track = $('.show-track'), stick = $('.show-stick'), showBar = $('.show-bar i'), panels = [], distance = 0;
  var divider = $('.divider');
  var scenes = $$('[data-scene]').map(function (el) {
    return { el: el, items: $$('[data-depth], [data-x]', el) };
  });
  var heroLayers = $$('.hero [data-speed]');
  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  var smooth = window.scrollY;
  var queued = false;

  // Veľký text sa rozdelí na slová, ktoré sa pri skrolovaní postupne rozsvietia
  $$('[data-words]').forEach(function (el) {
    var text = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', text.join(' '));
    el.textContent = '';
    text.forEach(function (w) {
      var span = document.createElement('span');
      span.textContent = w;
      span.setAttribute('aria-hidden', 'true');
      el.append(span, ' ');
      words.push(span);
    });
  });

  /* ---------- Úvod ---------- */
  function hero(y, vh, vw) {
    var pinned = root.classList.contains('pin') && intro;
    var small = vw < 640;
    // p = priebeh pripnutého úvodu, na stránke O mne priebeh obyčajného odskrolovania
    var p = pinned ? clamp(y / Math.max(1, intro.offsetHeight - vh)) : clamp(y / vh);

    heroLayers.forEach(function (el) {
      var m = +el.getAttribute('data-mouse') || 0;
      var speed = +el.getAttribute('data-speed');
      var range = el.classList.contains('range');
      var x = mouse.x * m, dy = Math.max(0, mouse.y * m * .4), scale = range && m ? 1.07 : 1;
      if (pinned) {
        var zoom = +el.getAttribute('data-zoom') || 0;
        // Kamera letí dopredu: bližšie vrstvy sa zväčšujú rýchlejšie a klesajú pod obraz
        scale += ease(p) * zoom * (small ? .7 : 1);
        dy += ease(p) * (+el.getAttribute('data-drop') || 0) * vh;
      } else {
        dy += y * speed;
      }
      if (range) el.style.transformOrigin = '50% 100%';
      el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)' + (scale !== 1 ? ' scale(' + scale.toFixed(4) + ')' : '');
    });

    if (pinned) {
      var out = part(p, .04, .4);
      heroContent.style.transform = 'translate3d(' + (mouse.x * -6).toFixed(1) + 'px,' + (-out * 40).toFixed(1) + 'px,0) scale(' + (1 + ease(out) * (small ? .5 : 1.2)).toFixed(3) + ')';
      heroContent.style.opacity = 1 - out;
      heroContent.style.filter = !small && out > 0 && out < 1 ? 'blur(' + (out * 10).toFixed(1) + 'px)' : '';
      heroContent.style.visibility = out === 1 ? 'hidden' : '';
      var next = ease(part(p, .4, .72));
      second.style.opacity = next * (1 - part(p, .93, 1));
      second.style.transform = 'translate3d(0,' + ((1 - next) * 60 - part(p, .72, 1) * 40).toFixed(1) + 'px,0) scale(' + (.82 + next * .18 + part(p, .72, 1) * .06).toFixed(3) + ')';
      if (hint) hint.style.opacity = 1 - part(p, 0, .1);
    } else {
      heroContent.style.transform = 'translate3d(' + (mouse.x * -6).toFixed(1) + 'px,' + (y * .38).toFixed(1) + 'px,0)';
      heroContent.style.opacity = Math.max(0, 1 - y / (vh * .65));
      heroContent.style.visibility = y > vh * .65 ? 'hidden' : '';
    }
  }

  /* ---------- Hlavná slučka ---------- */
  function frame() {
    queued = false;
    var real = window.scrollY, vh = innerHeight, vw = innerWidth;
    var max = root.scrollHeight - vh;
    header.classList.toggle('solid', real > 20);
    progress.style.transform = 'scaleX(' + (max > 0 ? real / max : 0) + ')';
    if (reduce) return;

    // Hodnoty animácií plynulo dobiehajú skutočné skrolovanie
    smooth += (real - smooth) * .14;
    if (Math.abs(real - smooth) < .4) smooth = real;
    var y = smooth, lag = real - smooth;
    mouse.x += (mouse.tx - mouse.x) * .08;
    mouse.y += (mouse.ty - mouse.y) * .08;
    var strength = vw < 640 ? .7 : 1;
    var pinned = root.classList.contains('pin');

    // Najprv merania, potom zápisy
    var rects = scenes.map(function (s) { return s.el.getBoundingClientRect(); });
    var gridRect = grid && grid.getBoundingClientRect();
    var statementRect = statement && statement.getBoundingClientRect();
    var showRect = showcase && showcase.getBoundingClientRect();
    var dividerRect = divider && divider.getBoundingClientRect();
    var cellRects = cells.map(function (c) { return c.getBoundingClientRect(); });
    var scrubTops = scrubbed.map(function (el) { return el.parentNode.classList.contains('cell') ? null : el.parentNode.getBoundingClientRect().top + el.offsetTop; });

    if (y < (intro ? intro.offsetHeight : vh) + vh) hero(y, vh, vw);

    scenes.forEach(function (s, i) {
      var r = rects[i];
      if (r.bottom < -200 || r.top > vh + 200) return;
      var top = r.top + lag;
      // Pri vysokých sekciách by posun bez obmedzenia utiekol mimo
      var near = Math.max(-vh, Math.min(vh, top + r.height / 2 - vh / 2));
      s.items.forEach(function (el) {
        if (el.hasAttribute('data-x')) {
          var speed = +el.getAttribute('data-x');
          var base = speed > 0 ? -vw * .6 : 0;
          // Posun nesmie byť väčší než samotný nápis (dlhé zoznamy)
          var move = Math.max(-el.offsetWidth * .5, Math.min(el.offsetWidth * .5, (vh - top) * speed));
          el.style.transform = 'translate3d(' + (base + move).toFixed(1) + 'px,0,0)';
        } else {
          var depth = +el.getAttribute('data-depth');
          var spin = +el.getAttribute('data-spin') || 0;
          var shift = el.classList.contains('range') ? Math.max(0, -near * depth) : -near * depth * strength;
          el.style.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0)' + (spin ? ' rotate(' + (y * spin).toFixed(1) + 'deg)' : '');
        }
      });
    });

    // Slová sa rozsvecujú
    if (statementRect && statementRect.bottom > 0 && statementRect.top < vh) {
      var top = statementRect.top + lag;
      var p = pinned
        ? part(-top / Math.max(1, statementRect.height - vh), -.12, .82)
        : part((vh - top) / (vh + statementRect.height), .15, .6);
      words.forEach(function (w, i) {
        w.style.opacity = (.14 + .86 * clamp(p * (words.length + 3) - i)).toFixed(3);
      });
    }

    // Vodorovná výkladná skriňa
    if (showRect && pinned && showRect.bottom > -vh && showRect.top < vh * 2) {
      var sp = clamp(-(showRect.top + lag) / Math.max(1, showRect.height - vh));
      var x = -sp * distance;
      track.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      showBar.style.transform = 'scaleX(' + Math.max(.06, sp) + ')';
      // Pri vstupe sa panely vynoria zdola
      var enter = ease(part(vh - showRect.top - lag, 0, vh * .9));
      stick.style.setProperty('--enter', enter.toFixed(3));
      panels.forEach(function (el) {
        var off = (el.offsetLeft + x + el.offsetWidth / 2 - vw / 2) / vw;
        var away = clamp(Math.abs(off));
        el.style.transform = 'translate3d(0,' + ((1 - enter) * 120).toFixed(1) + 'px,0) scale(' + (1 - away * .12).toFixed(3) + ')';
        el.style.opacity = (1 - away * .45).toFixed(3);
        el.style.setProperty('--shift', (Math.max(-1, Math.min(1, off)) * -70).toFixed(1) + 'px');
      });
    }

    // Predel sa roztiahne zo zaoblenej karty na celú šírku
    if (dividerRect && dividerRect.top < vh && dividerRect.bottom > 0) {
      var d = ease(part(vh - dividerRect.top - lag, 0, vh * .75));
      divider.style.clipPath = d === 1 ? 'none' : 'inset(' + ((1 - d) * 4).toFixed(2) + '% ' + ((1 - d) * 12).toFixed(2) + '% round ' + ((1 - d) * 48).toFixed(1) + 'px)';
    }

    // Karty priplávajú z hĺbky podľa toho, ako ďaleko sú doskrolované
    scrubbed.forEach(function (el, i) {
      var cellIndex = scrubTops[i] === null ? cells.indexOf(el.parentNode) : -1;
      var top = (cellIndex > -1 ? cellRects[cellIndex].top : scrubTops[i]) + lag;
      var e = ease(part(vh - top, 0, vh * .42));
      if (el.dataset.e === e.toFixed(3)) return;
      el.dataset.e = e.toFixed(3);
      el.style.opacity = (.05 + .95 * e).toFixed(3);
      el.style.transform = e === 1 ? 'none' : 'perspective(1100px) translate3d(0,' + ((1 - e) * 90).toFixed(1) + 'px,0) rotateX(' + ((1 - e) * 22).toFixed(2) + 'deg) scale(' + (.86 + .14 * e).toFixed(3) + ')';
    });

    // Stĺpce kariet sa hýbu rôznou rýchlosťou (len pri 2+ stĺpcoch)
    if (grid) {
      var cols = vw > 980 ? 3 : vw > 640 ? 2 : 1;
      var gp = Math.max(-1, Math.min(1, (gridRect.top + lag + gridRect.height / 2 - vh / 2) / ((gridRect.height + vh) / 2)));
      var factor = cols === 3 ? [20, 130, 55] : [10, 80];
      cells.forEach(function (cell, i) {
        cell.style.transform = cols === 1 ? '' : 'translate3d(0,' + (gp * factor[i % cols]).toFixed(1) + 'px,0)';
        var cr = cellRects[i];
        if (cr.bottom > 0 && cr.top < vh) cell.style.setProperty('--wy', ((cr.top - vh / 2) * -.09).toFixed(1) + 'px');
      });
    }

    if (smooth !== real || Math.abs(mouse.tx - mouse.x) > .002 || Math.abs(mouse.ty - mouse.y) > .002) queue();
  }
  function queue() {
    if (!queued) { queued = true; requestAnimationFrame(frame); }
  }

  /* ---------- Rozmery ---------- */
  function layout() {
    root.classList.toggle('pin', !reduce && innerHeight >= 560);
    if (showcase) {
      panels = $$('.show', track);
      showcase.style.height = '';
      track.style.transform = '';
      panels.forEach(function (el) { el.style.transform = el.style.opacity = ''; });
      if (root.classList.contains('pin')) {
        distance = Math.max(0, track.offsetWidth - stick.clientWidth);
        showcase.style.height = (innerHeight + distance) + 'px';
      }
    }
    scrubbed.forEach(function (el) { delete el.dataset.e; });
    queue();
  }

  // Pri prechode klávesnicou sa stránka doskroluje na zameraný panel
  if (track) track.addEventListener('focusin', function (e) {
    var panel = e.target.closest('.show');
    if (!panel || !root.classList.contains('pin') || !e.target.matches(':focus-visible')) return;
    var x = Math.max(0, Math.min(distance, panel.offsetLeft + panel.offsetWidth / 2 - innerWidth / 2));
    scrollTo({ top: showcase.getBoundingClientRect().top + scrollY + x });
  });

  /* ---------- Objavovanie a počítadlá ---------- */
  function count(el) {
    if (reduce) return;
    var start = null;
    el.dataset.running = '1';
    requestAnimationFrame(function step(t) {
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / 1600);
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
      card.style.setProperty('--ry', ((x - .5) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((.5 - y) * 8).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', function () {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  }

  // Volá sa aj zo sites.js po pridaní, skrytí alebo preusporiadaní projektov
  function refresh() {
    cells = $$('.cell');
    $$('.card').forEach(function (card) { if (!card.dataset.ready) setupCard(card); });
    // Karty a zoznam projektov sa neobjavujú jednorazovo, ale sledujú skrolovanie
    if (!reduce) $$('.cell > .reveal, .detail.reveal').forEach(function (el) {
      el.classList.remove('reveal');
      el.classList.add('scrub');
    });
    scrubbed = $$('.scrub');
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
    layout();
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

  /* ---------- Spustenie ---------- */
  addEventListener('scroll', queue, { passive: true });
  var lastWidth = 0, lastHeight = 0;
  function resize() {
    // Lišta mobilného prehliadača mení výšku len o kúsok – vtedy sa nič neprepočítava
    var wide = innerWidth !== lastWidth;
    if (wide) { lastWidth = innerWidth; drawStars(); drawRidges(); }
    if (wide || Math.abs(innerHeight - lastHeight) > 120) { lastHeight = innerHeight; layout(); }
    queue();
  }
  addEventListener('resize', resize);
  if (document.fonts) document.fonts.ready.then(layout);

  if (!reduce && fine) {
    addEventListener('pointermove', function (e) {
      mouse.tx = e.clientX / innerWidth * 2 - 1;
      mouse.ty = e.clientY / innerHeight * 2 - 1;
      queue();
    }, { passive: true });
  }

  /* ---------- Zákaz kopírovania ---------- */
  // Do polí formulára sa dá písať, označovať aj vkladať ako obvykle.
  var inField = function (e) { return !!(e.target.closest && e.target.closest('input, textarea')); };
  ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(function (name) {
    document.addEventListener(name, function (e) { if (!inField(e)) e.preventDefault(); });
  });
  addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    var key = e.key.toLowerCase();
    // uložiť stránku, zdrojový kód, tlač; mimo polí aj kopírovanie a označenie všetkého
    if ('sup'.indexOf(key) > -1 || (!inField(e) && 'cxa'.indexOf(key) > -1)) e.preventDefault();
  });

  /* ---------- Kontaktný formulár ---------- */
  var opened = Date.now();
  var form = $('#contact-form'), status = $('#status');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    status.className = 'status';
    if (!form.checkValidity()) {
      status.textContent = 'Vyplňte prosím všetky polia správne.';
      status.classList.add('err');
      return;
    }
    // Človek formulár nevyplní za pár sekúnd, bot áno
    if (Date.now() - opened < 4000) {
      status.textContent = 'Skontrolujte údaje a odošlite ešte raz.';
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
})();
