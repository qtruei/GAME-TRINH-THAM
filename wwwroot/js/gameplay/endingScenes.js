// Three beats per verdict. Cast order also determines the two close-ups.
export function endingScene(id, story, accused) {
  const rescued = story.ledger === 'surrendered';
  const together = story.ally === 'thi' && story.metAlly;
  const teacher = accused === 'npc-ong-giao';
  const patsy = accused && accused !== 'npc-ba-ba' ? accused.replace(/^npc-/, '') : 'chi';
  const names = { 'tu-lang': 'Tự Lãng', 'lang-ky': 'Thầy Lang Ký', 'ong-tu-dinh': 'Ông Từ',
    'ba-hang-nuoc': 'Bà Hàng Nước', 'lao-lai-do': 'Lão Lái Đò', chi: 'Chí Phèo' };
  const patsySpeakerId = patsy === 'chi' ? 'chi-pheo' : `npc-${patsy}`;
  switch (id) {
    case 'public-trial':
      return { place: 'Sân dinh họ Bá', title: 'Chất vấn công khai', set: 'court',
        cast: ['chi', 'ba-kien'], prop: 'paper',
        voiceLines: [
          ['trial-open-0', 'npc-ba-kien'],
          ['trial-open-1', 'chi-pheo'],
          ['trial-open-2', 'narrator'],
        ],
        lines: [
          ['Bá Kiến', 'Ai đánh trống giữa đêm thế hả?'],
          ['Chí Phèo', 'Tôi, Chí Phèo đây. Xin cụ đọc cho cả làng nghe!'],
          ['Sân dinh', 'Tiếng xì xào lắng xuống. Trên bàn là tờ cáo trạng.']
        ] };
    case 'ending-1-true':
      return { place: 'Sân dinh họ Bá', title: 'Bi kịch lương thiện', set: 'court',
        cast: ['chi', 'ba-kien'], prop: rescued ? 'coins' : 'fire',
        voiceLines: rescued ? [
          ['ending-1-rescue-0', 'npc-ba-kien'],
          ['ending-1-rescue-1', 'chi-pheo'],
          ['ending-1-rescue-2', 'chi-pheo'],
        ] : [
          ['ending-1-keep-0', 'npc-ba-kien'],
          ['ending-1-keep-1', 'chi-pheo'],
          ['narrator-ending-1', 'narrator'],
        ],
        lines: rescued ? [
          ['Bá Kiến', 'Cầm lấy. Chuyện đêm nay, để nó chết ở sân này.'],
          ['Chí Phèo', 'Tôi đã giao sổ để cứu Thị. Còn miệng tôi thì ông không mua được.'],
          ['Chí Phèo', 'Thôi. Tôi về ăn cháo.']
        ] : [
          ['Bá Kiến', 'Đưa sổ đây. Từ nay mày đứng bên tay phải ông.'],
          ['Chí Phèo', 'Tên người ta kín từng trang. Ông định viết thêm tên tôi vào đâu?'],
          ['Sân dinh', 'Gió trở chiều. Tàn giấy bay ngược về phía cụ Bá.']
        ] };
    case 'ending-2-secret':
      return { place: 'Châu Giang · Rạng đông', title: 'Liên minh bóng tối', set: 'river',
        cast: ['chi', together ? 'thi-no' : 'lao-lai-do'], prop: 'coins',
        voiceLines: together ? [
          ['ending-2-thi-0', 'npc-thi-no'],
          ['ending-2-thi-1', 'chi-pheo'],
          ['narrator-ending-2', 'narrator'],
        ] : [
          ['ending-2-solo-0', 'npc-lao-lai-do'],
          ['ending-2-solo-1', 'chi-pheo'],
          ['narrator-ending-2', 'narrator'],
        ],
        lines: [[together ? 'Thị Nở' : 'Lão Lái Đò', together ? 'Họ trả anh bao nhiêu mà anh im từ nãy đến giờ?' : 'Còn đợi ai nữa không, anh Chí?'],
          ['Chí Phèo', together ? 'Đủ để mình đi. Đừng hỏi nữa.' : 'Không. Bạc đủ rồi, chèo đi.'],
          ['Châu Giang', 'Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng.']] };
    case 'ending-3-bad':
      return { place: 'Đường lên phủ', title: 'Oan hồn Lò Gạch', set: 'gate',
        cast: ['chi', 'truong-tuan'], prop: 'stocks',
        voiceLines: [
          ['ending-3-0', 'npc-truong-tuan'],
          ['ending-3-1', 'chi-pheo'],
          ['narrator-ending-3', 'narrator'],
        ],
        lines: [['Trương Tuần', 'Khóa gông! Đừng để nó ngoái lại.'],
          ['Chí Phèo', 'Cho tôi nhìn về cái lò một lần thôi.'],
          ['Cuối đường làng', 'Sau lũy tre, ngọn đèn của Thị vẫn chưa tắt.']] };
    case 'ending-4-muon-dao':
      return { place: 'Tả vu · Dinh Bá Kiến', title: 'Cáo già mượn dao', set: 'court',
        cast: ['doi-tao', 'ba-kien'], prop: 'seal',
        voiceLines: [
          ['ending-4-0', 'npc-ba-kien'],
          ['ending-4-1', 'npc-doi-tao'],
          ['narrator-ending-4', 'narrator'],
        ],
        lines: [['Bá Kiến', 'Chính thằng Chí đã chỉ đích danh ông. Còn chối gì nữa?'],
          ['Đội Tảo', 'Dấu chân ở ngoài tường. Có dấu nào bước qua cửa không?'],
          ['Tả vu', 'Cụ Bá đóng triện. Sau bức mành, Bà Ba khẽ thở ra.']] };
    case 'ending-5-xom-ngheo':
      return { place: 'Xóm nghèo · Trước giờ chợ', title: 'Nước mắt xóm nghèo', set: 'hut',
        cast: [teacher ? 'ong-giao' : 'lao-hac', teacher ? 'lao-hac' : 'ong-giao'], prop: 'bowl',
        voiceLines: teacher ? [
          ['ending-5-teacher-0', 'npc-lao-hac'],
          ['ending-5-teacher-1', 'npc-ong-giao'],
          ['narrator-ending-5', 'narrator'],
        ] : [
          ['ending-5-hac-0', 'npc-ong-giao'],
          ['ending-5-hac-1', 'npc-lao-hac'],
          ['narrator-ending-5', 'narrator'],
        ],
        lines: [teacher ? ['Lão Hạc', 'Ông giáo đi rồi, ai dạy chữ cho lũ trẻ?'] : ['Ông Giáo', 'Lão cứ để tôi giữ hộ mảnh vườn.'],
          teacher ? ['Ông Giáo', 'Nhờ lão cất hộ chồng vở. Chiều nay chúng nó còn đến.'] : ['Lão Hạc', 'Nó có về, ông đừng bảo nó người ta bắt tôi vì tội gì.'],
          ['Xóm nghèo', 'Bát cơm nguội dần. Ngoài ngõ, tiếng mõ mỗi lúc một gần.']] };
    case 'ending-6-the-mang':
      return { place: 'Sân đình · Sau lời buộc tội', title: 'Con tốt thế mạng', set: 'gate',
        cast: [patsy, 'ba-ba'], prop: 'paper',
        voiceLines: [
          ['ending-6-0', 'npc-ba-ba'],
          [patsy === 'chi' ? 'ending-6-chi-1' : 'ending-6-patsy-1', patsy === 'chi' ? 'chi-pheo' : patsySpeakerId],
          ['narrator-ending-6', 'narrator'],
        ],
        lines: [['Bà Ba', 'Một tờ cáo trạng như thế, ai dám tin?'],
          [names[patsy] || 'Người bị gọi tên', patsy === 'chi' ? 'Tôi đã thấy… Chỉ là tôi chưa chứng minh được.' : 'Tôi giấu một chuyện. Tôi có giết người đâu!'],
          ['Sân đình', 'Mọi con mắt dồn về phía người bị gọi tên. Bà Ba lùi vào bóng tối.']] };
    case 'ending-7-escape':
      return { place: 'Bến Châu Giang · Canh năm', title: 'Kẻ trốn chạy', set: 'river',
        cast: ['chi', 'lao-lai-do'], prop: 'oar',
        voiceLines: [
          ['ending-7-0', 'npc-lao-lai-do'],
          ['ending-7-1', 'chi-pheo'],
          ['narrator-ending-7', 'narrator'],
        ],
        lines: [['Lão Lái Đò', 'Qua khúc quanh kia là không thấy làng nữa đâu.'],
          ['Chí Phèo', 'Lão cứ chèo. Đừng gọi tên tôi.'],
          ['Bờ bên kia', 'Tiếng mõ tắt từ lâu. Chí vẫn nghe tiếng người gọi mình là kẻ giết người.']] };
    default: return null;
  }
}
