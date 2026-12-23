export const M13 = 'clue-ao-lua-so-no-buong';
export const newStory = () => ({
  opening: null, ally: null, route: null, priority: null, ledger: 'unseen',
  metAlly: false, metTao: false, ferryman: false
});

export function storyStep(story, pinned) {
  if (pinned.has(M13) && story.ledger === 'held' && !story.priority) return 'priority';
  return null;
}

export const choices = {
  opening: ['inspect', 'flee'], ally: ['thi', 'lang'],
  route: ['dinh', 'tao'], priority: ['rescue', 'keep']
};

export const storyScreens = {
  priority: ['Chiếc khăn của Thị', 'Một tên tuần đinh thả chiếc khăn xuống trước mặt Chí. “Đưa sổ đây. Tao thả nó.”',
    [['rescue', 'Đưa sổ cho hắn'], ['keep', 'Giấu sổ vào vạt áo']]],
};

export function createStoryDialog(signal) {
  const dialog = document.createElement('dialog');
  dialog.id = 'story-choice';
  dialog.setAttribute('aria-labelledby', 'story-heading');
  const style = document.createElement('style');
  style.textContent = `
    #story-choice{width:min(92vw,480px);max-height:88dvh;box-sizing:border-box;margin:auto;padding:clamp(16px,4vw,30px);
      border:1px solid #9f7945;border-radius:6px;background:linear-gradient(140deg,#272018,#151512);color:#eee1c8;
      font:400 15px/1.6 var(--font-sans);box-shadow:0 18px 60px #000a;overflow:auto;touch-action:pan-y;pointer-events:auto}
    #story-choice::backdrop{background:#080907b8}
    #story-choice h2{font: 700 clamp(20px,3vw,24px)/1.4 var(--font-serif);color:#eaca8c;margin:0 0 12px}
    #story-choice p{margin:0 0 18px}
    #story-choice button{font:600 14px/1.5 var(--font-sans);color:#ffe6ae;display:block;background:#392e21;
      border:1px solid #765735;padding:11px 14px;width:100%;text-align:left;border-radius:4px;margin-top:8px;cursor:pointer}
    #story-choice small{display:block;color:#e5d8be;font:14px/1.45 var(--font-sans);margin-top:3px}
    #story-choice button:is(:hover,:focus-visible){background:#57412a;outline:1px solid #eaca8c}
  `;
  document.head.append(style);
  document.body.append(dialog);
  signal?.addEventListener('abort', () => { dialog.remove(); style.remove(); });
  dialog.oncancel = event => event.preventDefault();
  function show([title, body, options], accept) {
    const heading = document.createElement('h2'), text = document.createElement('p');
    heading.id = 'story-heading';
    heading.textContent = title;
    text.textContent = body;
    dialog.replaceChildren(heading, text);
    for (const [id, label, detail] of options) {
      const button = document.createElement('button');
      button.textContent = label;
      if (detail) {
        const description = document.createElement('small');
        description.textContent = detail;
        button.append(description);
      }
      button.onclick = () => { dialog.close(); accept(id); };
      dialog.append(button);
    }
    dialog.showModal();
  }
  return { show, get open() { return dialog.open; } };
}
