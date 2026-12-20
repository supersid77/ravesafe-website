// Audio players: play/pause button, progress bar and time
(function () {
  function fmt(s) {
    if (!isFinite(s)) return '0:00';
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  document.querySelectorAll('[data-audio]').forEach(function (box) {
    var audio = box.querySelector('audio');
    var btn = box.querySelector('.audio__play');
    var fill = box.querySelector('.audio__fill');
    var time = box.querySelector('.audio__time');
    var iconPlay = box.querySelector('.audio__icon-play');
    var iconPause = box.querySelector('.audio__icon-pause');
    function sync() {
      var playing = !audio.paused;
      iconPlay.hidden = playing;
      iconPause.hidden = !playing;
      btn.setAttribute('aria-label', playing ? btn.dataset.labelPause : btn.dataset.labelPlay);
    }
    btn.addEventListener('click', function () {
      if (audio.paused) {
        var p = audio.play();
        if (p && p.catch) p.catch(function () { time.textContent = 'Could not play. Try again.'; });
      } else {
        audio.pause();
      }
    });
    audio.addEventListener('play', sync);
    audio.addEventListener('pause', sync);
    audio.addEventListener('ended', function () { audio.currentTime = 0; sync(); });
    audio.addEventListener('timeupdate', function () {
      var d = audio.duration || 0;
      fill.style.width = d ? (audio.currentTime / d * 100) + '%' : '0';
      time.textContent = fmt(audio.currentTime) + ' / ' + fmt(d);
    });
  });
})();

// Festival Prep checklist progress
(function () {
  var box = document.querySelector('[data-checklist]');
  if (!box) return;
  var boxes = box.querySelectorAll('input[type="checkbox"]');
  var bar = box.querySelector('.progress__bar');
  var fill = box.querySelector('.progress__fill');
  var text = box.querySelector('.progress__text');
  function sync() {
    var done = 0;
    boxes.forEach(function (b) { if (b.checked) done++; });
    fill.style.width = (done / boxes.length * 100) + '%';
    bar.setAttribute('aria-valuenow', String(done));
    text.textContent = done === boxes.length ? 'All done. You are festival ready.' : done + ' of ' + boxes.length + ' done';
  }
  boxes.forEach(function (b) { b.addEventListener('change', sync); });
  sync();
})();

// RaveSafe ID lock screen maker (draws on a canvas, nothing leaves the phone)
(function () {
  var form = document.getElementById('id-form');
  var canvas = document.getElementById('id-canvas');
  if (!form || !canvas) return;
  var ctx = canvas.getContext('2d');
  var status = document.getElementById('id-status');
  var W = 1080, H = 1920, PAD = 96;
  var logo = new Image();
  var brand = document.querySelector('.brand__logo');
  if (brand) { logo.src = brand.currentSrc || brand.src; }
  var fields = ['festival', 'date', 'meet', 'backup', 'contact', 'medical'];

  function val(id) { return (document.getElementById('id-' + id).value || '').trim(); }

  function wrap(text, x, y, maxW, lineH, maxLines) {
    var words = text.split(/\s+/), line = '', lines = [];
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else { line = test; }
    });
    if (line) lines.push(line);
    lines = lines.slice(0, maxLines);
    lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lineH); });
    return y + lines.length * lineH;
  }

  function draw() {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0C141E'); bg.addColorStop(1, '#070B12');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(W / 2, 640, 40, W / 2, 640, 560);
    glow.addColorStop(0, 'rgba(184,245,50,0.22)'); glow.addColorStop(1, 'rgba(184,245,50,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 1200);

    // Logo, kept below the lock screen clock
    var y = 760;
    if (logo.complete && logo.naturalWidth) {
      ctx.save(); ctx.beginPath(); ctx.arc(W / 2, y - 100, 90, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(logo, W / 2 - 90, y - 190, 180, 180); ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.fillStyle = '#B8F532';
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    ctx.fillText('R A V E S A F E   I D', W / 2, y + 40);

    ctx.textAlign = 'left';
    y += 160;
    ctx.fillStyle = '#F4F7FB'; ctx.font = '86px Anton, Impact, sans-serif';
    y = wrap((val('festival') || 'Festival weekend').toUpperCase(), PAD, y, W - PAD * 2, 92, 2);
    if (val('date')) { ctx.fillStyle = '#A9B4C2'; ctx.font = '500 36px Inter, system-ui, sans-serif'; y = wrap(val('date'), PAD, y + 4, W - PAD * 2, 46, 1); }

    var rows = [['MEETING POINT', val('meet'), 48], ['BACKUP POINT', val('backup'), 42], ['EMERGENCY CONTACT', val('contact'), 44], ['MEDICAL INFO', val('medical'), 36]];
    y += 36;
    rows.forEach(function (r) {
      ctx.fillStyle = '#B8F532'; ctx.font = '800 26px Inter, system-ui, sans-serif';
      ctx.fillText(r[0], PAD, y); y += r[2] + 6;
      ctx.fillStyle = '#F4F7FB'; ctx.font = '700 ' + r[2] + 'px Inter, system-ui, sans-serif';
      y = wrap(r[1] || '-', PAD, y, W - PAD * 2, r[2] * 1.25, r[0] === 'MEDICAL INFO' ? 3 : 2) + 26;
    });

    // Footer box
    var fy = H - 300;
    ctx.fillStyle = '#E0157A';
    ctx.beginPath(); if (ctx.roundRect) { ctx.roundRect(PAD - 24, fy, W - (PAD - 24) * 2, 210, 28); } else { ctx.rect(PAD - 24, fy, W - (PAD - 24) * 2, 210); } ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '700 34px Inter, system-ui, sans-serif';
    wrap('If this phone is found, please call my emergency contact. If I seem unwell, take me to welfare or medical straight away.', PAD, fy + 62, W - PAD * 2, 46, 3);
  }

  fields.forEach(function (f) { document.getElementById('id-' + f).addEventListener('input', draw); });
  logo.addEventListener('load', draw);
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(draw); }
  draw();

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    draw();
    try {
      canvas.toBlob(function (blob) {
        if (!blob) { status.textContent = 'Could not make the image. Try again.'; return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'ravesafe-id-lockscreen.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        status.textContent = 'Saved. Now set it as your lock screen.';
      }, 'image/png');
    } catch (err) {
      status.textContent = 'Could not make the image. Try again.';
    }
  });
})();

// Open a closed section when someone jumps to it (substance chips, shared links)
(function () {
  function openTarget() {
    if (!location.hash) return;
    var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el && el.tagName === 'DETAILS') el.open = true;
  }
  window.addEventListener('hashchange', openTarget);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var el = document.getElementById(a.getAttribute('href').slice(1));
    if (el && el.tagName === 'DETAILS') el.open = true;
  });
  openTarget();
})();

// Video: only loads YouTube (privacy-enhanced mode) when someone taps play
(function () {
  document.querySelectorAll('[data-youtube]').forEach(function (box) {
    var btn = box.querySelector('.video__start');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.youtube + '?autoplay=1&rel=0&playsinline=1';
      f.title = box.dataset.title || 'Video';
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.allowFullscreen = true;
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      box.innerHTML = '';
      box.appendChild(f);
      f.focus();
    });
  });
})();

// Heads Up: hide testing-service headlines if they haven't updated for 4 days (SOP 9a point 7)
(function () {
  var box = document.querySelector('[data-feed-checked]');
  if (!box) return;
  var checked = Date.parse(box.dataset.feedChecked);
  var maxMs = (parseFloat(box.dataset.feedMaxHours) || 96) * 3600000;
  if (isNaN(checked) || Date.now() - checked > maxMs) {
    box.querySelector('.hu-feed').hidden = true;
    box.querySelector('.hu-feed__stale').hidden = false;
    return;
  }
  // Also drop any headline that has passed the age limit since the last build
  var maxAge = (parseFloat(box.dataset.feedMaxDays) || 30) * 86400000;
  box.querySelectorAll('.hu-feed li[data-date]').forEach(function (li) {
    if (Date.now() - Date.parse(li.dataset.date) > maxAge + 86400000) li.hidden = true;
  });
})();

// Share button: phone share sheet, or copy the link
(function () {
  document.querySelectorAll('[data-share]').forEach(function (btn) {
    var label = btn.textContent;
    btn.addEventListener('click', function () {
      var url = location.href.split('#')[0];
      if (navigator.share) {
        navigator.share({ title: document.title, url: url }).catch(function () {});
        return;
      }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(function () {
          btn.textContent = 'Link copied';
          setTimeout(function () { btn.textContent = label; }, 1500);
        }).catch(function () { btn.textContent = url; });
      }
    });
  });
})();

// Menu toggle (all screen sizes)
(function () {
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  // Close when a link is chosen or on a click outside the menu
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) { nav.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
  });
  document.addEventListener('click', function (e) {
    if (nav.classList.contains('is-open') && !nav.contains(e.target) && !btn.contains(e.target)) {
      nav.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      btn.focus();
    }
  });
})();

/* ---------- Forms: checked by our own handler at /api/submit, then emailed to Miss K ----------
   Each form gets a signed time token when the page loads. The server only accepts it
   back a few seconds later, which stops bots that post instantly or skip the page. */
(function () {
  var MIN_WAIT = 4500;
  var EMAIL = 'miss.k@ravesafecommunity.com';
  document.querySelectorAll('form[data-rs-form]').forEach(function (form) {
    var id = form.getAttribute('data-rs-form');
    var status = form.querySelector('.form__status');
    var btn = form.querySelector('button[type="submit"]');
    var token = null, tokenAt = 0, busy = false;

    function getToken() {
      return fetch('/api/form-token?form=' + encodeURIComponent(id), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d || !d.ok) throw new Error('token'); token = d.token; tokenAt = Date.now(); return token; });
    }
    function wait(ms) { return new Promise(function (res) { setTimeout(res, Math.max(0, ms)); }); }
    function say(html) { if (status) status.innerHTML = html; }
    function sorry() { return 'Sorry, that didn\'t send. Please try again, or email <a href="mailto:' + EMAIL + '">' + EMAIL + '</a>.'; }

    getToken().catch(function () { token = null; });

    function send(retried) {
      var ready = token ? Promise.resolve() : getToken();
      return ready
        .then(function () { return wait(MIN_WAIT - (Date.now() - tokenAt)); })
        .then(function () {
          var body = new FormData(form);
          body.set('token', token);
          token = null; // each token works once
          return fetch(form.action, { method: 'POST', headers: { Accept: 'application/json' }, body: body, credentials: 'same-origin' });
        })
        .then(function (r) {
          if (r.status === 429) return r.json().catch(function () { return {}; }).then(function (d) {
            throw { show: (d && d.message) || 'You\'ve sent a few messages in a short time. Please wait a couple of minutes and try again.' };
          });
          return r.json().then(function (d) {
            if (d && d.ok) { window.location.href = '/thank-you/'; return; }
            if (d && d.code === 'expired' && !retried) return send(true);
            throw { show: (d && d.message) || null };
          });
        });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;
      var label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Sending...';
      say('');
      send(false).catch(function (err) {
        busy = false;
        btn.disabled = false; btn.textContent = label;
        var msg = err && err.show;
        if (msg) {
          var safe = document.createElement('span'); safe.textContent = msg;
          say(safe.innerHTML.replace(EMAIL, '<a href="mailto:' + EMAIL + '">' + EMAIL + '</a>'));
        } else { say(sorry()); }
        getToken().catch(function () { token = null; });
      });
    });
  });
})();

// Miss K chat (Chatbase). Nothing loads from Chatbase until someone taps "Start chat".
(function () {
  var box = document.querySelector('[data-misk]');
  if (!box) return;
  var CHATBOT_ID = 'ByvA7SXXqtjHJ8e75F1wN';
  var openBtn = box.querySelector('[data-misk-open]');
  var panel = box.querySelector('#misk-panel');
  var seen = false;
  try { seen = sessionStorage.getItem('misk-ok') === '1'; } catch (e) {}

  function showPanel(show) {
    panel.hidden = !show;
    openBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) panel.querySelector('[data-misk-start]').focus();
  }

  function startChat() {
    try { sessionStorage.setItem('misk-ok', '1'); } catch (e) {}
    panel.hidden = true;
    box.classList.add('is-loading');
    if (!window.chatbase || window.chatbase('getState') !== 'initialized') {
      window.chatbase = function () {
        if (!window.chatbase.q) window.chatbase.q = [];
        window.chatbase.q.push(arguments);
      };
      window.chatbase = new Proxy(window.chatbase, {
        get: function (target, prop) {
          if (prop === 'q') return target.q;
          return function () { return target.apply(null, [prop].concat([].slice.call(arguments))); };
        }
      });
    }
    var s = document.createElement('script');
    s.src = 'https://www.chatbase.co/embed.min.js';
    s.id = CHATBOT_ID;
    s.domain = 'www.chatbase.co';
    s.onload = function () {
      box.hidden = true; // Chatbase shows its own chat bubble from here
      // Open the chat as soon as Chatbase says it's ready (give up after 8 seconds)
      var tries = 0;
      var wait = setInterval(function () {
        tries++;
        var ready = false;
        try { ready = window.chatbase('getState') === 'initialized'; } catch (e) {}
        if (ready) { clearInterval(wait); try { window.chatbase.open(); } catch (e) {} }
        else if (tries > 40) clearInterval(wait);
      }, 200);
    };
    s.onerror = function () {
      box.classList.remove('is-loading');
      panel.hidden = false;
      panel.querySelector('[data-misk-start]').textContent = "Couldn't load the chat. Try again";
    };
    document.body.appendChild(s);
  }

  openBtn.addEventListener('click', function () {
    if (seen) { startChat(); return; }
    showPanel(panel.hidden);
  });
  box.querySelector('[data-misk-start]').addEventListener('click', startChat);
  box.querySelector('[data-misk-close]').addEventListener('click', function () { showPanel(false); openBtn.focus(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hidden) { showPanel(false); openBtn.focus(); }
  });
})();

// ---------- Festival accessibility directory: collapsed months, search, pick, info year and months ----------
(function () {
  var form = document.querySelector('[data-fest-find]');
  if (!form) return;
  form.hidden = false; // without JavaScript the months still open and close on their own
  var q = document.getElementById('fest-q');
  var pick = document.getElementById('fest-pick');
  var year = document.getElementById('fest-year');
  var boxes = [].slice.call(form.querySelectorAll('input[name="fest-month"]'));
  var picker = form.querySelector('[data-mpick]');
  var pickSum = document.getElementById('fest-month-sum');
  var count = document.getElementById('fest-count');
  var none = document.getElementById('fest-none');
  var allBtn = document.querySelector('[data-fest-all]');
  var months = [].slice.call(document.querySelectorAll('[data-fest-month]'));
  var total = document.querySelectorAll('[data-fest]').length;
  var restText = count.textContent;
  allBtn.hidden = false;

  function syncBtn() {
    var anyClosed = months.some(function (m) { return !m.hidden && !m.open; });
    allBtn.textContent = anyClosed ? 'Open all months' : 'Close all months';
  }

  function apply() {
    var words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var one = pick.value, y = year.value;
    var ticked = boxes.filter(function (b) { return b.checked; });
    var mo = ticked.map(function (b) { return b.value; });
    var names = ticked.map(function (b) { return b.nextElementSibling.textContent.replace(/ \d{4}$/, ''); });
    pickSum.textContent = !mo.length ? 'Any month' : mo.length <= 2 ? names.join(', ') : mo.length + ' months';
    var filtering = words.length || one || y || mo.length;
    var shown = 0;
    months.forEach(function (m) {
      var key = m.id.replace('fest-m-', ''), inMonth = 0;
      [].slice.call(m.querySelectorAll('[data-fest]')).forEach(function (c) {
        var ok = (!one || c.id === 'fest-' + one) &&
          (!y || c.getAttribute('data-group') === y) &&
          (!mo.length || mo.indexOf(key) !== -1) &&
          words.every(function (w) { return c.getAttribute('data-search').indexOf(w) !== -1; });
        c.hidden = !ok;
        if (ok) inMonth++;
      });
      m.hidden = inMonth === 0;
      m.querySelector('[data-fest-mcount]').textContent = inMonth + (inMonth === 1 ? ' festival' : ' festivals');
      m.open = filtering ? inMonth > 0 : false;
      shown += inMonth;
    });
    none.hidden = shown !== 0;
    count.textContent = filtering ? 'Showing ' + shown + ' of ' + total + ' festivals' : restText;
    syncBtn();
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
  q.addEventListener('input', function () { if (pick.value) pick.value = ''; apply(); });
  year.addEventListener('change', apply);
  boxes.forEach(function (b) { b.addEventListener('change', apply); });
  document.addEventListener('click', function (e) { if (picker.open && !picker.contains(e.target)) picker.open = false; });
  picker.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && picker.open) { picker.open = false; picker.querySelector('summary').focus(); }
  });
  pick.addEventListener('change', function () {
    if (pick.value) q.value = '';
    apply();
    var c = pick.value && document.getElementById('fest-' + pick.value);
    if (c) c.scrollIntoView({ behavior: 'auto', block: 'start' });
  });
  form.addEventListener('reset', function () { setTimeout(apply, 0); });
  allBtn.addEventListener('click', function () {
    var anyClosed = months.some(function (m) { return !m.hidden && !m.open; });
    months.forEach(function (m) { if (!m.hidden) m.open = anyClosed; });
    syncBtn();
  });
  months.forEach(function (m) { m.addEventListener('toggle', syncBtn); });

  // Links straight to a festival (#fest-slug, used by the Festivals page) open its month
  function openHash() {
    var t = location.hash && document.getElementById(location.hash.slice(1));
    var m = t && t.closest && t.closest('[data-fest-month]');
    if (m) { m.open = true; t.scrollIntoView({ block: 'start' }); syncBtn(); }
  }
  openHash();
  window.addEventListener('hashchange', openHash);
})();

// ---------- Festivals page: collapsed months, search, pick and month filter ----------
(function () {
  var form = document.querySelector('[data-tix-find]');
  if (!form) return;
  form.hidden = false; // without JavaScript the months still open and close on their own
  var q = document.getElementById('tix-q');
  var pick = document.getElementById('tix-pick');
  var boxes = [].slice.call(form.querySelectorAll('input[name="tix-month"]'));
  var picker = form.querySelector('[data-mpick]');
  var pickSum = document.getElementById('tix-month-sum');
  var total = document.getElementById('tix-total');
  var none = document.getElementById('tix-none');
  var allBtn = document.querySelector('[data-tix-all]');
  var months = [].slice.call(document.querySelectorAll('[data-tix-month]'));
  var count = document.querySelectorAll('[data-tix]').length;
  var restText = total.textContent;
  allBtn.hidden = false;

  function setAll(open) { months.forEach(function (m) { m.open = open; }); }
  function syncBtn() {
    var anyClosed = months.some(function (m) { return !m.hidden && !m.open; });
    allBtn.textContent = anyClosed ? 'Open all months' : 'Close all months';
  }

  function apply() {
    var words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var one = pick.value;
    var mo = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
    var names = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.nextElementSibling.textContent.replace(' 2027', '').replace(' 2028', ''); });
    pickSum.textContent = !mo.length ? 'Any month' : mo.length <= 2 ? names.join(', ') : mo.length + ' months';
    var filtering = words.length || one || mo.length;
    var shown = 0;
    months.forEach(function (m) {
      var inMonth = 0;
      [].slice.call(m.querySelectorAll('[data-tix]')).forEach(function (c) {
        var ok = (!one || c.id === 'tix-' + one) &&
          (!mo.length || mo.indexOf(m.id.replace('tix-m-', '')) !== -1) &&
          words.every(function (w) { return c.getAttribute('data-search').indexOf(w) !== -1; });
        c.hidden = !ok;
        if (ok) inMonth++;
      });
      m.hidden = inMonth === 0;
      var n = m.querySelector('[data-tix-count]');
      n.textContent = inMonth + (inMonth === 1 ? ' festival' : ' festivals');
      if (filtering) m.open = inMonth > 0;
      shown += inMonth;
    });
    if (!filtering) setAll(false);
    none.hidden = shown !== 0;
    total.textContent = filtering ? 'Showing ' + shown + ' of ' + count + ' festivals' : restText;
    syncBtn();
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
  q.addEventListener('input', function () { if (pick.value) pick.value = ''; apply(); });
  boxes.forEach(function (b) { b.addEventListener('change', apply); });
  // Close the month picker when clicking elsewhere or pressing Escape
  document.addEventListener('click', function (e) { if (picker.open && !picker.contains(e.target)) picker.open = false; });
  picker.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && picker.open) { picker.open = false; picker.querySelector('summary').focus(); }
  });
  pick.addEventListener('change', function () {
    if (pick.value) q.value = '';
    apply();
    var c = pick.value && document.getElementById('tix-' + pick.value);
    if (c) c.scrollIntoView({ behavior: 'auto', block: 'center' });
  });
  form.addEventListener('reset', function () { setTimeout(apply, 0); });
  allBtn.addEventListener('click', function () {
    var anyClosed = months.some(function (m) { return !m.hidden && !m.open; });
    months.forEach(function (m) { if (!m.hidden) m.open = anyClosed; });
    syncBtn();
  });
  months.forEach(function (m) { m.addEventListener('toggle', syncBtn); });

  // Links straight to a festival (#tix-slug) open its month
  function openHash() {
    var t = location.hash && document.getElementById(location.hash.slice(1));
    var m = t && t.closest && t.closest('[data-tix-month]');
    if (m) { m.open = true; t.scrollIntoView({ block: 'center' }); }
  }
  openHash();
  window.addEventListener('hashchange', openHash);
})();

// Stop autoplaying videos for people who ask for less motion. The poster frame shows instead, and controls let them play it.
(function () {
  if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll("video[autoplay]").forEach(function (v) {
    v.removeAttribute("autoplay"); v.pause(); v.controls = true;
  });
})();
