// Positions in the 640 × 400 drawing, independent of screen size and letterboxing.
const details = {
  'vet-dao-nguc': [[355,178,'Lưỡi dao bầu cong về phía mũi.'],[252,276,'Mép áo quanh vết rách khô ráo.']],
  'vet-mau-ao-chi': [[218,214,'Vệt máu quệt ngang thân áo.'],[486,314,'Dưới đáy chén vẫn đọng chút cặn.']],
  'sac-mat-tu-thi': [[238,84,'Đầu móng tay tím bầm.'],[482,224,'Vành môi cũng đã tím lại.']],
  'de-giay-kho': [[190,230,'Mép đế không dính bùn.'],[297,219,'Ba vòng chỉ gai còn khô, nhìn rõ từng mũi khâu.'],[405,210,'Trong rãnh đế cũng không có nước.'],[516,115,'Ngoài sân còn đọng nước mưa.']],
  'vet-hoen-tu-thi': [[392,176,'Một mảng tím sẫm trên lưng.'],[258,272,'Vệt hoen dừng ở vai áo.']],
  'tu-the-co-cung': [[462,162,'Khuỷu tay đã cứng lại.'],[344,274,'Một vệt dài chạy trên nền nhà.']],
  'dan-cho-ba-kien': [[456,186,'Con chó im mõm.'],[405,144,'Hai tai nó dựng lên nghe ngóng.']],
  'ba-la-ngon-bep': [[258,206,'Lá trong nồi đã nhừ thành bã.'],[456,238,'Có một chiếc chìa bằng đồng bên cạnh.']],
  'chi-to-hoa-hien': [[318,208,'Máu khô che màu sợi chỉ.'],[426,258,'Đầu sợi chỉ đã tưa ra.']],
  'khay-thuoc-phien': [[408,222,'Nhựa đen đặc còn bám trên khay.'],[292,206,'Trong bầu tẩu còn sái thuốc.']],
  'guoc-moc-ba-ba': [[472,262,'Bùn lẫn mảnh lá chuối kẹt dưới guốc.'],[228,204,'Quai guốc bọc nhung.']],
  'ao-lua-so-no-buong': [[238,276,'Phần gấu lụa bị rách.'],[452,112,'Dưới hũ gạo lộ ra một quyển sổ.']],
  'don-thuoc-lang-ky': [[304,206,'Trong thang có thục địa và kỷ tử.'],[516,196,'Thuốc được gói bằng giấy.']],
  'dong-bac-tu-lang': [[438,252,'Đếm được hai hào bạc.'],[240,238,'Bên cạnh tiền là một bầu rượu.']],
  'dau-chan-doi-tao': [[320,144,'Dấu giày nằm ngoài tường.'],[392,272,'Cỏ quanh dấu chân vẫn ướt.']],
  'goi-ba-lao-hac': [[305,196,'Lớp ngoài là giấy bản.'],[422,254,'Trong gói có ít bột màu trắng.']],
  'sach-duoc-ong-giao': [[208,198,'Sách mở ở trang viết về lá ngón.'],[446,214,'Mảnh giấy rách có chữ “chuộc vườn”.']],
  'vet-keo-ben-do': [[392,174,'Trên mái chèo có một vệt đỏ.'],[286,276,'Hai rãnh chạy song song trên đất.']],
  'vo-dao-hau-cung': [[256,174,'Trên giá còn trống một chỗ.'],[454,214,'Một dòng trong sổ bị cạo đi.']],
};
const washed = [[344,146,'Vệt máu đã tan.'],[398,236,'Sợi tơ bên dưới có màu hoa hiên.']];
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

export function setupMobilePlate({panel, frame, image, openNotebook, signal}) {
  const note = panel.querySelector('#inspector-body');
  const tools = document.createElement('div');
  tools.className = 'plate-tools';
  tools.innerHTML = '<button type="button" aria-label="Phóng to ký họa">＋</button><button type="button" aria-label="Thu nhỏ ký họa">−</button><button type="button">Mở sổ</button>';
  panel.append(tools);
  signal?.addEventListener('abort', () => tools.remove(), {once:true});
  const [plus, minus, book] = tools.children;
  const fingers = new Map();
  let regions = [], original = '', scale = 1, x = 0, y = 0, start = null;
  const active = () => panel.matches('html.is-mobile-touch #inspector-panel.has-specimen:not(.hidden)');
  const center = () => {
    const [a,b = a] = fingers.values();
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, size:Math.max(1, Math.hypot(a.x-b.x,a.y-b.y))};
  };
  function draw() {
    const w = frame.clientWidth, h = frame.clientHeight;
    const unit = Math.min(w / 640, h / 400);
    x = clamp(x, Math.max(0,(640 * unit * scale - w)/2));
    y = clamp(y, Math.max(0,(400 * unit * scale - h)/2));
    image.style.setProperty('--plate-transform',`translate3d(${x}px,${y}px,0) scale(${scale})`);
    minus.disabled = scale <= 1;
    plus.disabled = scale >= 5;
    frame.setAttribute('aria-pressed', String(scale > 1));
  }
  function zoom(next, before, after) {
    const ratio = Math.max(1,Math.min(5,next)) / scale;
    const box = frame.getBoundingClientRect();
    const cx = box.left + box.width/2, cy = box.top + box.height/2;
    x = ((x + cx - before.x) * ratio) + after.x - cx;
    y = ((y + cy - before.y) * ratio) + after.y - cy;
    scale *= ratio;
    draw();
  }
  function changeScale(factor) {
    const b = frame.getBoundingClientRect();
    const c = {x:b.left+b.width/2,y:b.top+b.height/2};
    zoom(scale * factor,c,c);
  }
  plus.onclick = () => changeScale(1.6);
  minus.onclick = () => changeScale(1/1.6);
  book.onclick = () => openNotebook(note.textContent === original ? '' : note.textContent);
  frame.addEventListener('keydown', e => {
    if (active() && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      changeScale(scale > 1 ? 1/scale : 2);
    }
  }, {signal});
  function inspect(point) {
    const rect = image.getBoundingClientRect();
    const unit = Math.min(rect.width/640, rect.height/400);
    const u = (point.x - rect.left - rect.width/2)/unit + 320;
    const v = (point.y - rect.top - rect.height/2)/unit + 200;
    let best = 95, observation = '';
    for (const [a,b,text] of regions) {
      const distance = Math.hypot(u-a,v-b);
      if (distance < best) { best = distance; observation = text; }
    }
    note.textContent = observation && note.textContent !== observation ? observation : original;
    book.textContent = note.textContent === original ? 'Mở sổ' : 'Ghi vào sổ';
    note.scrollIntoView({block:'nearest'});
    if (scale === 1 && u >= 0 && v >= 0 && u <= 640 && v <= 400) zoom(1.75,point,point);
  }
  frame.addEventListener('pointerdown', e => {
    if (!active() || fingers.size >= 2) return;
    frame.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    start = fingers.size === 1 ? center() : null;
  }, {signal});
  frame.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return;
    const prev = center();
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const now = center();
    if (start && Math.hypot(now.x-start.x,now.y-start.y) > 7) start = null;
    zoom(scale * now.size/prev.size,prev,now);
  }, {signal});
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    frame.addEventListener(type,e => {
      if (!fingers.delete(e.pointerId)) return;
      if (start && type === 'pointerup' && active()) inspect(start);
      start = null;
    }, {signal});
  }
  return ({clueId, title, washedSilk, keepCurrentTab}) => {
    if (!active()) return;
    fingers.clear();
    start = null;
    if (!keepCurrentTab) { scale = 1; x = y = 0; }
    regions = washedSilk && clueId === 'clue-chi-to-hoa-hien' ? washed : details[clueId.replace(/^clue-/,'')] || [];
    image.alt = title;
    frame.setAttribute('aria-label','Khám nghiệm ' + title);
    const first = panel.querySelector('.inspector-tab-btn');
    if (clueId === 'clue-de-giay-kho' && first?.classList.contains('is-active')) {
      note.textContent = 'Đôi giày của Lý Cường. Ngoài sân còn đọng nước mưa.';
    }
    original = note.textContent;
    book.textContent = 'Mở sổ';
    draw();
  };
}
