// Keep the original selects as the single source of truth for drafts and verdicts.
export function mountCaseDesk(modal, questions, redraw, signal) {
  const sheet = modal.querySelector('.brick-wall-sheet');
  const grid = sheet.querySelector('#brick-wall-gates-grid');
  const board = sheet.querySelector('#brick-wall-cards-grid');
  const nav = document.createElement('nav');
  nav.className = 'case-tabs';
  nav.setAttribute('aria-label', 'Hồ sơ vụ án');
  nav.innerHTML = '<button type="button" data-page="match">Ghép manh mối</button><button type="button" data-page="charge">Nghi phạm & cáo trạng</button>';
  sheet.querySelector('.brick-wall-header').after(nav);
  const steps = document.createElement('div');
  steps.className = 'case-steps';
  grid.before(steps);
  let page = 'match', activeId = '';
  const activeCard = () => grid.querySelector('.case-current');
  const slots = () => [...(activeCard()?.querySelectorAll('select') || [])];

  function sync() {
    const fields = slots();
    const selected = fields.map(s => s.value);
    const full = !selected.includes('');
    for (const btn of board.querySelectorAll('.case-pick')) {
      const index = selected.indexOf(btn.dataset.pick);
      btn.disabled = !fields.length || fields[0].disabled || (full && index < 0);
      btn.hidden = !fields.length || fields[0].disabled;
      btn.setAttribute('aria-pressed', String(index >= 0));
      btn.textContent = index < 0 ? '+' : String(index + 1);
      btn.title = (index < 0 ? 'Thêm ' : 'Bỏ ') + btn.dataset.label;
      btn.setAttribute('aria-label', btn.title);
    }
    const verify = activeCard()?.querySelector('[data-solve-gate]');
    if (verify && fields.length && !fields[0].disabled) {
      const n = selected.filter(Boolean).length;
      verify.disabled = n !== fields.length;
      verify.textContent = n === fields.length ? 'Kiểm tra' : 'Đã chọn ' + n + '/3';
    }
  }
  function show() {
    sheet.dataset.casePage = page;
    for (const btn of nav.children) btn.setAttribute('aria-pressed', String(btn.dataset.page === page));
    for (const btn of steps.children) btn.setAttribute('aria-pressed', String(btn.dataset.step === activeId));
    for (const card of grid.children) card.classList.toggle('case-current', card.dataset.gateId === activeId);
    sync();
    if (page === 'match') requestAnimationFrame(redraw);
  }
  nav.addEventListener('click', e => {
    if (!e.target.dataset.page) return;
    page = e.target.dataset.page;
    show();
  }, {signal});
  steps.addEventListener('click', e => {
    if (!e.target.dataset.step) return;
    activeId = e.target.dataset.step;
    show();
  }, {signal});
  board.addEventListener('click', e => {
    const id = e.target.dataset.pick;
    if (!id) return;
    const fields = slots();
    const field = fields.find(s => s.value === id) || fields.find(s => !s.value);
    if (!field || field.disabled) return;
    field.value = field.value === id ? '' : id;
    field.dispatchEvent(new Event('change', {bubbles:true}));
  }, {signal});
  grid.addEventListener('change', sync, {signal});
  const observer = new ResizeObserver(() => {
    if (sheet.dataset.casePage === 'match' && board.offsetWidth) redraw();
  });
  observer.observe(board);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    steps.remove();
    nav.remove();
    delete sheet.dataset.casePage;
  }, {once:true});
  return function refresh() {
    const cards = [...grid.children];
    if (!cards.some(c => c.dataset.gateId === activeId)) {
      activeId = (cards.find(c => !c.classList.contains('is-solved')) || cards[0])?.dataset.gateId;
    }
    steps.replaceChildren();
    for (const card of cards) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.step = card.dataset.gateId;
      btn.textContent = (card.classList.contains('is-solved') ? '✓ ' : '') +
        (questions[btn.dataset.step]?.[0] || btn.dataset.step);
      steps.append(btn);
    }
    for (const card of board.querySelectorAll('[data-wall-clue-id]')) {
      const wrap = document.createElement('div');
      wrap.className = 'case-sketch';
      card.replaceWith(wrap);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'case-pick';
      btn.dataset.pick = card.dataset.wallClueId;
      btn.dataset.label = card.querySelector('.brick-pin-title').textContent.trim();
      wrap.append(card, btn);
    }
    if (!board.children.length) board.textContent = 'Chưa có manh mối.';
    show();
  };
}
