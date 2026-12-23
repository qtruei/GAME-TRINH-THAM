// Each line of questioning needs two independent observations. Order is irrelevant.
const knife = 'clue-vet-dao-nguc', shirt = 'clue-vet-mau-ao-chi', face = 'clue-sac-mat-tu-thi';
const shoes = 'clue-de-giay-kho', back = 'clue-vet-hoen-tu-thi', floor = 'clue-tu-the-co-cung';
const dogs = 'clue-dan-cho-ba-kien', ash = 'clue-ba-la-ngon-bep', thread = 'clue-chi-to-hoa-hien';
const pipe = 'clue-khay-thuoc-phien', clogs = 'clue-guoc-moc-ba-ba', silk = 'clue-ao-lua-so-no-buong';
const coins = 'clue-dong-bac-tu-lang', prints = 'clue-dau-chan-doi-tao', powder = 'clue-goi-ba-lao-hac';
const book = 'clue-sach-duoc-ong-giao', herbs = 'clue-don-thuoc-lang-ky', pier = 'clue-vet-keo-ben-do';
const rack = 'clue-vo-dao-hau-cung';

const cases = {
  'npc-ong-tu-dinh': {
    topics: ['Tiền hương hỏa', 'Việc cho mượn đồ thờ', 'Giờ đánh mõ'],
    links: [[1, rack, knife]],
  },
  'npc-ba-ba': {
    topics: ['Đêm hầu cụ Bá', 'Việc thu nợ', 'Ai đã xuống Nhà Ngang'],
    links: [[0, pipe, clogs], [2, thread, silk], [2, thread, clogs]],
  },
  'npc-doi-tao': {
    topics: ['Chuyện tranh chức', 'Món nợ của Lý Cường', 'Người ngoài bờ tường'],
    links: [[2, prints, dogs], [2, prints, shoes]],
  },
  'npc-tu-lang': {
    topics: ['Người sai đi nhắn', 'Chuyện vay tiền', 'Giờ tan cuộc rượu'],
    links: [[0, coins, shirt]],
  },
  'npc-lang-ky': {
    topics: ['Lần bắt mạch cuối', 'Thang thuốc sau khi rời tiệm', 'Giờ giao thuốc'],
    links: [[1, herbs, ash], [1, face, ash], [1, herbs, face]],
  },
  'npc-lao-hac': {
    topics: ['Chuyện bán vườn', 'Tiếng động ngoài ngõ', 'Gói giấy dùng cho ai'],
    links: [[2, powder, dogs], [2, powder, face]],
  },
  'npc-ong-giao': {
    topics: ['Cuốn sách mượn của ai', 'Việc sang nhà cụ Bá', 'Giờ tắt đèn'],
    links: [[1, book, dogs]],
  },
  'npc-lao-lai-do': {
    topics: ['Thứ được kéo xuống đò', 'Tiền công chở khách', 'Giờ rời bến'],
    links: [[0, pier, shoes], [0, pier, back], [0, pier, floor]],
  },
  'npc-ba-hang-nuoc': {
    topics: ['Giờ dọn hàng', 'Ai còn nợ tiền trà', 'Vò rượu bán cho ai'],
    links: [[2, coins, shirt]],
  },
};

export function witnessTopics(id) {
  return cases[id]?.topics.slice() || [];
}

export function supportsChallenge(id, topic, first, second, experiments) {
  if ((first === thread || second === thread) && !experiments.has('wash_silk_thread')) return false;
  return cases[id]?.links.some(([index, a, b]) =>
    topic === index && ((first === a && second === b) || (first === b && second === a))) || false;
}
