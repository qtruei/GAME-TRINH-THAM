import { MYSTERY_CLUE_META } from '../gameplay/mysteryDeductionSystem.js';

// Only the two non-microscopic observations at the new game's wake position.
export function openEarlyInvestigation({ inspect, enter, signal, discoveredClues }) {
  const launch = document.createElement('button');
  launch.id = 'early-investigate';
  launch.textContent = 'Khám hiện trường ngay';
  const sheet = document.createElement('dialog');
  sheet.id = 'early-scene';
  sheet.setAttribute('aria-label', 'Hiện trường Nhà Ngang');
  sheet.innerHTML = `
    <header><strong>NHÀ NGANG · THÁNG MƯỜI 1941</strong><button data-back>Đóng</button></header>
    <p>Chí Phèo tỉnh dậy bên xác Lý Cường. Trước khi có người đến, ngươi muốn xem gì?</p>
    <nav><button data-id="clue-vet-dao-nguc">Chuôi dao</button>
      <button data-id="clue-vet-mau-ao-chi">Vạt áo và chén rượu</button></nav>
    <section hidden><img alt=""><article><strong></strong><nav></nav><p></p></article></section>
    <footer><span role="status"></span><button data-enter disabled>Đang tải làng 3D</button></footer>`;
  const find = s => sheet.querySelector(s);
  const status = find('span');
  const go = find('[data-enter]');
  let revision = 0;
  const images = [];
  function prime() {
    for (const image of images) image.loading = 'eager';
  }
  for (const button of sheet.querySelectorAll('[data-id]')) {
    const id = button.dataset.id;
    if (discoveredClues.has(id)) button.dataset.checked = 'true';
    const meta = MYSTERY_CLUE_META[id];
    const image = new Image();
    image.fetchPriority = 'high';
    image.loading = 'lazy';
    image.src = '/textures/clues/' + id + '.jpg';
    image.alt = button.textContent;
    images.push(image);

    button.onclick = () => {
      const result = inspect(id);
      if (!result.ok) {
        status.textContent = result.reason;
        return;
      }
      if (result.saved) {
        const request = ++revision;
        status.textContent = 'Đang lưu…';
        result.saved.then(ok => {
          if (request === revision) status.textContent = ok ? 'Đã lưu vào sổ tay' : 'Chưa lưu được ván';
        });
      }
      button.dataset.checked = 'true';
      find('section').hidden = false;
      find('img').replaceWith(image);
      find('article strong').textContent = meta.shortTitle;
      const tabs = find('article nav');
      tabs.replaceChildren(...meta.tabs.map(tab => {
        const item = document.createElement('button');
        item.textContent = tab.label;
        item.onclick = () => {
          for (const other of tabs.children) other.setAttribute('aria-pressed', String(other === item));
          find('article p').textContent = tab.text;
        };
        return item;
      }));
      tabs.firstChild.click();
    };
  }
  launch.onclick = () => { prime(); sheet.showModal(); };
  find('[data-back]').onclick = () => sheet.close();
  go.onclick = () => { dispose(); enter(); };
  const guard = event => {
    if (sheet.open) event.stopImmediatePropagation();
  };
  window.addEventListener('keydown', guard, true);
  function dispose() {
    signal.removeEventListener('abort', dispose);
    window.removeEventListener('keydown', guard, true);
    sheet.close();
    launch.remove();
    sheet.remove();
  }
  signal.addEventListener('abort', dispose, { once: true });
  document.body.append(sheet, launch);
  return {
    prime,
    roomReady(transfer) {
      go.disabled = false;
      go.textContent = 'Tiếp tục vào làng';
      go.onclick = transfer;
    },
    get open() { return sheet.open; },
    dispose,
    inspect(id) {
      sheet.showModal();
      find('[data-id="' + id + '"]').click();
    },
    progress(percent) { go.textContent = 'Đang tải làng 3D · ' + percent + '%'; },
    ready() {
      launch.remove();
      if (!sheet.open) return dispose();
      go.disabled = false;
      go.textContent = 'Vào làng';
      sheet.addEventListener('close', dispose, { once: true });
    }
  };
}
