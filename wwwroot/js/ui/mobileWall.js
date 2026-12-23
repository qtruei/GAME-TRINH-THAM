import { renderMobileSuspects } from './mobileSuspects.js';
import { renderMobileBoard } from './mobileBoard.js';

export function createMobileWall(modal, audio, signal) {
  const sheet = modal.querySelector('.brick-wall-sheet');
  const host = sheet.querySelector('#brick-wall-suspects-strip');
  const header = sheet.querySelector('.brick-wall-header');
  const gates = sheet.querySelector('#brick-wall-gates-grid');
  const board = document.createElement('section');
  board.className = 'mw-board';
  const nav = document.createElement('nav');
  nav.className = 'mw-nav';
  nav.setAttribute('aria-label', 'Hồ sơ vụ án');
  const tabs = { people:'Nghi phạm', evidence:'Vật chứng', board:'Suy luận', charge:'Cáo trạng' };
  for (const [key, label] of Object.entries(tabs)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.section = key;
    button.textContent = label;
    nav.append(button);
  }
  const switcher = document.createElement('button');
  switcher.type = 'button';
  switcher.className = 'mw-switch';
  header.insertBefore(switcher, header.lastElementChild);
  sheet.append(board, nav);
  let current = 'people', data, group = [];
  function show(key) {
    current = key;
    sheet.dataset.wall = key;
    for (const el of nav.children) {
      el.setAttribute('aria-pressed', String(el.dataset.section === (key === 'gates' ? 'board' : key)));
    }
    switcher.textContent = key === 'gates' ? 'Về bảng dây' : 'Mắt xích';
    if (key === 'board') {
      renderMobileBoard({host:board, ...data, sound:() => audio.playWallSound(),
        saveBoard(value) { data.boardState = value; data.saveBoard(value); },
        onGroup(ids) {
          group = ids;
          show('gates');
        }
      });
    }
    if (key === 'people') renderMobileSuspects({host, ...data, sound:() => audio.playPaperRustle()});
    if (key === 'gates') {
      for (const row of gates.querySelectorAll('.deduction-slots-row')) {
        const actions = row.parentElement.querySelector('.deduction-gate-actions');
        actions.querySelector('.mw-fill')?.remove();
        if (!group.length) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mw-fill';
        btn.textContent = 'Dùng ký họa đã nối';
        btn.disabled = row.querySelector('select').disabled;
        btn.onclick = () => {
          row.querySelectorAll('select').forEach((select, i) => {
            select.value = group[i] || '';
            select.dispatchEvent(new Event('change'));
          });
          audio.playPaperRustle();
        };
        actions.prepend(btn);
      }
    }
  }
  nav.addEventListener('click', e => {
    if (!e.target.dataset.section) return;
    audio.playPaperRustle();
    group = [];
    show(e.target.dataset.section);
  }, {signal});
  switcher.addEventListener('click', () => {
    group = [];
    show(current === 'board' ? 'gates' : 'board');
  }, {signal});
  signal.addEventListener('abort', () => {
    board.remove(); nav.remove(); switcher.remove(); delete sheet.dataset.wall;
  }, {once:true});
  return {
    render(next) { data = next; show(current); },
    reset() { current = 'people'; group = []; }
  };
}
