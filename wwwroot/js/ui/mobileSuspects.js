// The dossier uses public village knowledge and the player's recorded words only.
const ties = {
  'npc-ba-ba': 'Vợ thứ ba của Bá Kiến, ở tả vu trong dinh.',
  'npc-doi-tao': 'Đứng đầu phe xóm Bắc, đối địch với nhà Bá Kiến.',
  'npc-tu-lang': 'Bạn rượu của Chí, làm thầy cúng ở miếu Thổ Thần.',
  'npc-lang-ky': 'Bốc thuốc cho dân làng ở phố chợ Vũ Đại.',
  'npc-lao-hac': 'Chủ cậu Vàng, thường sang tâm sự với ông Giáo.',
  'npc-ong-giao': 'Thầy đồ trong làng, người lão Hạc tin cậy.',
  'npc-lao-lai-do': 'Đưa khách qua sông Châu Giang, cả chuyến đêm.',
  'npc-ong-tu-dinh': 'Giữ đình và trông coi đồ tế lễ của làng.',
  'npc-ba-hang-nuoc': 'Bán nước và rượu nếp cho khách qua chợ.'
};
const marks = { suspect: 'Nghi vấn', cleared: 'Loại trừ', accused: 'Buộc tội' };

function add(parent, tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  parent.append(el);
  return el;
}

export function renderMobileSuspects({host,suspects,st,notes,setStamp,sound}) {
  if (!host || !suspects.length) return;
  const scroll = host.querySelector('.ms-roll')?.scrollTop || 0;
  const noteScroll = host.querySelector('.ms-paper')?.scrollTop || 0;
  host.classList.add('ms-gallery');
  host.replaceChildren();
  const roll = add(host, 'div', 'ms-roll');
  const detail = add(host, 'section', 'ms-folder');
  const portraitButtons = new Map();
  const markOf = id => st.suspectStamps?.[id] || 'suspect';
  function select(person) {
    const {id, name, img, role} = person;
    host.dataset.selected = id;
    for (const [key, btn] of portraitButtons) btn.setAttribute('aria-pressed', String(key === id));
    detail.replaceChildren();
    const body = add(detail, 'div', 'ms-paper');
    const cover = add(body, 'div', 'ms-cover');
    const portrait = add(cover, 'img', 'ms-portrait');
    portrait.src = img;
    portrait.alt = '';
    const bio = add(cover, 'div', 'ms-bio');
    add(bio, 'h3', 'ms-name', name);
    add(bio, 'p', 'ms-role', ties[id] || role);
    const note = notes.get(id) || notes.get('eco:' + id);
    const lines = note?.lines || (note?.line ? [note.line] : []);
    add(body, 'h4', 'ms-label', lines.length ? 'Lời khai · ' + lines.length : 'Chưa có lời khai');
    for (const line of [...lines].reverse()) add(body, 'p', 'ms-statement', line);
    const tools = add(detail, 'div', 'ms-marks');
    for (const [mark, title] of Object.entries(marks)) {
      const btn = add(tools, 'button', 'ms-seal', title);
      btn.dataset.stamp = mark;
      btn.setAttribute('aria-pressed', String(markOf(id) === mark));
      btn.addEventListener('click', () => {
        if (markOf(id) === mark) return;
        sound();
        setStamp(id, mark);
      });
    }
  }
  for (const person of suspects) {
    const {id, shortName, img} = person;
    const btn = add(roll, 'button', 'ms-card');
    portraitButtons.set(id, btn);
    btn.dataset.suspectId = id;
    btn.dataset.stamp = markOf(id);
    btn.setAttribute('aria-label', shortName + ', ' + marks[markOf(id)]);
    const picture = add(btn, 'img', 'ms-portrait');
    picture.src = img;
    picture.alt = '';
    add(btn, 'span', 'ms-caption', shortName);
    btn.addEventListener('click', () => {
      sound();
      select(person);
    });
  }
  select(suspects.find(p => p.id === host.dataset.selected) || suspects[0]);
  roll.scrollTop = scroll;
  detail.querySelector('.ms-paper').scrollTop = noteScroll;
}
