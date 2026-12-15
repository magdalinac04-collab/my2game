/* PepeUpz — окно пополнения (TON / GRAM).
   Подключается из index.html и заменяет addBalance(). */
(function () {
  'use strict';

  var QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  var LOGO = 'topup/logo.jpg';
  var POLL_MS = 4000;
  var POLL_LIMIT_MS = 30 * 60 * 1000;

  var ERRORS = {
    bad_stars: 'Введите целое число звёзд от 1 до 100 000',
    rate_not_set: 'Курс оплаты ещё не настроен',
    unauthorized: 'Откройте приложение в Telegram',
    consent_required: 'Сначала примите соглашение',
    too_many_requests: 'Слишком часто, попробуйте через минуту',
    not_found: 'Счёт не найден'
  };

  // Кошельки. Для переводов все используют ton:// ссылку, кроме Keeper (https).
  var WALLETS = [
    { name: 'Keeper', letter: 'K', tone: 'keeper', url: function (l) { return l.keeper; } },
    { name: 'Telegram Wallet', letter: 'T', tone: 'tg', url: function (l) { return l.ton; } },
    { name: 'Gram Wallet', letter: 'G', tone: 'gram', url: function (l) { return l.ton; } },
    { name: 'Все кошельки', letter: '•••', tone: 'all', url: function (l) { return l.ton; } }
  ];

  var HTML =
    '<div class="pu-overlay" id="pu-overlay" aria-hidden="true">' +
      '<div class="pu-sheet" role="dialog" aria-modal="true" aria-labelledby="pu-title">' +
        '<div class="pu-grip"></div>' +
        '<header class="pu-head">' +
          '<button type="button" class="pu-round" id="pu-back" aria-label="Назад" hidden>‹</button>' +
          '<div class="pu-brand"><img src="' + LOGO + '" alt=""><span>PepeUpz</span></div>' +
          '<button type="button" class="pu-round" id="pu-close" aria-label="Закрыть">✕</button>' +
        '</header>' +

        '<section class="pu-step" data-step="amount">' +
          '<h2 class="pu-title" id="pu-title">Пополнить баланс</h2>' +
          '<p class="pu-sub">Сколько звёзд вы хотите получить?</p>' +
          '<label class="pu-field">' +
            '<span class="pu-star">★</span>' +
            '<input id="pu-amount" type="text" inputmode="numeric" autocomplete="off" placeholder="Например, 200">' +
            '<button type="button" class="pu-clear" id="pu-clear" aria-label="Очистить" hidden>✕</button>' +
          '</label>' +
          '<div class="pu-presets">' +
            '<button type="button" data-preset="100">100 ★</button>' +
            '<button type="button" data-preset="200">200 ★</button>' +
            '<button type="button" data-preset="500">500 ★</button>' +
            '<button type="button" data-preset="1000">1000 ★</button>' +
          '</div>' +
          '<div class="pu-method">' +
            '<span class="pu-method-ico">◆</span>' +
            '<span class="pu-method-copy"><b>Crypto Bot / Keeper</b><small>TON · GRAM · 200 ★ = 2.8 GRAM</small></span>' +
            '<span class="pu-check">✓</span>' +
          '</div>' +
          '<div class="pu-result" id="pu-result" hidden>' +
            '<span>К оплате</span><b id="pu-result-grams">—</b>' +
          '</div>' +
          '<button type="button" class="pu-primary" id="pu-calc" disabled>' +
            '<span id="pu-calc-label">Рассчитать стоимость</span>' +
          '</button>' +
        '</section>' +

        '<section class="pu-step" data-step="pay" hidden>' +
          '<h2 class="pu-title">Оплата через TON</h2>' +
          '<p class="pu-sub">Отсканируйте QR-код в кошельке или выберите приложение</p>' +
          '<div class="pu-qr-card"><div class="pu-qr-box" id="pu-qr"></div></div>' +
          '<div class="pu-amount-line">К оплате <b id="pu-pay-grams">—</b> <span id="pu-pay-ton"></span></div>' +
          '<div class="pu-memo">Комментарий к переводу: <code id="pu-pay-memo"></code></div>' +
          '<div class="pu-btn-row">' +
            '<button type="button" class="pu-secondary" id="pu-open">Open Link</button>' +
            '<button type="button" class="pu-secondary" id="pu-copy">Copy Link</button>' +
          '</div>' +
          '<p class="pu-sub">Выберите кошелёк</p>' +
          '<div class="pu-wallets" id="pu-wallets"></div>' +
          '<div class="pu-status" id="pu-status" role="status">Ждём оплату…</div>' +
        '</section>' +
      '</div>' +
    '</div>' +
    '<div class="pu-toast" id="pu-toast" role="status" hidden></div>';

  var state = { stars: 0, quoted: null, invoice: null, pollTimer: null, pollStarted: 0, pollMemo: null };

  function $(id) { return document.getElementById(id); }
  function fmt(n, digits) {
    return Number(n).toLocaleString('ru-RU', { maximumFractionDigits: digits == null ? 2 : digits });
  }

  // Адрес сервиса баланса: берём первый meta с заполненным content
  // Запросы идут на тот же домен: основной сервер пересылает их в сервис баланса
  function apiBase() { return ''; }

  function api(path, body) {
    var base = apiBase();
    var headers = { 'content-type': 'application/json' };
    var tg = window.Telegram && window.Telegram.WebApp;
    if (tg && tg.initData) headers['x-init-data'] = tg.initData;
    if (window.PEPE_DEV_USER) headers['x-dev-user'] = JSON.stringify(window.PEPE_DEV_USER);
    return fetch(base + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(ERRORS[j.error] || 'Не удалось выполнить запрос');
          return j;
        });
      });
  }

  function toast(msg) {
    var t = $('pu-toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2500);
  }

  function parseAmount() {
    var raw = $('pu-amount').value.replace(/\s/g, '');
    return /^\d+$/.test(raw) ? Number(raw) : 0;
  }
  function validAmount(n) { return n >= 1 && n <= 100000; }

  function setCalc(label, disabled) {
    $('pu-calc-label').textContent = label;
    $('pu-calc').disabled = !!disabled;
  }

  function resetQuote() {
    state.quoted = null;
    $('pu-result').hidden = true;
    setCalc('Рассчитать стоимость', !validAmount(parseAmount()));
  }

  function onAmountInput() {
    var field = $('pu-amount');
    field.value = field.value.replace(/[^\d\s]/g, '').replace(/\s/g, '');
    $('pu-clear').hidden = !field.value;
    resetQuote();
  }

  function goStep(name) {
    document.querySelectorAll('#pu-overlay .pu-step').forEach(function (s) {
      s.hidden = s.getAttribute('data-step') !== name;
    });
    $('pu-back').hidden = name === 'amount';
  }

  function openOverlay() {
    var o = $('pu-overlay');
    o.classList.add('active');
    o.setAttribute('aria-hidden', 'false');
  }

  function close() {
    stopPolling();
    var o = $('pu-overlay');
    o.classList.remove('active');
    o.setAttribute('aria-hidden', 'true');
  }

  function goBack() {
    stopPolling();
    goStep('amount');
  }

  function open() {
    stopPolling();
    state.invoice = null;
    state.quoted = null;
    $('pu-amount').value = '';
    onAmountInput();
    goStep('amount');
    openOverlay();
  }

  function setBusy(on, label) {
    $('pu-calc').disabled = !!on || !validAmount(parseAmount()) && !state.quoted;
    if (label) $('pu-calc-label').textContent = label;
  }

  // Шаг 1: расчёт в GRAM
  function onCalc() {
    if (state.quoted) return showPayment();
    var n = parseAmount();
    if (!validAmount(n)) return;
    setBusy(true, 'Считаем…');
    api('/api/topup/quote', { stars: n })
      .then(function (q) {
        state.stars = q.stars;
        state.quoted = q;
        $('pu-result-grams').textContent = fmt(q.grams, 4) + ' GRAM';
        $('pu-result').hidden = false;
        setCalc('Оплатить', false);
      })
      .catch(function (e) { toast(e.message); setCalc('Рассчитать стоимость', false); });
  }

  // Шаг 2: создаём счёт и показываем окно оплаты
  function showPayment() {
    setBusy(true, 'Создаём счёт…');
    api('/api/topup/create', { stars: state.stars })
      .then(function (inv) {
        state.invoice = inv;
        renderPayment(inv);
        goStep('pay');
        startPolling(inv.memo);
      })
      .catch(function (e) { toast(e.message); })
      .then(function () { setCalc('Оплатить', false); });
  }

  function links(inv) {
    var memo = encodeURIComponent(inv.memo);
    var base = inv.address + '?amount=' + inv.nano + '&text=' + memo;
    return {
      ton: 'ton://transfer/' + base,
      keeper: 'https://app.tonkeeper.com/transfer/' + base
    };
  }

  function loadQrLib() {
    if (window.QRCode) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = QR_LIB;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Не удалось загрузить QR')); };
      document.head.appendChild(s);
    });
  }

  function drawQr(text) {
    return loadQrLib().then(function () {
      var host = $('pu-qr');
      host.innerHTML = '';
      new window.QRCode(host, {
        text: text,
        width: 232,
        height: 232,
        correctLevel: window.QRCode.CorrectLevel.H
      });
      var logo = document.createElement('img');
      logo.className = 'pu-qr-logo';
      logo.src = LOGO;
      logo.alt = 'PepeUpz';
      host.appendChild(logo);
    }).catch(function (e) { toast(e.message); });
  }

  function renderPayment(inv) {
    var l = links(inv);
    $('pu-pay-grams').textContent = fmt(inv.grams, 4) + ' GRAM';
    $('pu-pay-ton').textContent = '≈ ' + fmt(inv.ton, 4) + ' TON';
    $('pu-pay-memo').textContent = inv.memo;
    $('pu-status').textContent = 'Ждём оплату…';

    var wallets = $('pu-wallets');
    wallets.innerHTML = '';
    WALLETS.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pu-wallet';
      var ico = document.createElement('span');
      ico.className = 'pu-wallet-ico pu-tone-' + w.tone;
      ico.textContent = w.letter;
      var name = document.createElement('span');
      name.textContent = w.name;
      b.appendChild(ico);
      b.appendChild(name);
      b.onclick = function () { openUrl(w.url(l)); };
      wallets.appendChild(b);
    });

    drawQr(l.ton);
  }

  function openUrl(url) {
    if (!url) return;
    var tg = window.Telegram && window.Telegram.WebApp;
    if (/^https?:/.test(url) && tg && tg.openLink) tg.openLink(url);
    else window.location.href = url;
  }

  function copyLink() {
    if (!state.invoice) return;
    var url = links(state.invoice).ton;
    var done = function () { toast('Ссылка скопирована'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { fallbackCopy(url, done); });
    } else {
      fallbackCopy(url, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('Не удалось скопировать'); }
    document.body.removeChild(ta);
  }

  // Опрос статуса счёта
  function startPolling(memo) {
    stopPolling();
    state.pollMemo = memo;
    state.pollStarted = Date.now();
    schedule(memo);
  }

  function stopPolling() {
    clearTimeout(state.pollTimer);
    state.pollTimer = null;
    state.pollMemo = null;
  }

  function schedule(memo) {
    state.pollTimer = setTimeout(function tick() {
      if (state.pollMemo !== memo) return;
      api('/api/topup/status', { memo: memo })
        .then(function (s) {
          if (state.pollMemo !== memo) return;
          if (s.status === 'paid') return paid(s);
          if (s.status === 'expired') {
            $('pu-status').textContent = 'Время оплаты истекло. Создайте новый счёт.';
            stopPolling();
            return;
          }
          if (Date.now() - state.pollStarted < POLL_LIMIT_MS) schedule(memo);
        })
        .catch(function () {
          if (state.pollMemo === memo && Date.now() - state.pollStarted < POLL_LIMIT_MS) schedule(memo);
        });
    }, POLL_MS);
  }

  function paid(s) {
    stopPolling();
    $('pu-status').textContent = '✅ Зачислено ' + fmt(s.stars) + ' ★';
    toast('Баланс пополнен на ' + fmt(s.stars) + ' ★');
    setTimeout(close, 2500);
  }

  function bind() {
    $('pu-close').onclick = close;
    $('pu-back').onclick = goBack;
    $('pu-overlay').addEventListener('click', function (e) {
      if (e.target.id === 'pu-overlay') close();
    });
    $('pu-amount').addEventListener('input', onAmountInput);
    $('pu-clear').onclick = function () {
      $('pu-amount').value = '';
      onAmountInput();
      $('pu-amount').focus();
    };
    document.querySelectorAll('#pu-overlay [data-preset]').forEach(function (b) {
      b.onclick = function () {
        $('pu-amount').value = b.getAttribute('data-preset');
        onAmountInput();
      };
    });
    $('pu-calc').onclick = onCalc;
    $('pu-open').onclick = function () { if (state.invoice) openUrl(links(state.invoice).ton); };
    $('pu-copy').onclick = copyLink;
  }

  function mount() {
    var wrap = document.createElement('div');
    wrap.innerHTML = HTML;
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
    bind();
  }

  mount();
  window.addBalance = open;
})();
