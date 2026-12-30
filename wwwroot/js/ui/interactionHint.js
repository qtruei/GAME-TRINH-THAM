// Keep presentation independent of the input handler. The picker reuses its result
// object, so compare the underlying world item and action, never the wrapper.
export function createInteractionHint() {
  let target, action, since, leftAt;
  function reset() {
    target = null;
    action = '';
    since = leftAt = null;
  }
  reset();
  return {
    reset,
    visible(candidate, now) {
      if (!candidate) {
        leftAt ??= now;
        return false;
      }
      if (candidate.item !== target || candidate.label !== action ||
          (leftAt !== null && (leftAt - since < 300 || now - leftAt >= 400))) {
        target = candidate.item;
        action = candidate.label;
        since = now;
      }
      leftAt = null;
      const age = now - since;
      return age >= 300 && age < 2300;
    },
  };
}

export function shortHotspot(c) {
  const id = c.id || '';
  if (c.isKilnCrimeWall || /crime-wall|brick-wall|tuong-pha-an|tuong-lo-gach|kiln-wall/i.test(id)) return 'Xem tường';
  if (c.isChaoHanhPot || /chao-hanh|kiln-chao/i.test(id)) return 'Ăn cháo';
  if (c.isKilnStrawBed || /straw-bed|o-rom|kiln-bed|kiln-rest/i.test(id)) return 'Nghỉ 6 giờ';
  if (/wine-jar-refill|bau-ruou-bo/i.test(id)) return 'Lấy rượu';
  if (/rice-bait-bowl|com-nguoi-bo/i.test(id)) return 'Lấy cơm';
  if (c.isCourtyardConfrontation || /confrontation-ba-kien/.test(id)) return 'Đối chất';
  return 'Xem xét';
}

export function shortConversation(n) {
  const name = (n.speaker || n.role || '').split(/[·(—,]/)[0].trim();
  return name && name.length <= 20 ? 'Hỏi ' + name : 'Trò chuyện';
}
