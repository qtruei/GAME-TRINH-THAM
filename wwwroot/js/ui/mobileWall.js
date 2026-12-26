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
  let current = 'people', data, group = [], releaseBoard;
  const picker = document.createElement('dialog');
  picker.className = 'mw-picker';
  picker.setAttribute('aria-label','Chọn ký họa đối chiếu');
  picker.innerHTML = `
    <div class="mw-picker-head"><strong></strong><span role="status"></span></div>
    <div class="mw-choices"></div>
    <div class="mw-picker-actions">
      <button type="button" class="mw-cancel">Quay lại</button>
      <button type="button" class="mw-use"></button>
    </div>`;
  sheet.append(picker);
  const cancel = picker.querySelector('.mw-cancel');
  cancel.onclick = () => picker.close();
  picker.addEventListener('keydown', e => {
    if (e.key === 'Escape') e.stopPropagation();
  });
  function pick(ids, currentPicks, apply) {
    const replacing = currentPicks.length > 0;
    const chosen = new Set(currentPicks);
    const list = picker.querySelector('.mw-choices');
    const status = picker.querySelector('[role=status]');
    const confirm = picker.querySelector('.mw-use');
    picker.querySelector('strong').textContent = replacing ? 'Sửa bản nháp' : 'Chọn tối đa 3 ký họa';
    confirm.classList.toggle('mw-apply', replacing);
    confirm.textContent = replacing ? 'Cập nhật bản nháp' : 'Dùng lựa chọn';
    list.replaceChildren();
    function refresh() {
      status.textContent = `Đã chọn ${chosen.size}/3`;
      confirm.disabled = !chosen.size;
      for (const btn of list.children) {
        const active = chosen.has(btn.dataset.key);
        btn.setAttribute('aria-pressed', String(active));
        btn.disabled = chosen.size >= 3 && !active;
      }
    }
    for (const id of new Set([...currentPicks, ...ids])) {
      const clue = data.clues.find(c => c.id === id);
      if (!clue) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mw-pick';
      btn.dataset.key = id;
      const img = document.createElement('img');
      img.src = clue.img;
      img.alt = '';
      const label = document.createElement('span');
      label.textContent = clue.title;
      btn.append(img,label);
      if (currentPicks.includes(id)) {
        const stamp = document.createElement('small');
        stamp.textContent = 'Bản nháp';
        btn.append(stamp);
      }
      btn.onclick = () => {
        if (chosen.has(id)) chosen.delete(id);
        else if (chosen.size < 3) chosen.add(id);
        refresh();
      };
      list.append(btn);
    }
    confirm.onclick = () => {
      picker.close();
      apply([...chosen]);
    };
    refresh();
    picker.showModal();
    list.scrollLeft = 0;
  }
  function release() {
    releaseBoard?.();
    releaseBoard = null;
    if (picker.open) picker.close();
  }
  const visibility = new MutationObserver(() => {
    if (modal.classList.contains('hidden')) release();
  });
  visibility.observe(modal,{attributes:true,attributeFilter:['class']});
  function show(key) {
    release();
    current = key;
    sheet.dataset.wall = key;
    for (const el of nav.children) {
      el.setAttribute('aria-pressed', String(el.dataset.section === (key === 'gates' ? 'board' : key)));
    }
    switcher.textContent = key === 'gates' ? 'Về bảng dây' : 'Mắt xích';
    if (key === 'board') {
      releaseBoard = renderMobileBoard({host:board, ...data, sound:() => audio.playWallSound(),
        saveBoard(value) { data.boardState = value; data.saveBoard(value); },
        onGroup(ids) {
          const use = selection => {
            group = selection;
            show('gates');
          };
          if (ids.length > 3) pick(ids, [], use);
          else use(ids);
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
        const slots = [...row.querySelectorAll('select')];
        const apply = picks => {
          // Keep confirmed entries in their original slots and fill only vacancies.
          const previous = slots.map(s => s.value);
          const retained = previous.map((value,i) =>
            value && picks.includes(value) && previous.indexOf(value) === i ? value : '');
          const added = picks.filter(id => !retained.includes(id));
          slots.forEach((select, i) => {
            const value = retained[i] || added.shift() || '';
            if (value === select.value) return;
            select.value = value;
            select.dispatchEvent(new Event('change'));
          });
          audio.playPaperRustle();
        };
        btn.onclick = () => {
          const draft = slots.map(s => s.value).filter(Boolean);
          const merged = [...new Set([...draft,...group])];
          if (merged.length > slots.length) pick(group, draft, apply);
          else apply(merged);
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
    release();
    visibility.disconnect();
    picker.remove(); board.remove(); nav.remove(); switcher.remove(); delete sheet.dataset.wall;
  }, {once:true});
  return {
    render(next) { data = next; show(current); },
    reset() { release(); current = 'people'; group = []; }
  };
}
