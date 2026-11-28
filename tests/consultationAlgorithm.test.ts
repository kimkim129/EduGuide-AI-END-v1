import assert from 'node:assert/strict';
import {
  CONSULTATION_CONFIG,
  WISH_STATUS_LABELS,
  runFrequencyConsultationAlgorithm,
} from '../src/services/frequencyConsultationAlgorithm';
import type {
  ToHopTHPTItem,
  ToHopXetTuyenItem,
  UniversityWish,
} from '../src/services/universityApiService';

function makeWish(partial: Partial<UniversityWish> & { order: number }): UniversityWish {
  return {
    id: `wish_${partial.order}`,
    order: partial.order,
    maTinh: '48',
    tenTinh: 'Đà Nẵng',
    maTruongDH: partial.maTruongDH || 'DH_TEST',
    tenTruongDH: partial.tenTruongDH || 'Trường Đại học Kiểm thử',
    tenVietTat: partial.tenVietTat || 'ĐHKT',
    maChuongTrinh: partial.maChuongTrinh || `CT_${partial.order}`,
    maNganh: partial.maNganh || `NG_${partial.order}`,
    tenNganh: partial.tenNganh || `Ngành ${partial.order}`,
    toHopXetTuyen: partial.toHopXetTuyen || [],
    namTuyenSinh: partial.namTuyenSinh,
    maRIASEC: partial.maRIASEC,
  };
}

function makeAdmissionCombo(
  partial: Partial<ToHopXetTuyenItem> & {
    maTruongDH: string;
    maNganh: string;
    maToHop: string;
    mon1: string;
    mon2?: string;
    mon3?: string;
    mon4?: string;
  }
): ToHopXetTuyenItem {
  return {
    maTruongDH: partial.maTruongDH,
    maNganh: partial.maNganh,
    maChuongTrinh: partial.maChuongTrinh || '',
    tenNganh: partial.tenNganh || '',
    maToHop: partial.maToHop,
    tenToHop: partial.tenToHop || '',
    mon1: partial.mon1,
    mon2: partial.mon2 || '',
    mon3: partial.mon3 || '',
    mon4: partial.mon4 || '',
    phuongThucXetTuyen: partial.phuongThucXetTuyen ?? 'Điểm thi tốt nghiệp THPT',
    namTuyenSinh: partial.namTuyenSinh ?? '2025',
    dieuKienGhiChu: partial.dieuKienGhiChu || '',
    urlDeAnTuyenSinh: partial.urlDeAnTuyenSinh || '',
    maRIASEC: partial.maRIASEC || '',
  };
}

function makeTHPTCombo(
  code: string,
  electives: [string, string, string, string],
  topics: string[] = ['Chuyên đề 1', 'Chuyên đề 2', 'Chuyên đề 3']
): ToHopTHPTItem {
  return {
    maTruongTHPT: 'THPT001',
    tenTruongTHPT: 'THPT Kiểm thử',
    maToHopTHPT: code,
    monLuaChon1: electives[0],
    monLuaChon2: electives[1],
    monLuaChon3: electives[2],
    monLuaChon4: electives[3],
    monLuaChon: electives,
    chuyenDe1: topics[0] || '',
    chuyenDe2: topics[1] || '',
    chuyenDe3: topics[2] || '',
    chuyenDe: topics,
    namHoc: '2025-2026',
    nguonXacNhan: 'Test fixture',
    ngayCapNhat: '2025-05-01',
    trangThai: 'Đang áp dụng',
  };
}

const DEFAULT_HOLLAND = { R: 15, I: 10, A: 6, S: 14, E: 8, C: 7 };

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
  } catch (err: any) {
    console.error(`❌ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// =========================================================================
// TEST 1: Ngành Giáo dục thể chất có môn năng khiếu TDTT
// =========================================================================
runTest('Test 1: Ngành Giáo dục thể chất [Toán, Sinh học, Năng khiếu TDTT] tách riêng Năng khiếu TDTT và không lấy GDTC làm môn thi tốt nghiệp', () => {
  const wishes = [
    makeWish({
      order: 1,
      maTruongDH: 'TDTT_DN',
      tenTruongDH: 'Trường ĐH TDTT Đà Nẵng',
      maNganh: '7140206',
      tenNganh: 'Giáo dục thể chất',
      maRIASEC: 'R-S',
    }),
  ];
  const toHopList = [
    makeAdmissionCombo({
      maTruongDH: 'TDTT_DN',
      maNganh: '7140206',
      maToHop: 'T00',
      mon1: 'Toán',
      mon2: 'Sinh học',
      mon3: 'Năng khiếu TDTT',
    }),
  ];
  const thptCombos = [
    makeTHPTCombo('THPT_SH1', ['Hóa học', 'Sinh học', 'Công nghệ', 'Tin học']),
    makeTHPTCombo('THPT_XH1', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Vật lí', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Giáo dục thể chất', 'Sinh học'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.top3THPTCombinations[0].comb.maToHopTHPT, 'THPT_SH1');
  assert.ok(res.projectedPair.includes('Sinh học'), 'Phải chọn Sinh học làm môn thi thứ nhất');
  assert.ok(!res.projectedPair.includes('Giáo dục thể chất'), 'Không dùng GDTC làm môn thi tốt nghiệp');
  assert.equal(res.projectedEvaluation.sub1, 'Sinh học');
  assert.equal(res.projectedEvaluation.sub1Role, 'REQUIRED_BY_WISH');
  assert.equal(res.projectedEvaluation.sub2Role, 'SUPPLEMENTARY_SUPPORT');
  assert.equal(res.projectedEvaluation.sub2RoleLabel, 'Đề xuất bổ trợ');
  assert.ok(
    res.projectedEvaluation.equivalentSecondSubjects.length > 0,
    'Phải liệt kê các môn bổ trợ tương đương'
  );
  const nv1 = res.projectedEvaluation.breakdown[0];
  assert.equal(nv1.wishStatus, 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED');
  assert.equal(nv1.wishStatusLabel, WISH_STATUS_LABELS.SUBJECTS_MET_SUPPLEMENTAL_REQUIRED);
  assert.ok(nv1.supplementalConditions.includes('Năng khiếu TDTT'));
});

// =========================================================================
// TEST 2: Kết hợp tổ hợp hoàn chỉnh nhiều nguyện vọng (NV1 + NV2)
// =========================================================================
runTest('Test 2: Sư phạm tiếng Anh (D01, A01) + Răng - Hàm - Mặt (B00, A00, B08) chọn cặp hoàn chỉnh Tiếng Anh + Sinh học', () => {
  const wishes = [
    makeWish({
      order: 1,
      maTruongDH: 'SP_DN',
      maNganh: '7140231',
      tenNganh: 'Sư phạm tiếng Anh',
      maRIASEC: 'S-A',
    }),
    makeWish({
      order: 2,
      maTruongDH: 'YD_DN',
      maNganh: '7720501',
      tenNganh: 'Răng - Hàm - Mặt',
      maRIASEC: 'I-R',
    }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'SP_DN', maNganh: '7140231', maToHop: 'D01', mon1: 'Toán', mon2: 'Ngữ văn', mon3: 'Tiếng Anh', mon4: 'Không' }),
    makeAdmissionCombo({ maTruongDH: 'SP_DN', maNganh: '7140231', maToHop: 'A01', mon1: 'Toán', mon2: 'Vật lí', mon3: 'Tiếng Anh' }),
    makeAdmissionCombo({ maTruongDH: 'YD_DN', maNganh: '7720501', maToHop: 'B00', mon1: 'Toán', mon2: 'Hóa học', mon3: 'Sinh học' }),
    makeAdmissionCombo({ maTruongDH: 'YD_DN', maNganh: '7720501', maToHop: 'A00', mon1: 'Toán', mon2: 'Vật lí', mon3: 'Hóa học' }),
    makeAdmissionCombo({ maTruongDH: 'YD_DN', maNganh: '7720501', maToHop: 'B08', mon1: 'Toán', mon2: 'Sinh học', mon3: 'Tiếng Anh' }),
  ];
  const thptCombos = [
    makeTHPTCombo('KHTN_FULL', ['Vật lí', 'Hóa học', 'Sinh học', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Tiếng Anh', 'Sinh học'],
    studentHollandScores: { R: 12, I: 14, A: 10, S: 15, E: 8, C: 6 },
  });

  const sortedPair = [...res.projectedPair].sort();
  assert.deepEqual(sortedPair, ['Sinh học', 'Tiếng Anh']);
  assert.equal(res.projectedEvaluation.satisfiedWishesCount, 2);
  assert.equal(res.projectedEvaluation.diemNguyenVong, 100);
  assert.equal(res.projectedEvaluation.breakdown[0].wishStatus, 'SUBJECTS_MET');
  assert.equal(res.projectedEvaluation.breakdown[0].supplementalConditions.length, 0);
  assert.equal(res.projectedEvaluation.breakdown[0].satisfiedCombos[0].code, 'D01');
  assert.equal(res.projectedEvaluation.breakdown[1].satisfiedCombos[0].code, 'B08');
});

// =========================================================================
// TEST 3: Không đáp ứng được NV1, chỉ đáp ứng NV2/NV3
// =========================================================================
runTest('Test 3: Không có tổ hợp THPT đáp ứng NV1 -> thông báo rõ và xếp hạng phương án đáp ứng NV2/NV3', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'YD', maNganh: 'YK', tenNganh: 'Y khoa', maRIASEC: 'I' }),
    makeWish({ order: 2, maTruongDH: 'KT', maNganh: 'QTKD', tenNganh: 'Quản trị kinh doanh', maRIASEC: 'E' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'YD', maNganh: 'YK', maToHop: 'B00', mon1: 'Toán', mon2: 'Hóa học', mon3: 'Sinh học' }),
    makeAdmissionCombo({ maTruongDH: 'KT', maNganh: 'QTKD', maToHop: 'D01', mon1: 'Toán', mon2: 'Ngữ văn', mon3: 'Tiếng Anh' }),
    makeAdmissionCombo({ maTruongDH: 'KT', maNganh: 'QTKD', maToHop: 'C00', mon1: 'Ngữ văn', mon2: 'Lịch sử', mon3: 'Địa lí' }),
  ];
  const thptCombos = [
    makeTHPTCombo('XH_1', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Địa lí'],
    studentHollandScores: { R: 6, I: 8, A: 7, S: 12, E: 14, C: 10 },
  });

  assert.equal(res.anyValidSupportsNV1, false);
  assert.ok(res.nv1UnavailableNotice && res.nv1UnavailableNotice.includes('Nguyện vọng 1'));
  assert.equal(res.top3THPTCombinations.length, 1);
  assert.equal(res.top3THPTCombinations[0].supportsNV1, false);
  assert.equal(res.top3THPTCombinations[0].supportsNV2, true);
});

// =========================================================================
// TEST 4: Nguyện vọng chỉ có phương thức không dùng điểm thi tốt nghiệp
// =========================================================================
runTest('Test 4: Phương thức xét học bạ / ĐGNL không bị coi nhầm là tổ hợp thi tốt nghiệp', () => {
  const wishes = [
    makeWish({
      order: 1,
      maTruongDH: 'FPT',
      maNganh: 'CNTT',
      tenNganh: 'Công nghệ thông tin',
    }),
  ];
  const toHopList = [
    makeAdmissionCombo({
      maTruongDH: 'FPT',
      maNganh: 'CNTT',
      maToHop: 'HOC_BA',
      mon1: 'Toán',
      mon2: 'Vật lí',
      mon3: 'Tiếng Anh',
      phuongThucXetTuyen: 'Xét học bạ THPT',
    }),
    makeAdmissionCombo({
      maTruongDH: 'FPT',
      maNganh: 'CNTT',
      maToHop: 'DGNL',
      mon1: 'Đánh giá năng lực ĐHQG',
      phuongThucXetTuyen: 'Xét điểm Đánh giá năng lực',
    }),
  ];
  const thptCombos = [
    makeTHPTCombo('KHTN_1', ['Vật lí', 'Hóa học', 'Tin học', 'Công nghệ']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Toán', 'Tin học'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.wishesAnalysis[0].hasOnlyNonExamMethods, true);
  assert.equal(res.wishesAnalysis[0].comboDetails.length, 0);
  assert.equal(res.wishesAnalysis[0].nonExamMethodEntries.length, 2);
  assert.equal(res.projectedEvaluation.breakdown[0].wishStatus, 'INSUFFICIENT_DATA');
  assert.ok(
    res.wishesAnalysis[0].dataQualityReason?.includes('ngoài phạm vi'),
    'Phải thông báo rõ ngoài phạm vi chọn 2 môn thi tốt nghiệp'
  );
});

// =========================================================================
// TEST 5: Khử trùng dòng tổ hợp lặp lại trước khi thống kê tần suất
// =========================================================================
runTest('Test 5: Dữ liệu trùng lặp tổ hợp xét tuyển phải được khử trùng trước khi thống kê', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'DH1', maNganh: 'NNA', tenNganh: 'Ngôn ngữ Anh', maRIASEC: 'A' }),
  ];
  const duplicateRow = makeAdmissionCombo({
    maTruongDH: 'DH1',
    maNganh: 'NNA',
    maToHop: 'D01',
    mon1: 'Toán',
    mon2: 'Ngữ văn',
    mon3: 'Tiếng Anh',
  });
  const toHopList = [duplicateRow, { ...duplicateRow }, { ...duplicateRow }, { ...duplicateRow }];
  const thptCombos = [
    makeTHPTCombo('THPT_1', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Tiếng Anh'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.wishesAnalysis[0].comboDetails.length, 1);
  const engStat = res.frequencyTable.find((r) => r.subject === 'Tiếng Anh');
  assert.ok(engStat);
  assert.equal(engStat.tanSuatNV1, 1);
  assert.equal(engStat.tongTanSuat, 1);
});

// =========================================================================
// TEST 6: Học sinh không chọn môn sở trường nào -> chuẩn hóa trọng số (80% NV - 20% Holland)
// =========================================================================
runTest('Test 6: Không chọn môn sở trường -> bỏ tiêu chí năng lực và chuẩn hóa trọng số 0.80 NV + 0.20 Holland', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'BK', maNganh: 'CNTT', tenNganh: 'CNTT', maRIASEC: 'I' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'BK', maNganh: 'CNTT', maToHop: 'A00', mon1: 'Toán', mon2: 'Vật lí', mon3: 'Hóa học' }),
  ];
  const thptCombos = [
    makeTHPTCombo('KHTN_1', ['Vật lí', 'Hóa học', 'Sinh học', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: [],
    studentHollandScores: { R: 12, I: 9, A: 6, S: 6, E: 6, C: 6 }, // I = 9/18 -> DiemHolland = 50
  });

  const top1 = res.top3THPTCombinations[0];
  assert.equal(top1.diemNangLuc, null);
  assert.ok(Math.abs(top1.normalizedWeights.nguyenVong - 0.8) < 1e-6);
  assert.ok(Math.abs(top1.normalizedWeights.nangLuc - 0) < 1e-6);
  assert.ok(Math.abs(top1.normalizedWeights.holland - 0.2) < 1e-6);
  // 0.8 * 100 + 0.2 * 50 = 90
  assert.equal(top1.diemTong, 90);
  assert.ok(res.noStrengthsNotice !== null);
});

// =========================================================================
// TEST 7: Trường THPT không có tổ hợp nào hợp lệ đáp ứng nguyện vọng
// =========================================================================
runTest('Test 7: Không có tổ hợp THPT hợp lệ -> loại bỏ phương án sai, không gán Top 1: Phù hợp nhất', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'YD', maNganh: 'YK', tenNganh: 'Y khoa', maRIASEC: 'I' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'YD', maNganh: 'YK', maToHop: 'B00', mon1: 'Toán', mon2: 'Hóa học', mon3: 'Sinh học' }),
  ];
  const thptCombos = [
    makeTHPTCombo('KHXH_A', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Công nghệ', 'Tin học']),
    makeTHPTCombo('KHXH_B', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Vật lí', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Địa lí'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.top3THPTCombinations.length, 0);
  assert.equal(res.evaluatedTHPTCombinations.length, 0);
  assert.equal(res.excludedTHPTCombinations.length, 2);
  assert.ok(res.noValidThptComboNotice && res.noValidThptComboNotice.includes('Không có tổ hợp'));
});

// =========================================================================
// TEST 8: Phương án đồng hạng -> sắp xếp ổn định và hiển thị danh sách đồng hạng
// =========================================================================
runTest('Test 8: Hai tổ hợp THPT có cùng DiemTong, số NV đạt và tần suất trọng số -> hiển thị đồng hạng', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'KT', maNganh: 'KT', tenNganh: 'Kinh tế', maRIASEC: 'E' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'KT', maNganh: 'KT', maToHop: 'D01', mon1: 'Toán', mon2: 'Ngữ văn', mon3: 'Tiếng Anh' }),
  ];
  const thptCombos = [
    makeTHPTCombo('TO_HOP_B', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ']),
    makeTHPTCombo('TO_HOP_A', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Vật lí', 'Hóa học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Địa lí', 'Giáo dục kinh tế và pháp luật'],
    studentHollandScores: { R: 9, I: 9, A: 9, S: 9, E: 12, C: 9 },
  });

  assert.equal(res.top3THPTCombinations.length, 2);
  assert.equal(res.top3THPTCombinations[0].comb.maToHopTHPT, 'TO_HOP_A');
  assert.equal(res.top3THPTCombinations[1].comb.maToHopTHPT, 'TO_HOP_B');
  assert.equal(res.tiedTopOptions.length, 2);
  assert.equal(res.tiedTopOptions[0].diemTong, res.tiedTopOptions[1].diemTong);
});

// =========================================================================
// TEST 9: Nguyện vọng thiếu dữ liệu tổ hợp hoặc dữ liệu mâu thuẫn/rỗng
// =========================================================================
runTest('Test 9: Nguyện vọng thiếu dữ liệu tổ hợp hoặc dòng tổ hợp rỗng -> trạng thái Chưa đủ dữ liệu để đánh giá', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'DH_MISSING', maNganh: 'NG_MISSING', tenNganh: 'Ngành thiếu DL' }),
    makeWish({ order: 2, maTruongDH: 'DH_EMPTY', maNganh: 'NG_EMPTY', tenNganh: 'Ngành dòng rỗng' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'DH_EMPTY', maNganh: 'NG_EMPTY', maToHop: 'X99', mon1: '', mon2: '', mon3: '' }),
  ];
  const thptCombos = [
    makeTHPTCombo('THPT_1', ['Vật lí', 'Hóa học', 'Sinh học', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Toán'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.hasEvaluableWishes, false);
  assert.equal(res.projectedEvaluation.breakdown[0].wishStatus, 'INSUFFICIENT_DATA');
  assert.equal(res.projectedEvaluation.breakdown[0].wishStatusLabel, 'Chưa đủ dữ liệu để đánh giá');
  assert.equal(res.projectedEvaluation.breakdown[1].wishStatus, 'INSUFFICIENT_DATA');
  assert.equal(res.projectedEvaluation.breakdown[1].wishStatusLabel, 'Chưa đủ dữ liệu để đánh giá');
});

// =========================================================================
// TEST 10: Ngành nghệ thuật chỉ cần Toán, Ngữ văn và Năng khiếu
// =========================================================================
runTest('Test 10: Ngành nghệ thuật [Toán, Ngữ văn, Năng khiếu] -> cả 2 môn tự chọn là Đề xuất bổ trợ + báo điều kiện năng khiếu', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'NT', maNganh: 'MT', tenNganh: 'Hội họa', maRIASEC: 'A' }),
  ];
  const toHopList = [
    makeAdmissionCombo({
      maTruongDH: 'NT',
      maNganh: 'MT',
      maToHop: 'H00',
      mon1: 'Toán',
      mon2: 'Ngữ văn',
      mon3: 'Năng khiếu vẽ',
    }),
  ];
  const thptCombos = [
    makeTHPTCombo('NT_COMBO', ['Địa lí', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Ngữ văn', 'Mĩ thuật', 'Địa lí'],
    studentHollandScores: { R: 8, I: 8, A: 18, S: 10, E: 7, C: 6 },
  });

  assert.equal(res.projectedEvaluation.sub1Role, 'SUPPLEMENTARY_SUPPORT');
  assert.equal(res.projectedEvaluation.sub2Role, 'SUPPLEMENTARY_SUPPORT');
  assert.equal(res.projectedEvaluation.sub1RoleLabel, 'Đề xuất bổ trợ');
  assert.equal(res.projectedEvaluation.sub2RoleLabel, 'Đề xuất bổ trợ');
  const nv1 = res.projectedEvaluation.breakdown[0];
  assert.equal(nv1.wishStatus, 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED');
  assert.ok(nv1.supplementalConditions.includes('Năng khiếu vẽ'));
  assert.ok(res.projectedEvaluation.equivalentSecondSubjects.length > 0);
});

// =========================================================================
// TEST 11: Ngành chưa có mã Holland đáng tin cậy -> chuẩn hóa 2 tiêu chí còn lại
// =========================================================================
runTest('Test 11: Ngành chưa có dữ liệu Holland đáng tin cậy -> bỏ Holland, chuẩn hóa trọng số (~70.59% NV, ~29.41% NL) và báo rõ', () => {
  const wishes = [
    makeWish({
      order: 1,
      maTruongDH: 'DH_NO_HL',
      maNganh: 'NG_NO_HL',
      tenNganh: 'Kỹ thuật hạt nhân đặc thù',
      maRIASEC: '', // Không có trong DB
    }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'DH_NO_HL', maNganh: 'NG_NO_HL', maToHop: 'A00', mon1: 'Toán', mon2: 'Vật lí', mon3: 'Hóa học' }),
  ];
  const thptCombos = [
    makeTHPTCombo('KHTN_1', ['Vật lí', 'Hóa học', 'Sinh học', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    favoriteSubjects: ['Vật lí', 'Hóa học'],
    studentHollandScores: DEFAULT_HOLLAND,
    hollandCareerMap: {}, // Cũng không khớp trong bảng tra cứu
  });

  const top1 = res.top3THPTCombinations[0];
  assert.equal(top1.diemHolland, null);
  assert.equal(top1.hasReliableHollandData, false);
  const expectedWNV = CONSULTATION_CONFIG.criteriaWeights.nguyenVong /
    (CONSULTATION_CONFIG.criteriaWeights.nguyenVong + CONSULTATION_CONFIG.criteriaWeights.nangLuc);
  const expectedWNL = CONSULTATION_CONFIG.criteriaWeights.nangLuc /
    (CONSULTATION_CONFIG.criteriaWeights.nguyenVong + CONSULTATION_CONFIG.criteriaWeights.nangLuc);
  assert.ok(Math.abs(top1.normalizedWeights.nguyenVong - expectedWNV) < 1e-6);
  assert.ok(Math.abs(top1.normalizedWeights.nangLuc - expectedWNL) < 1e-6);
  assert.equal(top1.normalizedWeights.holland, 0);
  assert.ok(res.missingHollandNotice && res.missingHollandNotice.includes('Chưa có dữ liệu Holland đáng tin cậy'));
});

// =========================================================================
// TEST 12: Xử lý môn bắt buộc chung (Tiếng Anh, Lịch sử không ở 4 môn lựa chọn nhưng hợp lệ thi tốt nghiệp; môn bắt buộc không tạo lợi thế giả tạo)
// =========================================================================
runTest('Test 12: Tổ hợp không ghi Tiếng Anh/Lịch sử trong 4 môn lựa chọn vẫn thi được A01; môn bắt buộc không tạo lợi thế giả tạo giữa 2 tổ hợp', () => {
  const wishes = [
    makeWish({ order: 1, maTruongDH: 'BK', maNganh: 'CNTT', tenNganh: 'Công nghệ thông tin', maRIASEC: 'I' }),
  ];
  const toHopList = [
    makeAdmissionCombo({ maTruongDH: 'BK', maNganh: 'CNTT', maToHop: 'A01', mon1: 'Toán', mon2: 'Vật lí', mon3: 'Tiếng Anh' }),
  ];
  const thptCombos = [
    makeTHPTCombo('COMBO_A', ['Vật lí', 'Hóa học', 'Sinh học', 'Tin học']),
    makeTHPTCombo('COMBO_B', ['Vật lí', 'Địa lí', 'Công nghệ', 'Tin học']),
  ];

  const res = runFrequencyConsultationAlgorithm({
    activeWishes: wishes,
    toHopList,
    validTHPTCombinations: thptCombos,
    // Chỉ khai báo các môn bắt buộc chung -> hai tổ hợp phải có DiemNangLuc bằng hệt nhau
    favoriteSubjects: ['Toán', 'Tiếng Anh', 'Giáo dục thể chất'],
    studentHollandScores: DEFAULT_HOLLAND,
  });

  assert.equal(res.top3THPTCombinations.length, 2);
  const pairSorted = [...res.projectedPair].sort();
  assert.deepEqual(pairSorted, ['Tiếng Anh', 'Vật lí']);
  assert.equal(res.top3THPTCombinations[0].supportsNV1, true);
  assert.equal(
    res.top3THPTCombinations[0].diemNangLuc,
    res.top3THPTCombinations[1].diemNangLuc,
    'Môn bắt buộc chung không được tạo chênh lệch DiemNangLuc giữa 2 tổ hợp THPT'
  );
  assert.equal(res.top3THPTCombinations[0].diemTong, res.top3THPTCombinations[1].diemTong);
});
