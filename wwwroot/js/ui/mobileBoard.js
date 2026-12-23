// Player annotations only. The evidence and verdict systems never consume these links.
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
let sizeObserver;
export function renderMobileBoard({host, suspects, clues, sound, onGroup, boardState, saveBoard}) {
  host.classList.add('thread-board');
  host.innerHTML = `
    <div class="thread-window">
      <div class="thread-world">
        <svg aria-hidden="true"></svg>
      </div>
    </div>
    <div class="thread-bar">
      <span role="status"></span>
      <button type="button" data-act="group">Đối chiếu</button>
      <button type="button" data-act="home">Về đầu</button>
      <button type="button" data-act="undo">Gỡ dây</button>
      <button type="button" data-act="clear">Gỡ hết</button>
    </div>`;
  const stage = host.querySelector('.thread-window');
  const world = stage.firstElementChild;
  const svg = world.querySelector('svg');
  const bar = host.querySelector('.thread-bar');
  const status = bar.querySelector('span');
  const data = boardState || {points:{}, links:[], x:0, y:0};
  const cards = new Map();
  const groupButton = bar.querySelector('[data-act="group"]');
  groupButton.hidden = !onGroup;
  function group() {
    const root = selected || data.links.at(-1)?.[0];
    const linked = new Set([root]);
    for (const id of linked) {
      for (const [a,b] of data.links) {
        if (id===a) linked.add(b);
        if (id===b) linked.add(a);
      }
    }
    return clues.filter(c=>linked.has(c.id)).map(c=>c.id);
  }
  let selected = '', confirming = false;
  const save = () => saveBoard?.(data);

  // Neighbouring rows are independent of which suspect a clue might implicate.
  const rows = Math.max(Math.ceil(suspects.length/5), Math.ceil(clues.length/5), 1);
  const width = 640, height = Math.max(500, rows * 234 + 45);
  const initialZoom = () => clamp((stage.clientHeight || 244)/244,0.69,1);
  data.zoom ??= initialZoom();
  const ids = new Set([...clues,...suspects].map(item=>item.id));
  for (const id of Object.keys(data.points)) {
    const point = data.points[id];
    if (!ids.has(id) || !Array.isArray(point) || point.length!==2 || !point.every(Number.isFinite) ||
        point[0]<4 || point[0]>width-110 || point[1]<4 || point[1]>height-106) delete data.points[id];
  }
  world.style.width = width + 'px';
  world.style.height = height + 'px';
  function place(id) {
    const [x,y] = data.points[id];
    cards.get(id).style.transform = `translate(${x}px,${y}px) rotate(${(id.length % 5)-2}deg)`;
  }
  function add(list, portrait) {
    list.forEach(({id,title,shortName,img}, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'thread-card' + (portrait ? ' portrait' : '');
      card.dataset.key = id;
      card.setAttribute('aria-pressed','false');
      const image = document.createElement('img');
      image.src = img;
      image.alt = '';
      image.draggable = false;
      const name = document.createElement('span');
      name.textContent = shortName || title;
      card.append(image,name);
      world.append(card);
      cards.set(id,card);
      if (!data.points[id]) {
        let x = 14 + (i%5)*125, y = 14 + 234*Math.floor(i/5) + (portrait ? 0 : 117);
        // A moved card can occupy the default spot for newly collected evidence.
        for (let step = 0; step < rows*10 && Object.values(data.points).some(
          ([a,b]) => Math.abs(x-a)<105 && Math.abs(y-b)<97
        ); step++) {
          x = 14 + (step%5)*125;
          y = 14 + 117*Math.floor(step/5);
        }
        data.points[id] = [x,y];
      }
      place(id);
      card.addEventListener('click', e => {
        if (e.detail === 0) choose(id); // keyboard / assistive activation
      });
    });
  }
  add(suspects,true);
  add(clues,false);
  data.links = data.links.filter(p => Array.isArray(p) && p.length===2 && p.every(id=>cards.has(id)));
  function draw() {
    svg.replaceChildren();
    for (const [a,b] of data.links) {
      const [x,y] = data.points[a], [u,v] = data.points[b];
      const line = document.createElementNS('http://www.w3.org/2000/svg','path');
      line.setAttribute('d',`M${x+53},${y+5} Q${(x+u)/2+53},${(y+v)/2+21} ${u+53},${v+5}`);
      svg.append(line);
    }
  }
  function update(commit = true) {
    for (const [id,card] of cards) card.setAttribute('aria-pressed',String(selected===id));
    bar.querySelector('[data-act="clear"]').textContent = confirming ? 'Gỡ thật?' : 'Gỡ hết';
    bar.querySelector('[data-act="clear"]').disabled = !data.links.length;
    bar.querySelector('[data-act="undo"]').disabled = !data.links.length;
    groupButton.disabled = group().length<2;
    status.textContent = confirming ? 'Gỡ tất cả dây?' : selected ? 'Chạm thẻ thứ hai' : 'Chạm hai thẻ để nối dây';
    draw();
    if (commit) save();
  }
  function choose(id) {
    confirming = false;
    if (!selected) selected = id;
    else {
      if (selected !== id) {
        const i = data.links.findIndex(pair=>pair.includes(selected) && pair.includes(id));
        if (i < 0) data.links.push([selected,id]);
        else data.links.splice(i,1);
      }
      selected = '';
    }
    sound?.();
    update();
  }
  function paint() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const extra = stage.clientWidth-width*data.zoom;
    data.x = extra>0 ? extra/2 : clamp(data.x,extra,0);
    data.y = clamp(data.y, Math.min(0,stage.clientHeight-height*data.zoom), 0);
    world.style.transform = `translate(${data.x}px,${data.y}px) scale(${data.zoom})`;
  }
  bar.addEventListener('click', e => {
    const action = e.target.dataset.act;
    if (!action) return;
    if (action==='group') return onGroup?.(group());
    selected = '';
    if (action==='undo') data.links.pop();
    if (action==='home') {
      Object.assign(data,{x:0,y:0,zoom:initialZoom()});
      paint();
    }
    if (action==='clear' && confirming) data.links = [];
    confirming = action==='clear' && !confirming;
    sound?.();
    update();
  });

  const pointers = new Map();
  let drag;
  function gesture() {
    const [a,b] = pointers.values();
    const rect = stage.getBoundingClientRect();
    return {
      x:(b ? (a.x+b.x)/2 : a.x)-rect.left,
      y:(b ? (a.y+b.y)/2 : a.y)-rect.top,
      distance:b ? Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)) : 1
    };
  }
  function begin(id, moved) {
    drag = {id,moved,...gesture(),zoom:data.zoom,ox:data.x,oy:data.y,point:data.points[id]};
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button!==0) return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (pointers.size===1) begin(e.target.closest('.thread-card')?.dataset.key,false);
    else begin(null,true);
  });
  stage.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const {x,y,distance} = gesture();
    const dx=x-drag.x, dy=y-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<6) return;
    drag.moved = true;
    if (drag.id) {
      data.points[drag.id] = [
        clamp(drag.point[0]+dx/data.zoom,4,width-110),
        clamp(drag.point[1]+dy/data.zoom,4,height-106)
      ];
      place(drag.id);
      draw();
    } else {
      data.zoom = clamp(drag.zoom*distance/drag.distance,0.55,2.4);
      data.x = x-(drag.x-drag.ox)*data.zoom/drag.zoom;
      data.y = y-(drag.y-drag.oy)*data.zoom/drag.zoom;
      paint();
    }
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (drag.id && drag.moved) {
      const [x,y] = data.points[drag.id];
      const other = [...cards.keys()].find(id => id!==drag.id &&
        Math.abs(x-data.points[id][0])<65 && Math.abs(y-data.points[id][1])<65);
      if (other) {
        data.points[drag.id] = data.points[other];
        data.points[other] = drag.point;
        place(drag.id);
        place(other);
        draw();
      }
    }
    if (pointers.size) begin(null,true);
    else if (!drag.moved && e.type==='pointerup' && drag.id) choose(drag.id);
    else {
      if (!drag.moved) { selected=''; confirming=false; update(); }
      save();
    }
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) stage.addEventListener(type,end);
  sizeObserver?.disconnect();
  sizeObserver = new ResizeObserver(paint);
  sizeObserver.observe(stage);
  paint();
  update(false);
}
