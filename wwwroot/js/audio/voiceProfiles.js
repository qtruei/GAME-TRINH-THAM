/**
 * Vietnamese Voice & Dialogue Profiles for Làng Vũ Đại 3D (1941 Northern Vietnamese Detective/Horror).
 * Defines vocal character, Edge TTS synthesis voice, SpeechSynthesis fallback tuning,
 * warm/de-sibilated Web Audio BiquadFilter EQ shaping, natural post-line pauses,
 * and 2D vs 3D HRTF spatial routing.
 */

export const SPEAKER_ID_ALIASES = Object.freeze({
  'npc-lai-do': 'npc-lao-lai-do',
  'npc-ong-tu': 'npc-ong-tu-dinh',
  'npc-ba-chu-quan': 'npc-ba-hang-nuoc',
  'chi_pheo': 'chi-pheo',
  'truong-tuan': 'npc-truong-tuan',
  'watchman': 'npc-truong-tuan',
  'narrator-vn': 'narrator',
});

/**
 * @typedef {Object} VoiceEqConfig
 * @property {number} lowGainDb   Lowshelf warmth gain in dB (~190 Hz)
 * @property {number} midFreq     Peaking filter center frequency in Hz
 * @property {number} midGainDb   Peaking filter gain in dB
 * @property {number} highGainDb  Highshelf gain in dB (~3200 Hz, gentle roll-off for warmth)
 */

/**
 * @typedef {Object} VoiceProfile
 * @property {string} id
 * @property {string} name
 * @property {string} role
 * @property {string} toneDesc
 * @property {'male' | 'female'} gender
 * @property {'vi-VN-NamMinhNeural' | 'vi-VN-HoaiMyNeural'} edgeVoice
 * @property {number} pitch
 * @property {number} rate
 * @property {number} pauseAfterMs  Default natural trailing pause (ms) after this speaker finishes a line
 * @property {VoiceEqConfig} eq
 * @property {boolean} spatial
 */

/** @type {Readonly<Record<string, VoiceProfile>>} */
export const VOICE_PROFILES = Object.freeze({
  narrator: Object.freeze({
    id: 'narrator',
    name: 'Người Dẫn Chuyện',
    role: 'Dẫn truyện & kết cục Vũ Đại Kỳ Án',
    toneDesc: 'Nam trung trầm, khàn, chậm rãi, lạnh lẽo, âm sắc kể chuyện đêm kinh dị',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.84,
    rate: 0.86,
    pauseAfterMs: 650,
    eq: Object.freeze({ lowGainDb: 4.0, midFreq: 1050, midGainDb: -1.2, highGainDb: -2.8 }),
    spatial: false,
  }),
  'chi-pheo': Object.freeze({
    id: 'chi-pheo',
    name: 'Chí Phèo',
    role: 'Nhân vật chính — Kẻ bị vu oan giữa đêm Canh Tư',
    toneDesc: 'Nam khàn rát, gằn giọng, bất cần pha chút cay đắng khi tỉnh rượu',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.92,
    rate: 0.98,
    pauseAfterMs: 450,
    eq: Object.freeze({ lowGainDb: 2.8, midFreq: 1550, midGainDb: 2.0, highGainDb: -2.2 }),
    spatial: false,
  }),
  'npc-thi-no': Object.freeze({
    id: 'npc-thi-no',
    name: 'Thị Nở',
    role: 'Người đàn bà nấu Cháo Hành chờ Chí ở Lò Gạch Cũ',
    toneDesc: 'Nữ mộc mạc, hơi ngọng nghệu chất phác nhưng ấm áp, lo âu chân thành',
    gender: 'female',
    edgeVoice: 'vi-VN-HoaiMyNeural',
    pitch: 0.94,
    rate: 0.92,
    pauseAfterMs: 420,
    eq: Object.freeze({ lowGainDb: 2.2, midFreq: 1300, midGainDb: 1.2, highGainDb: -3.0 }),
    spatial: true,
  }),
  'npc-ba-kien': Object.freeze({
    id: 'npc-ba-kien',
    name: 'Cụ Bá Kiến',
    role: 'Tiên Chỉ Làng Vũ Đại — Đại địa chủ Dinh Cơ Khu Tây Bắc',
    toneDesc: 'Nam già quyền uy, đĩnh đạc, giọng lạnh lùng mềm nắn rắn buông',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.78,
    rate: 0.88,
    pauseAfterMs: 520,
    eq: Object.freeze({ lowGainDb: 4.5, midFreq: 920, midGainDb: 1.6, highGainDb: -3.4 }),
    spatial: true,
  }),
  'npc-tu-lang': Object.freeze({
    id: 'npc-tu-lang',
    name: 'Thầy Cúng Tự Lãng',
    role: 'Lão thầy cúng bợm rượu tại Miếu Thổ Thần Cổ',
    toneDesc: 'Nam lè nhè say rượu, khề khà ma mị, nhấn nhá giảo hoạt',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 1.06,
    rate: 0.84,
    pauseAfterMs: 460,
    eq: Object.freeze({ lowGainDb: -0.5, midFreq: 1900, midGainDb: 2.2, highGainDb: -2.6 }),
    spatial: true,
  }),
  'npc-lao-hac': Object.freeze({
    id: 'npc-lao-hac',
    name: 'Lão Hạc',
    role: 'Lão nông Khu Gia Trang Dân Thường',
    toneDesc: 'Nam già yếu, run rẩy, nghẹn ngào đầy khắc khổ và thương cảm',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.88,
    rate: 0.82,
    pauseAfterMs: 520,
    eq: Object.freeze({ lowGainDb: -1.2, midFreq: 1180, midGainDb: 1.8, highGainDb: -4.2 }),
    spatial: true,
  }),
  'npc-ong-giao': Object.freeze({
    id: 'npc-ong-giao',
    name: 'Ông Giáo',
    role: 'Thầy Đồ Thứ — Tri thức nghèo Khuôn Viên Nho Học Giữa Làng',
    toneDesc: 'Nam trung niên điềm đạm, rõ chữ, trí thức nho nhã nhưng u uất',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 1.02,
    rate: 0.95,
    pauseAfterMs: 460,
    eq: Object.freeze({ lowGainDb: 1.0, midFreq: 1700, midGainDb: 1.4, highGainDb: -1.0 }),
    spatial: true,
  }),
  'npc-doi-tao': Object.freeze({
    id: 'npc-doi-tao',
    name: 'Đội Tảo',
    role: 'Kỳ mục đối đầu phe Bá Kiến tại Gia Trang Xóm Bắc',
    toneDesc: 'Nam cục súc, trầm gắt, hách dịch và đầy tính đe dọa',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.80,
    rate: 1.04,
    pauseAfterMs: 400,
    eq: Object.freeze({ lowGainDb: 3.6, midFreq: 1400, midGainDb: 2.4, highGainDb: -1.8 }),
    spatial: true,
  }),
  'npc-truong-tuan': Object.freeze({
    id: 'npc-truong-tuan',
    name: 'Trương Tuần',
    role: 'Đội Trưởng Tuần Đinh canh đêm Làng Vũ Đại',
    toneDesc: 'Nam quát tháo vang dội, gấp gáp, hung hăng hô hoán truy đuổi',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 1.08,
    rate: 1.14,
    pauseAfterMs: 360,
    eq: Object.freeze({ lowGainDb: -0.8, midFreq: 2150, midGainDb: 2.8, highGainDb: -0.8 }),
    spatial: true,
  }),
  'npc-ba-ba': Object.freeze({
    id: 'npc-ba-ba',
    name: 'Bà Ba Bá Kiến',
    role: 'Vợ ba trẻ của Cụ Bá — Nghi phạm trong buồng khuê Tả Vu',
    toneDesc: 'Nữ sắc sảo, chua ngoa, lúng liếng nhưng ẩn giấu nọc độc lạnh lẽo',
    gender: 'female',
    edgeVoice: 'vi-VN-HoaiMyNeural',
    pitch: 1.12,
    rate: 1.06,
    pauseAfterMs: 420,
    eq: Object.freeze({ lowGainDb: -1.8, midFreq: 2350, midGainDb: 2.4, highGainDb: -0.6 }),
    spatial: true,
  }),
  'npc-lao-lai-do': Object.freeze({
    id: 'npc-lao-lai-do',
    name: 'Lão Lái Đò Châu Giang',
    role: 'Chở đò đêm dọc 4 bến nước Sông Châu Giang',
    toneDesc: 'Nam trầm đục gió sương, khẽ khàng cảnh giác bên bến sông đêm',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.82,
    rate: 0.90,
    pauseAfterMs: 480,
    eq: Object.freeze({ lowGainDb: 3.2, midFreq: 1020, midGainDb: -0.8, highGainDb: -3.8 }),
    spatial: true,
  }),
  'npc-ba-hang-nuoc': Object.freeze({
    id: 'npc-ba-hang-nuoc',
    name: 'Bà Hàng Nước',
    role: 'Chủ quán nước & gánh hàng dãy chợ đối diện Sân Đình',
    toneDesc: 'Nữ trung niên lanh lảnh, nhanh nhảu, thạo tin đồn phố chợ',
    gender: 'female',
    edgeVoice: 'vi-VN-HoaiMyNeural',
    pitch: 1.06,
    rate: 1.12,
    pauseAfterMs: 380,
    eq: Object.freeze({ lowGainDb: -1.0, midFreq: 2050, midGainDb: 2.0, highGainDb: -1.2 }),
    spatial: true,
  }),
  'npc-ba-ban-rong': Object.freeze({
    id: 'npc-ba-ban-rong',
    name: 'Bà Bán Rong',
    role: 'Người bán hàng rong gánh chợ đầu đình Vũ Đại',
    toneDesc: 'Nữ gánh hàng rong phố chợ, giọng rao ngân vang pha chút hốt hoảng',
    gender: 'female',
    edgeVoice: 'vi-VN-HoaiMyNeural',
    pitch: 1.16,
    rate: 1.15,
    pauseAfterMs: 360,
    eq: Object.freeze({ lowGainDb: -1.4, midFreq: 2250, midGainDb: 2.2, highGainDb: -0.9 }),
    spatial: true,
  }),
  'npc-ong-tu-dinh': Object.freeze({
    id: 'npc-ong-tu-dinh',
    name: 'Ông Từ Giữ Đình Vũ Đại',
    role: 'Thủ từ Khu Trung Tâm Đại Đình',
    toneDesc: 'Nam già trang nghiêm, chậm rãi, âm vang trầm tĩnh nơi sân đình',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.85,
    rate: 0.85,
    pauseAfterMs: 500,
    eq: Object.freeze({ lowGainDb: 3.0, midFreq: 980, midGainDb: 1.0, highGainDb: -3.2 }),
    spatial: true,
  }),
  'npc-lang-ky': Object.freeze({
    id: 'npc-lang-ky',
    name: 'Thầy Lang Ký',
    role: 'Chủ tiệm thuốc Bắc Phố Chợ Vũ Đại',
    toneDesc: 'Nam trung niên cẩn trọng, giọng thầy thuốc khô ráo, điềm tĩnh dè chừng',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.96,
    rate: 0.94,
    pauseAfterMs: 440,
    eq: Object.freeze({ lowGainDb: 0.2, midFreq: 1850, midGainDb: 1.5, highGainDb: -1.5 }),
    spatial: true,
  }),
  'npc-ong-an-xin': Object.freeze({
    id: 'npc-ong-an-xin',
    name: 'Ông Hành Khất Già',
    role: 'Lão ăn xin chống gậy đầu Phố Chợ – Ngã Ba Đình',
    toneDesc: 'Nam già khàn đục, thều thào rụt rè nhưng tinh tường chuyện đêm',
    gender: 'male',
    edgeVoice: 'vi-VN-NamMinhNeural',
    pitch: 0.90,
    rate: 0.80,
    pauseAfterMs: 500,
    eq: Object.freeze({ lowGainDb: -2.2, midFreq: 1450, midGainDb: 1.6, highGainDb: -4.5 }),
    spatial: true,
  }),
  'npc-thang-co': Object.freeze({
    id: 'npc-thang-co',
    name: 'Thằng Cò',
    role: 'Cậu bé chăn trâu đứng nấp bên Cổng Làng Cây Đa',
    toneDesc: 'Thiếu niên chăn trâu, giọng cao trong, lanh lợi nhưng còn sợ sệt đêm tối',
    gender: 'female',
    edgeVoice: 'vi-VN-HoaiMyNeural',
    pitch: 1.28,
    rate: 1.10,
    pauseAfterMs: 360,
    eq: Object.freeze({ lowGainDb: -2.6, midFreq: 2550, midGainDb: 1.8, highGainDb: -0.4 }),
    spatial: true,
  }),
});

export const SPEAKER_IDS = Object.freeze(Object.keys(VOICE_PROFILES));

/**
 * Resolve any canonical or alias speakerId into a canonical speakerId.
 * @param {string | null | undefined} speakerId
 * @returns {string}
 */
export function resolveSpeakerId(speakerId) {
  if (typeof speakerId !== 'string') return 'narrator';
  const normalized = speakerId.trim().toLowerCase();
  if (!normalized) return 'narrator';
  if (VOICE_PROFILES[normalized]) return normalized;
  const aliased = SPEAKER_ID_ALIASES[normalized];
  if (aliased && VOICE_PROFILES[aliased]) return aliased;
  return 'narrator';
}

/**
 * Look up the voice profile for a speakerId (falling back to narrator).
 * @param {string | null | undefined} speakerId
 * @returns {VoiceProfile}
 */
export function getVoiceProfile(speakerId) {
  return VOICE_PROFILES[resolveSpeakerId(speakerId)];
}
