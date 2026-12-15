/* PepeUpz — итоговые исправления интерфейса (подключается последним).
   1) Апгрейд: окно «Мой инвентарь» — крупные плитки с предметом, названием и ценой.
   2) Краш: одна кнопка «Сделать ставку» → сразу окно «Моя ставка», кнопка над нижним меню. */
(function () {
  'use strict';

  var css = `
    /* 1. Апгрейд: плитки инвентаря крупнее, видно предмет, название и цену */
    .inv-pick-sheet { max-height: 92vh !important; }
    .inv-pick-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 10px !important; min-height: 0 !important; padding: 2px !important;
    }
    .inv-pick-grid .inv-pick-tile {
      height: auto !important; min-height: 0 !important; max-height: none !important;
      overflow: visible !important; padding: 12px 8px !important; gap: 6px !important;
      justify-content: flex-start !important; border-radius: 16px !important;
    }
    .inv-pick-tile .inv-pick-ic {
      width: 88px !important; height: 88px !important; font-size: 50px !important;
      flex: 0 0 auto !important;
    }
    .inv-pick-tile .inv-pick-ic img { width: 100% !important; height: 100% !important; }
    .inv-pick-tile .inv-pick-nm {
      display: block !important; width: 100% !important; font-size: 14px !important;
      font-weight: 700 !important; line-height: 1.25 !important; text-align: center !important;
      white-space: normal !important; overflow: visible !important;
    }
    .inv-pick-tile .inv-pick-vl {
      display: block !important; font-size: 15px !important; font-weight: 800 !important;
      color: #ffd44f !important;
    }

    /* 2. Краш: старая панель скрыта, единственная кнопка — над нижним меню */
    #crash-game .pepe-crash-open,
    #crash-game .pepe-crash-panel { display: none !important; }
    #crash-game #pv-bar {
      position: fixed !important; left: 50% !important; transform: translateX(-50%) !important;
      bottom: var(--pv-bottom, 110px) !important;
      width: min(calc(100% - 24px), 520px) !important; margin: 0 !important;
      z-index: 10050 !important; display: flex !important; flex-direction: column !important;
      order: initial !important;
    }
    #crash-game #pv-bar #pv-open { display: flex !important; }
    #crash-game #pv-bar #pv-open[hidden] { display: none !important; }
  `;

  var style = document.createElement('style');
  style.id = 'pepeupz-final-fixes';
  style.textContent = css;
  document.head.appendChild(style);

  // Кнопка над нижним меню: высота считается по реальному положению меню
  function placeBar() {
    var nav = document.querySelector('body > .bottom-nav');
    var navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight - 96;
    var gap = Math.max(0, window.innerHeight - navTop);
    document.documentElement.style.setProperty('--pv-bottom', (gap + 12) + 'px');
  }
  placeBar();
  window.addEventListener('resize', placeBar);
  setInterval(placeBar, 400);

  // Один клик — сразу окно «Моя ставка» (старое окно больше не открывается)
  window.placeBet = function () {
    var st = window.__pvS;
    if (st && (st.status === 'bet' || st.status === 'active')) return;
    var btn = document.getElementById('pv-open');
    if (btn) btn.click();
  };
})();
