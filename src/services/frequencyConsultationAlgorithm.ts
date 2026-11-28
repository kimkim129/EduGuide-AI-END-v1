/**
 * THUẬT TOÁN TƯ VẤN MÔN THI TỐT NGHIỆP VÀ TỔ HỢP MÔN HỌC THPT – EDUGUIDE AI
 * PHIÊN BẢN: MCDA ĐA TIÊU CHÍ (v2_mcda_2025)
 *
 * Kết hợp 3 nguồn dữ liệu thực tế:
 * 1. Nguyện vọng đại học (60%): Đối chiếu tổ hợp xét tuyển hoàn chỉnh theo đúng trường, ngành, phương thức, năm tuyển sinh (NV1=3, NV2=2, NV3=1)
 * 2. Năng lực bản thân (25%): Tự đánh giá môn học sở trường (chuẩn hóa khi học sinh bỏ trống)
 * 3. Sở thích nghề nghiệp Holland RIASEC (15%): Đối chiếu hồ sơ 6 nhóm của học sinh với mã RIASEC đáng tin cậy của ngành (chuẩn hóa khi chưa có dữ liệu tin cậy)
 *
 * Nguyên tắc: Tuyệt đối không dùng AI suy diễn hoặc tạo ra tổ hợp xét tuyển không tồn tại trong cơ sở dữ liệu.
 */

import {
  ChuongTrinhItem,
  ToHopXetTuyenItem,
  ToHopTHPTItem,
  UniversityWish,
} from './universityApiService';
import {
  HollandCareerLookupItem,
  RiasecKey,
} from './hollandApiService';

// =========================================================================
// CẤU HÌNH TRUNG TÂM CÓ THỂ ĐIỀU CHỈNH (MỤC 5.6)
// =========================================================================
export const CONSULTATION_CONFIG = {
  version: 'v2_mcda_2025',
  criteriaWeights: {
    nguyenVong: 0.60,
    nangLuc: 0.25,
    holland: 0.15,
  },
  wishPriorityWeights: {
    1: 3, // Nguyện vọng 1 (Ưu tiên cao nhất)
    2: 2, // Nguyện vọng 2
    3: 1, // Nguyện vọng 3
  } as Record<number, number>,
  hollandMaxScorePerGroup: 18,
} as const;

export const WISH_PRIORITY_WEIGHTS: Record<number, number> = CONSULTATION_CONFIG.wishPriorityWeights;

// 4 môn học văn hóa bắt buộc theo Chương trình GDPT 2018 (học liên tục đến lớp 12)
export const COMPULSORY_THPT_CORE = ['Toán', 'Ngữ văn', 'Tiếng Anh', 'Lịch sử'] as const;

// Tập các môn học bắt buộc chung ở trường THPT (bao gồm Giáo dục thể chất cho tự đánh giá năng lực học tập)
export const COMPULSORY_THPT_LEARNING_SUBJECTS = [
  ...COMPULSORY_THPT_CORE,
  'Giáo dục thể chất',
] as const;

// 2 môn thi tốt nghiệp bắt buộc theo quy chế hiện hành (từ 2025)
export const MANDATORY_GRADUATION_EXAMS = ['Toán', 'Ngữ văn'] as const;

// Các môn thi tốt nghiệp tự chọn hợp lệ theo Quy chế thi tốt nghiệp THPT hiện hành
// (Tuyệt đối KHÔNG chứa Giáo dục thể chất, Âm nhạc, Mĩ thuật hay môn năng khiếu)
export const VALID_GRADUATION_ELECTIVES = new Set<string>([
  'Tiếng Anh',
  'Tiếng Nhật',
  'Tiếng Trung',
  'Tiếng Hàn',
  'Tiếng Pháp',
  'Tiếng Đức',
  'Tiếng Nga',
  'Lịch sử',
  'Vật lí',
  'Hóa học',
  'Sinh học',
  'Địa lí',
  'Giáo dục kinh tế và pháp luật',
  'Tin học',
  'Công nghệ',
]);

// Thứ tự ưu tiên trung tính chỉ dùng khi học sinh chưa có dữ liệu nguyện vọng/sở trường/Holland
const NEUTRAL_ELECTIVE_ORDER = [
  'Tiếng Anh',
  'Lịch sử',
  'Địa lí',
  'Hóa học',
  'Sinh học',
  'Vật lí',
  'Tin học',
  'Giáo dục kinh tế và pháp luật',
  'Công nghệ',
];

// Ánh xạ tham khảo môn học hỗ trợ gợi ý chọn môn thi bổ trợ khi thí sinh còn dư 1 suất môn thi tự chọn
const HOLLAND_SUPPORT_SUBJECTS_MAP: Record<RiasecKey, string[]> = {
  R: ['Vật lí', 'Tin học', 'Công nghệ', 'Hóa học'],
  I: ['Hóa học', 'Sinh học', 'Vật lí', 'Tin học'],
  A: ['Ngữ văn', 'Địa lí', 'Lịch sử', 'Tiếng Anh'],
  S: ['Giáo dục kinh tế và pháp luật', 'Địa lí', 'Lịch sử', 'Sinh học'],
  E: ['Giáo dục kinh tế và pháp luật', 'Địa lí', 'Tin học', 'Tiếng Anh'],
  C: ['Tin học', 'Giáo dục kinh tế và pháp luật', 'Địa lí', 'Tiếng Anh'],
};

const VALID_RIASEC_KEYS: readonly RiasecKey[] = ['R', 'I', 'A', 'S', 'E', 'C'] as const;

// =========================================================================
// PHÂN LOẠI THÀNH PHẦN TỔ HỢP & CHUẨN HÓA TÊN MÔN HỌC (MỤC 4.2)
// =========================================================================
export type AdmissionComponentCategory =
  | 'MANDATORY_GRAD_EXAM'
  | 'VALID_ELECTIVE_GRAD_EXAM'
  | 'APTITUDE_SUPPLEMENTAL'
  | 'OTHER_SUPPLEMENTAL';

export interface ClassifiedAdmissionComponent {
  raw: string;
  normalizedName: string;
  category: AdmissionComponentCategory;
  isGraduationExamSubject: boolean;
  isSupplementalCondition: boolean;
}

const APTITUDE_PATTERNS = [
  /năng\s*khiếu/i,
  /\btdtt\b/i,
  /thể\s*dục\s*thể\s*thao/i,
  /vẽ\s*m[ĩỹ]\s*thuật/i,
  /vẽ\s*tĩnh\s*vật/i,
  /hình\s*họa/i,
  /bố\s*cục/i,
  /trang\s*trí/i,
  /xướng\s*âm/i,
  /thẩm\s*âm/i,
  /tiết\s*tấu/i,
  /thanh\s*nhạc/i,
  /nhạc\s*cụ/i,
  /kiểm\s*tra\s*thể\s*lực/i,
  /sức\s*bật/i,
  /chạy\s*cự\s*ly/i,
  /diễn\s*xuất/i,
  /đọc\s*diễn\s*cảm/i,
];

const OTHER_SUPPLEMENTAL_PATTERNS = [
  /đánh\s*giá\s*năng\s*lực/i,
  /\bđgnl\b/i,
  /\bdgnl\b/i,
  /\bhsa\b/i,
  /\bv-act\b/i,
  /đánh\s*giá\s*tư\s*duy/i,
  /\bđgtd\b/i,
  /\bdgtd\b/i,
  /\btsa\b/i,
  /\bielts\b/i,
  /\btoefl\b/i,
  /\btoeic\b/i,
  /\bsat\b/i,
  /\bhsk\b/i,
  /\bjlpt\b/i,
  /chứng\s*chỉ/i,
  /phỏng\s*vấn/i,
  /hồ\s*sơ\s*năng\s*lực/i,
];

function isPlaceholderSubjectValue(val?: string): boolean {
  const s = (val || '').trim().toLowerCase();
  if (!s) return true;
  return /^(không(\s+có)?|khong(\s+co)?|none|n\/a|na|null|[-–—]+)$/i.test(s);
}

/**
 * Chuẩn hóa tên môn học để đối chiếu chính xác giữa các sheet Google Sheets và Quy chế GDPT 2018.
 * Lưu ý: KHÔNG gộp "Năng khiếu TDTT" thành "Giáo dục thể chất".
 */
export function normalizeSubjectName(sub?: string): string {
  if (!sub) return '';
  const raw = sub.trim();
  if (isPlaceholderSubjectValue(raw)) return '';
  const s = raw.toLowerCase();

  // Nếu là thành phần năng khiếu hoặc điều kiện bổ sung ngoài môn văn hóa -> giữ nguyên nhãn gốc
  if (
    APTITUDE_PATTERNS.some((re) => re.test(s)) ||
    OTHER_SUPPLEMENTAL_PATTERNS.some((re) => re.test(s))
  ) {
    return raw;
  }

  if (s === 'toán' || s === 'toan' || s.startsWith('toán ')) return 'Toán';
  if (s.includes('ngữ văn') || s === 'văn' || s === 'van') return 'Ngữ văn';

  // Ngoại ngữ khác Tiếng Anh (kiểm tra trước để tránh nhầm với ngoại ngữ chung)
  if (s.includes('tiếng nhật') || s === 'nhật' || s === 'nhat') return 'Tiếng Nhật';
  if (s.includes('tiếng trung') || s === 'trung') return 'Tiếng Trung';
  if (s.includes('tiếng hàn') || s === 'hàn' || s === 'han') return 'Tiếng Hàn';
  if (s.includes('tiếng pháp') || s === 'pháp' || s === 'phap') return 'Tiếng Pháp';
  if (s.includes('tiếng đức') || s === 'đức' || s === 'duc') return 'Tiếng Đức';
  if (s.includes('tiếng nga') || s === 'nga') return 'Tiếng Nga';

  if (
    s.includes('tiếng anh') ||
    s.includes('anh văn') ||
    s.includes('ngoại ngữ') ||
    s === 'anh'
  ) {
    return 'Tiếng Anh';
  }

  if (s.includes('lịch sử') || s === 'sử' || s === 'su') return 'Lịch sử';
  if (
    s.includes('vật lý') ||
    s.includes('vật lí') ||
    s === 'lý' ||
    s === 'lí' ||
    s === 'ly' ||
    s === 'li'
  ) {
    return 'Vật lí';
  }
  if (s.includes('hóa') || s.includes('hoá') || s === 'hoa') return 'Hóa học';
  if (s.includes('sinh học') || s === 'sinh') return 'Sinh học';
  if (s.includes('địa lí') || s.includes('địa lý') || s === 'địa' || s === 'dia') return 'Địa lí';
  if (s.includes('tin học') || s === 'tin') return 'Tin học';
  if (s.includes('công nghệ')) return 'Công nghệ';
  if (
    s.includes('công dân') ||
    s.includes('gdcd') ||
    s.includes('kinh tế') ||
    s.includes('pháp luật') ||
    s.includes('gdkt')
  ) {
    return 'Giáo dục kinh tế và pháp luật';
  }
  if (s.includes('giáo dục thể chất') || s === 'gdtc' || s === 'thể chất') {
    return 'Giáo dục thể chất';
  }
  if (s.includes('âm nhạc')) return 'Âm nhạc';
  if (s.includes('mỹ thuật') || s.includes('mĩ thuật') || s.includes('hội họa')) return 'Mĩ thuật';

  return raw;
}

/**
 * Phân loại một thành phần trong tổ hợp xét tuyển đại học thành 4 nhóm rõ ràng (Mục 4.2)
 */
export function classifyAdmissionComponent(rawSub?: string): ClassifiedAdmissionComponent {
  const raw = (rawSub || '').trim();
  const s = raw.toLowerCase();

  if (isPlaceholderSubjectValue(raw)) {
    return {
      raw: '',
      normalizedName: '',
      category: 'OTHER_SUPPLEMENTAL',
      isGraduationExamSubject: false,
      isSupplementalCondition: false,
    };
  }

  if (APTITUDE_PATTERNS.some((re) => re.test(s))) {
    return {
      raw,
      normalizedName: raw,
      category: 'APTITUDE_SUPPLEMENTAL',
      isGraduationExamSubject: false,
      isSupplementalCondition: true,
    };
  }

  if (OTHER_SUPPLEMENTAL_PATTERNS.some((re) => re.test(s))) {
    return {
      raw,
      normalizedName: raw,
      category: 'OTHER_SUPPLEMENTAL',
      isGraduationExamSubject: false,
      isSupplementalCondition: true,
    };
  }

  const normalizedName = normalizeSubjectName(raw);
  if (normalizedName === 'Toán' || normalizedName === 'Ngữ văn') {
    return {
      raw,
      normalizedName,
      category: 'MANDATORY_GRAD_EXAM',
      isGraduationExamSubject: true,
      isSupplementalCondition: false,
    };
  }

  if (VALID_GRADUATION_ELECTIVES.has(normalizedName)) {
    return {
      raw,
      normalizedName,
      category: 'VALID_ELECTIVE_GRAD_EXAM',
      isGraduationExamSubject: true,
      isSupplementalCondition: false,
    };
  }

  if (normalizedName === 'Âm nhạc' || normalizedName === 'Mĩ thuật') {
    return {
      raw,
      normalizedName,
      category: 'APTITUDE_SUPPLEMENTAL',
      isGraduationExamSubject: false,
      isSupplementalCondition: true,
    };
  }

  return {
    raw,
    normalizedName,
    category: 'OTHER_SUPPLEMENTAL',
    isGraduationExamSubject: false,
    isSupplementalCondition: true,
  };
}

/**
 * Nhận diện phương thức xét tuyển có sử dụng kết quả thi tốt nghiệp THPT hay không (Mục 4.3)
 */
export function isGraduationExamAdmissionMethod(
  method?: string,
  comboCode?: string,
  _notes?: string
): boolean {
  const m = (method || '').trim().toLowerCase();
  const code = (comboCode || '').trim().toUpperCase();

  const nonExamCodePrefixes = ['DGNL', 'DGTD', 'HSA', 'TSA', 'VACT', 'HOCBA', 'HOC_BA', 'HB', 'XTTH', 'TT'];
  const codeIsPureNonExam = nonExamCodePrefixes.some((p) => code === p || code.startsWith(`${p}_`));

  if (!m) {
    return !codeIsPureNonExam;
  }

  // Nếu phương thức nêu rõ dùng điểm thi tốt nghiệp THPT (kể cả kết hợp)
  const explicitlyUsesGradExam =
    m.includes('tốt nghiệp') ||
    m.includes('thi tn') ||
    m.includes('điểm thi thpt') ||
    m.includes('kết quả thi thpt') ||
    m.includes('thi thpt') ||
    m === 'thpt' ||
    m === '100' ||
    m === 'pt100' ||
    m.includes('pt1') ||
    m.includes('mã 100');

  if (explicitlyUsesGradExam) {
    return true;
  }

  // Các phương thức KHÔNG dùng điểm thi tốt nghiệp THPT
  const nonExamPatterns = [
    /học\s*bạ/i,
    /kết\s*quả\s*học\s*tập/i,
    /đánh\s*giá\s*năng\s*lực/i,
    /\bđgnl\b|\bdgnl\b|\bhsa\b|\bv-act\b/i,
    /đánh\s*giá\s*tư\s*duy/i,
    /\bđgtd\b|\bdgtd\b|\btsa\b/i,
    /tuyển\s*thẳng/i,
    /ưu\s*tiên\s*xét\s*tuyển/i,
    /chứng\s*chỉ\s*quốc\s*tế/i,
    /\bsat\b|\bact\b|\ba-level\b|\bib\b/i,
    /phương\s*thức\s*riêng/i,
    /kỳ\s*thi\s*riêng/i,
    /phỏng\s*vấn/i,
  ];

  if (nonExamPatterns.some((re) => re.test(m)) || codeIsPureNonExam) {
    return false;
  }

  return true;
}

// =========================================================================
// KIỂU DỮ LIỆU ĐẦU RA CHI TIẾT
// =========================================================================
export type WishEvaluationStatus =
  | 'SUBJECTS_MET'
  | 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED'
  | 'SUBJECTS_NOT_MET'
  | 'INSUFFICIENT_DATA';

export const WISH_STATUS_LABELS: Record<WishEvaluationStatus, string> = {
  SUBJECTS_MET: 'Đáp ứng yêu cầu về môn thi',
  SUBJECTS_MET_SUPPLEMENTAL_REQUIRED: 'Đáp ứng yêu cầu về môn thi, còn điều kiện bổ sung',
  SUBJECTS_NOT_MET: 'Chưa đáp ứng yêu cầu về môn thi',
  INSUFFICIENT_DATA: 'Chưa đủ dữ liệu để đánh giá',
};

export type ExamSubjectRole = 'REQUIRED_BY_WISH' | 'SUPPLEMENTARY_SUPPORT';

export interface NormalizedCriterionWeights {
  nguyenVong: number;
  nangLuc: number;
  holland: number;
}

export interface AdmissionComboDetail {
  combo: ToHopXetTuyenItem;
  code: string;
  name: string;
  rawSubjects: string[];
  subjects: string[]; // Tất cả thành phần đã chuẩn hóa
  academicExamComponents: string[]; // Chỉ các môn thi tốt nghiệp hợp lệ (Toán, Ngữ văn + tự chọn)
  aptitudeComponents: string[]; // Môn năng khiếu (VD: Năng khiếu TDTT, Năng khiếu...)
  otherSupplementalComponents: string[]; // Điều kiện bổ sung khác (ĐGNL, ĐGTD, IELTS...)
  hasSupplementalConditions: boolean;
  notes: string;
  method: string;
  namTuyenSinh: string;
  maRIASEC: string;
}

export interface NonExamMethodEntry {
  code: string;
  method: string;
  namTuyenSinh: string;
  rawSubjects: string[];
  notes: string;
}

export interface WishHollandProfile {
  codes: RiasecKey[];
  isReliable: boolean;
  source: 'DB_MA_RIASEC' | 'VERIFIED_LOOKUP' | 'UNAVAILABLE';
  sourceNote: string;
}

export interface WishAnalysisResult {
  wish: UniversityWish;
  wishOrder: number;
  verifiedCombos: ToHopXetTuyenItem[];
  comboDetails: AdmissionComboDetail[]; // Chỉ các tổ hợp thuộc phương thức thi tốt nghiệp THPT
  nonExamMethodEntries: NonExamMethodEntry[]; // Các phương thức ngoài phạm vi thi tốt nghiệp (học bạ, ĐGNL...)
  allExamGroupCodes: string[];
  requiredSubjects: string[];
  electiveSubjectsNeeded: string[];
  compulsorySubjectsNeeded: string[];
  isVerified: boolean;
  hasOnlyNonExamMethods: boolean;
  hasContradictoryData: boolean;
  dataQualityReason: string | null;
  hollandProfile: WishHollandProfile;
  namTuyenSinh: string;
  notes: string;
  prospectusUrl: string;
}

export interface SubjectFrequencyRow {
  subject: string;
  tanSuatNV1: number;
  tanSuatNV2: number;
  tanSuatNV3: number;
  tongTanSuat: number;
  diemUuTien: number;
  isValidGraduationExam: boolean;
  wishesAppearing: number[];
  combosAppearing: string[];
}

export interface NonSatisfiedComboItem {
  code: string;
  subjects: string[];
  academicExamComponents: string[];
  aptitudeComponents: string[];
  otherSupplementalComponents: string[];
  rawSubjects: string[];
  missing: string[];
  matched: string[];
  notes: string;
  method: string;
  isPartialMatch: boolean;
  coveredByTHPTSubjects?: boolean;
  missingFromTHPT?: string[];
}

export interface SatisfiedComboItem {
  code: string;
  subjects: string[];
  academicExamComponents: string[];
  aptitudeComponents: string[];
  otherSupplementalComponents: string[];
  rawSubjects: string[];
  notes: string;
  method: string;
  namTuyenSinh: string;
  hasSupplementalConditions: boolean;
}

export interface WishComparisonBreakdown {
  wish: UniversityWish;
  order: number;
  schoolName: string;
  majorName: string;
  methodSummary: string;
  namTuyenSinh: string;
  isSatisfied: boolean;
  wishStatus: WishEvaluationStatus;
  wishStatusLabel: string;
  hasSupplementalConditions: boolean;
  supplementalConditions: string[];
  allCombos: AdmissionComboDetail[];
  nonExamMethodEntries: NonExamMethodEntry[];
  satisfiedCombos: SatisfiedComboItem[];
  partialCombos: NonSatisfiedComboItem[];
  unmatchedCombos: NonSatisfiedComboItem[];
  thptCoveredComboCodes: string[];
  hollandProfile: WishHollandProfile;
  wishHollandScore: number | null;
  matchLevel: 'FULL' | 'PARTIAL' | 'NONE';
  matchLabel: string;
}

export interface ExamPairEvaluation {
  sub1: string;
  sub2: string;
  sub1Role: ExamSubjectRole;
  sub2Role: ExamSubjectRole;
  sub1RoleLabel: string;
  sub2RoleLabel: string;
  sub1Reason: string;
  sub2Reason: string;
  equivalentSecondSubjects: string[];
  fourSubjects: string[];
  satisfiedWishesCount: number;
  evaluableWishesCount: number;
  wishWeightScore: number;
  maxPossibleWishWeightScore: number;
  diemNguyenVong: number;
  diemNangLuc: number | null;
  diemHolland: number | null;
  normalizedWeights: NormalizedCriterionWeights;
  diemTong: number;
  partialOneMissingWishesCount: number;
  supportsNV1: boolean;
  supportsNV2: boolean;
  supportsNV3: boolean;
  allWishesSatisfied: boolean;
  totalSatisfiedCombos: number;
  preferenceScore: number;
  frequencyPrioritySum: number;
  pairFrequencyWeighted: number;
  breakdown: WishComparisonBreakdown[];
  coverageScore: number;
}

export interface EvaluatedTHPTCombination {
  comb: ToHopTHPTItem | any;
  electives: string[]; // Đúng 4 môn lựa chọn thực tế từ sheet TO_HOP_THPT
  topics: string[]; // 3 chuyên đề học tập
  normElectives: string[];
  actualSubjectsToGrade12: string[]; // Các môn văn hóa học đến lớp 12 (Toán, Văn, Anh, Sử + 4 môn lựa chọn)
  learningSetForStrength: string[]; // Bao gồm Giáo dục thể chất (bắt buộc ở trường THPT)
  containsBothProjectedExams: boolean;
  containsProjectedSub1: boolean;
  containsProjectedSub2: boolean;
  additionalElectives: string[];
  additionalElectiveDetails: { subject: string; diemUuTien: number; tongTanSuat: number }[];
  top2AdditionalPriorityScore: number;
  allAdditionalPriorityScore: number;
  bestExamPairInCombo: ExamPairEvaluation;
  thptWishesBreakdown: WishComparisonBreakdown[];
  thptWishWeightScore: number;
  thptSupportedWishesOrders: number[];
  thptUnsatisfiedWishesOrders: number[];
  supportsNV1: boolean;
  supportsNV2: boolean;
  supportsNV3: boolean;
  supportedWishesCount: number;
  supportedWishesOrders: number[];
  unsatisfiedWishesOrders: number[];
  totalSatisfiedCombos: number;
  reachableCombosCount: number;
  // Điểm thành phần & tổng hợp MCDA
  diemNguyenVong: number;
  diemNangLuc: number | null;
  diemHolland: number | null;
  normalizedWeights: NormalizedCriterionWeights;
  diemTong: number;
  matchedStrengthSubjects: string[];
  matchedElectiveStrengths: string[];
  matchedCompulsoryStrengths: string[];
  declaredStrengthsCount: number;
  hasReliableHollandData: boolean;
  missingHollandWishes: number[];
  hollandScore: number;
  favoriteScore: number;
  score: number;
  rankTierLabel: string;
  rankingReason: string;
  strengths: string[];
  limitations: string[];
  isValidOption: boolean;
  exclusionReason?: string;
}

export interface ExcludedTHPTCombination {
  maToHopTHPT: string;
  electives: string[];
  reason: string;
}

export interface FrequencyConsultationResult {
  configVersion: string;
  wishesAnalysis: WishAnalysisResult[];
  frequencyTable: SubjectFrequencyRow[];
  excludedNonExamSubjects: SubjectFrequencyRow[];
  projectedPair: [string, string];
  projectedFourSubjects: string[];
  projectedEvaluation: ExamPairEvaluation;
  meetsAllWishesByFrequency: boolean;
  statusTag: 'FULL_MATCH' | 'PARTIAL_MATCH';
  statusBadgeText: string;
  selectionReasonText: string;
  examPairLimitationNotice: string | null;
  nv1UnavailableNotice: string | null;
  noValidThptComboNotice: string | null;
  missingHollandNotice: string | null;
  noStrengthsNotice: string | null;
  warnings: string[];
  tiedTopPairs: ExamPairEvaluation[];
  tiedTopOptions: EvaluatedTHPTCombination[];
  higherCoverageAlternatives: ExamPairEvaluation[];
  alternativePairs: ExamPairEvaluation[];
  evaluatedTHPTCombinations: EvaluatedTHPTCombination[];
  excludedTHPTCombinations: ExcludedTHPTCombination[];
  top3THPTCombinations: EvaluatedTHPTCombination[];
  anyTHPTContainsBothProjected: boolean;
  thptFallbackNotice: string | null;
  activeSupplementaryElectives: string[];
  nextPriorityCandidates: SubjectFrequencyRow[];
  hasEvaluableWishes: boolean;
  anyValidSupportsNV1: boolean;
  decisionSupportDisclaimer: string;
}

// =========================================================================
// HÀM HỖ TRỢ ĐỌC ĐIỂM HOLLAND & MÃ RIASEC ĐÁNG TIN CẬY (MỤC 5.3)
// =========================================================================
export function parseRiasecCodes(raw?: string): RiasecKey[] {
  if (!raw) return [];
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return [];
  const found: RiasecKey[] = [];
  for (const ch of cleaned) {
    if ((VALID_RIASEC_KEYS as readonly string[]).includes(ch) && !found.includes(ch as RiasecKey)) {
      found.push(ch as RiasecKey);
    }
  }
  return found;
}

export function extractStudentHollandScoreMap(
  studentHollandScores?: Partial<Record<RiasecKey, number | { totalScore: number }>>
): Record<RiasecKey, number> | null {
  if (!studentHollandScores) return null;
  let hasAnyKey = false;
  const result: Record<RiasecKey, number> = {
    R: 0,
    I: 0,
    A: 0,
    S: 0,
    E: 0,
    C: 0,
  };
  VALID_RIASEC_KEYS.forEach((k) => {
    const val = studentHollandScores[k];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      hasAnyKey = true;
      result[k] = Math.max(0, Math.min(CONSULTATION_CONFIG.hollandMaxScorePerGroup, val));
    } else if (val && typeof val === 'object' && typeof val.totalScore === 'number') {
      hasAnyKey = true;
      result[k] = Math.max(
        0,
        Math.min(CONSULTATION_CONFIG.hollandMaxScorePerGroup, val.totalScore)
      );
    }
  });
  return hasAnyKey ? result : null;
}

/**
 * Truy xuất mã Holland đáng tin cậy cho từng ngành từ dữ liệu thực tế:
 * 1. Mã maRIASEC gắn trực tiếp trên nguyện vọng / chương trình / tổ hợp trong Google Sheets.
 * 2. Khớp chính xác tên ngành trong bảng TRA_CUU_NGANH_NGHE của hệ thống.
 * Tuyệt đối không dùng AI tự suy diễn nếu không có dữ liệu đáng tin cậy.
 */
export function resolveWishHollandProfile(
  wish: UniversityWish,
  matchingCombos: ToHopXetTuyenItem[],
  chuongTrinhList?: ChuongTrinhItem[],
  hollandCareerMap?: Partial<Record<RiasecKey, HollandCareerLookupItem>>
): WishHollandProfile {
  // 1. Kiểm tra trực tiếp trên wish.maRIASEC
  const directCodes = parseRiasecCodes(wish.maRIASEC);
  if (directCodes.length > 0) {
    return {
      codes: directCodes,
      isReliable: true,
      source: 'DB_MA_RIASEC',
      sourceNote: `Mã RIASEC từ cơ sở dữ liệu tuyển sinh: ${directCodes.join('-')}`,
    };
  }

  // 2. Kiểm tra trên các dòng tổ hợp xét tuyển của ngành
  for (const c of matchingCombos) {
    const codes = parseRiasecCodes(c.maRIASEC || c.rawItem?.MaRIASEC || c.rawItem?.maRIASEC);
    if (codes.length > 0) {
      return {
        codes,
        isReliable: true,
        source: 'DB_MA_RIASEC',
        sourceNote: `Mã RIASEC từ dữ liệu ngành/tổ hợp: ${codes.join('-')}`,
      };
    }
  }

  // 3. Kiểm tra trên danh mục chương trình đào tạo
  if (chuongTrinhList && chuongTrinhList.length > 0) {
    const targetSchool = (wish.maTruongDH || '').trim().toUpperCase();
    const targetMajor = (wish.maNganh || '').trim().toUpperCase();
    const targetProg = (wish.maChuongTrinh || '').trim().toUpperCase();

    const matchedProg = chuongTrinhList.find((p) => {
      const pSchool = (p.maTruongDH || '').trim().toUpperCase();
      if (targetSchool && pSchool && pSchool !== targetSchool) return false;
      const pMajor = (p.maNganh || '').trim().toUpperCase();
      const pProg = (p.maChuongTrinh || '').trim().toUpperCase();
      return Boolean(
        (targetMajor && pMajor && pMajor === targetMajor) ||
          (targetProg && pProg && pProg === targetProg)
      );
    });

    const progCodes = parseRiasecCodes(
      matchedProg?.maRIASEC || matchedProg?.rawItem?.MaRIASEC || matchedProg?.rawItem?.maRIASEC
    );
    if (progCodes.length > 0) {
      return {
        codes: progCodes,
        isReliable: true,
        source: 'DB_MA_RIASEC',
        sourceNote: `Mã RIASEC từ danh mục chương trình đào tạo: ${progCodes.join('-')}`,
      };
    }
  }

  // 4. Tra cứu đối khớp tên ngành chính xác trong TRA_CUU_NGANH_NGHE (không suy diễn mờ)
  const majorNameNorm = (wish.tenNganh || '').trim().toLowerCase();
  if (majorNameNorm && hollandCareerMap) {
    const matchedCodes: RiasecKey[] = [];
    VALID_RIASEC_KEYS.forEach((k) => {
      const item = hollandCareerMap[k];
      if (!item) return;
      const candidateNames = new Set<string>(
        [
          ...(item.nganhNgheList || []),
          ...(item.nganhNgheGoiY || '')
            .split(/[;,\n]+/)
            .map((s) => s.trim())
            .filter(Boolean),
        ].map((s) => s.toLowerCase())
      );
      if (candidateNames.has(majorNameNorm)) {
        matchedCodes.push(k);
      }
    });

    if (matchedCodes.length > 0) {
      return {
        codes: matchedCodes,
        isReliable: true,
        source: 'VERIFIED_LOOKUP',
        sourceNote: `Đối khớp chính xác trong TRA_CUU_NGANH_NGHE: ${matchedCodes.join('-')}`,
      };
    }
  }

  return {
    codes: [],
    isReliable: false,
    source: 'UNAVAILABLE',
    sourceNote: 'Chưa có dữ liệu Holland đáng tin cậy cho ngành này trong cơ sở dữ liệu.',
  };
}

function normalizeYearStr(raw?: string): string {
  const s = (raw || '').trim();
  const match = s.match(/20\d{2}/);
  return match ? match[0] : s;
}

/**
 * BƯỚC 1: Truy xuất và kiểm định toàn bộ tổ hợp xét tuyển thực tế cho từng nguyện vọng (NV1, NV2, NV3)
 * Liên kết chặt chẽ theo: maTruongDH, maNganh/maChuongTrinh, phuongThucXetTuyen, namTuyenSinh.
 * Khử trùng hoàn toàn trước khi đánh giá và thống kê.
 */
export function extractWishesAdmissionCombos(
  activeWishes: UniversityWish[],
  toHopList: ToHopXetTuyenItem[],
  options?: {
    chuongTrinhList?: ChuongTrinhItem[];
    hollandCareerMap?: Partial<Record<RiasecKey, HollandCareerLookupItem>>;
  }
): WishAnalysisResult[] {
  return activeWishes.map((w, wishIdx) => {
    const targetSchool = (w.maTruongDH || '').trim().toUpperCase();
    const targetMajor = (w.maNganh || '').trim().toUpperCase();
    const targetProg = (w.maChuongTrinh || '').trim().toUpperCase();
    const targetMajorName = (w.tenNganh || '').trim().toLowerCase();
    const targetYear = normalizeYearStr(w.namTuyenSinh);

    const normSchoolName = (s: string) =>
      s
        .toLowerCase()
        .replace(/^trường\s+/i, '')
        .replace(/đại học/g, 'đh')
        .replace(/[–—-]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();

    const targetSchoolCleanName = w.tenTruongDH ? normSchoolName(w.tenTruongDH) : '';

    // Liên kết chặt chẽ theo trường đại học (KHÔNG gộp trường khác)
    let sameSchoolItems: ToHopXetTuyenItem[] = [];
    if (targetSchool) {
      sameSchoolItems = toHopList.filter(
        (item) => (item.maTruongDH || '').trim().toUpperCase() === targetSchool
      );
      if (sameSchoolItems.length === 0 && targetSchoolCleanName) {
        sameSchoolItems = toHopList.filter((item) => {
          const itemSchoolName = item.rawItem?.TenTruong
            ? normSchoolName(String(item.rawItem.TenTruong))
            : '';
          return Boolean(itemSchoolName && itemSchoolName === targetSchoolCleanName);
        });
      }
    } else if (targetSchoolCleanName) {
      sameSchoolItems = toHopList.filter((item) => {
        const itemSchoolName = item.rawItem?.TenTruong
          ? normSchoolName(String(item.rawItem.TenTruong))
          : '';
        return Boolean(itemSchoolName && itemSchoolName === targetSchoolCleanName);
      });
    }

    // Kiểm tra liên kết cơ bản của nguyện vọng
    const hasValidLinkage = Boolean(
      (targetSchool || targetSchoolCleanName) &&
        (targetMajor || targetProg || targetMajorName)
    );

    // Truy vấn theo MaNganh / MaChuongTrinh trong đúng trường
    let rawMatches = hasValidLinkage
      ? sameSchoolItems.filter((item) => {
          const itemMajor = (item.maNganh || '').trim().toUpperCase();
          const itemProg = (item.maChuongTrinh || '').trim().toUpperCase();
          if (targetMajor && itemMajor && itemMajor === targetMajor) return true;
          if (targetProg && itemProg && itemProg === targetProg) return true;
          return false;
        })
      : [];

    // Fallback theo tên ngành chính xác trong cùng trường nếu thiếu mã ngành
    if (rawMatches.length === 0 && hasValidLinkage && targetMajorName) {
      rawMatches = sameSchoolItems.filter((item) => {
        const itemMajorName = (item.tenNganh || '').trim().toLowerCase();
        return itemMajorName && itemMajorName === targetMajorName;
      });
    }

    // Lọc theo năm tuyển sinh: ưu tiên năm yêu cầu hoặc năm mới nhất nếu CSDL chứa nhiều năm
    const availableYears = Array.from(
      new Set(
        rawMatches
          .map((item) => normalizeYearStr(item.namTuyenSinh || item.rawItem?.NamTuyenSinh))
          .filter(Boolean)
      )
    ).sort();

    let yearFilteredMatches = rawMatches;
    let selectedYear = targetYear;
    if (targetYear) {
      const exactYearRows = rawMatches.filter((item) => {
        const y = normalizeYearStr(item.namTuyenSinh || item.rawItem?.NamTuyenSinh);
        return !y || y === targetYear;
      });
      yearFilteredMatches = exactYearRows;
    } else if (availableYears.length > 1) {
      selectedYear = availableYears[availableYears.length - 1];
      yearFilteredMatches = rawMatches.filter((item) => {
        const y = normalizeYearStr(item.namTuyenSinh || item.rawItem?.NamTuyenSinh);
        return !y || y === selectedYear;
      });
    } else if (availableYears.length === 1) {
      selectedYear = availableYears[0];
    }

    // Khử trùng hoàn toàn & phân tách phương thức thi tốt nghiệp với phương thức ngoài phạm vi
    const seenExamComboKeys = new Set<string>();
    const seenNonExamKeys = new Set<string>();
    const matchingCombos: ToHopXetTuyenItem[] = [];
    const comboDetails: AdmissionComboDetail[] = [];
    const nonExamMethodEntries: NonExamMethodEntry[] = [];
    let hasContradictoryData = false;
    let emptySubjectsRowCount = 0;

    // Kiểm tra mâu thuẫn: cùng mã tổ hợp (trong cùng phương thức & năm) nhưng bộ môn khác hẳn nhau một cách bất thường?
    // Lưu ý: chỉ coi là dữ liệu lỗi/mâu thuẫn khi có dòng bị rỗng toàn bộ môn hoặc thiếu mã trường/ngành
    yearFilteredMatches.forEach((item) => {
      const comboCode = (item.maToHop || '').trim().toUpperCase();
      const method = (item.phuongThucXetTuyen || item.rawItem?.PhuongThucXetTuyen || '').trim();
      const itemYear = normalizeYearStr(item.namTuyenSinh || item.rawItem?.NamTuyenSinh) || selectedYear;
      const notes = (item.dieuKienGhiChu || '').trim();

      const raw1 = item.mon1 || item.rawItem?.MonThi1 || item.rawItem?.Mon1 || '';
      const raw2 = item.mon2 || item.rawItem?.MonThi2 || item.rawItem?.Mon2 || '';
      const raw3 = item.mon3 || item.rawItem?.MonThi3 || item.rawItem?.Mon3 || '';
      const raw4 = item.mon4 || item.rawItem?.Mon4NeuCo || item.rawItem?.Mon4 || '';
      const rawSubs = [raw1, raw2, raw3, raw4]
        .map((s) => (s || '').trim())
        .filter((s) => !isPlaceholderSubjectValue(s));

      const usesGradExam = isGraduationExamAdmissionMethod(method, comboCode, notes);

      if (!usesGradExam) {
        const nonExamKey = `${comboCode}__${method.toLowerCase()}__${itemYear}__${rawSubs.join('|')}`;
        if (!seenNonExamKeys.has(nonExamKey)) {
          seenNonExamKeys.add(nonExamKey);
          nonExamMethodEntries.push({
            code: comboCode,
            method: method || 'Phương thức ngoài kỳ thi tốt nghiệp THPT',
            namTuyenSinh: itemYear,
            rawSubjects: rawSubs,
            notes,
          });
        }
        return;
      }

      if (rawSubs.length === 0) {
        emptySubjectsRowCount++;
        return;
      }

      const classified = rawSubs.map((rs) => classifyAdmissionComponent(rs));
      const normSubs = Array.from(
        new Set(classified.map((c) => c.normalizedName).filter(Boolean))
      );
      const academicExamComponents = Array.from(
        new Set(
          classified
            .filter((c) => c.isGraduationExamSubject)
            .map((c) => c.normalizedName)
            .filter(Boolean)
        )
      );
      const aptitudeComponents = Array.from(
        new Set(
          classified
            .filter((c) => c.category === 'APTITUDE_SUPPLEMENTAL')
            .map((c) => c.raw)
            .filter(Boolean)
        )
      );
      const otherSupplementalComponents = Array.from(
        new Set(
          classified
            .filter((c) => c.category === 'OTHER_SUPPLEMENTAL')
            .map((c) => c.raw)
            .filter(Boolean)
        )
      );

      // Nếu ghi chú điều kiện có nhắc đến ĐGNL, IELTS, chứng chỉ, năng khiếu... ghi nhận thêm vào điều kiện bổ sung
      const notesLower = notes.toLowerCase();
      if (
        notes &&
        (APTITUDE_PATTERNS.some((re) => re.test(notesLower)) ||
          OTHER_SUPPLEMENTAL_PATTERNS.some((re) => re.test(notesLower)))
      ) {
        if (APTITUDE_PATTERNS.some((re) => re.test(notesLower))) {
          if (!aptitudeComponents.some((a) => notes.includes(a))) {
            // Chỉ gắn ghi chú nếu chưa nằm trong danh sách môn
          }
        }
      }

      const sortedSubjectsKey = [...normSubs].sort().join('_');
      const dedupKey = `${comboCode}__${method.toLowerCase()}__${itemYear}__${sortedSubjectsKey}`;

      if (!seenExamComboKeys.has(dedupKey)) {
        seenExamComboKeys.add(dedupKey);
        const normalizedComboItem: ToHopXetTuyenItem = {
          ...item,
          mon1: raw1 || item.mon1,
          mon2: raw2 || item.mon2,
          mon3: raw3 || item.mon3,
          mon4: raw4 || item.mon4,
          phuongThucXetTuyen: method || item.phuongThucXetTuyen,
          namTuyenSinh: itemYear || item.namTuyenSinh,
        };
        matchingCombos.push(normalizedComboItem);

        comboDetails.push({
          combo: normalizedComboItem,
          code: comboCode,
          name: item.tenToHop || '',
          rawSubjects: rawSubs,
          subjects: normSubs,
          academicExamComponents,
          aptitudeComponents,
          otherSupplementalComponents,
          hasSupplementalConditions:
            aptitudeComponents.length > 0 || otherSupplementalComponents.length > 0,
          notes,
          method: method || 'Điểm thi tốt nghiệp THPT',
          namTuyenSinh: itemYear,
          maRIASEC: (item.maRIASEC || item.rawItem?.MaRIASEC || '').trim(),
        });
      }
    });

    // Kiểm tra mâu thuẫn dữ liệu: cùng một mã tổ hợp chuẩn (như A00, D01) trong cùng trường/ngành nhưng liệt kê hai bộ môn hoàn toàn mâu thuẫn
    // Hoặc có dòng tổ hợp nhưng không có môn nào hợp lệ
    if (emptySubjectsRowCount > 0 && comboDetails.length === 0) {
      hasContradictoryData = true;
    }

    // Kiểm tra nếu không có môn thi văn hóa nào trong combo (chỉ toàn ký tự lỗi hoặc rỗng)
    const validExamCombos = comboDetails.filter((cd) => cd.academicExamComponents.length > 0);
    if (comboDetails.length > 0 && validExamCombos.length === 0) {
      hasContradictoryData = true;
    }

    const hasOnlyNonExamMethods =
      validExamCombos.length === 0 && nonExamMethodEntries.length > 0;

    let dataQualityReason: string | null = null;
    if (!hasValidLinkage) {
      dataQualityReason = 'Thiếu thông tin liên kết trường đại học hoặc ngành đào tạo.';
    } else if (hasOnlyNonExamMethods) {
      dataQualityReason = `Ngành chỉ có phương thức không dùng điểm thi tốt nghiệp THPT (${nonExamMethodEntries
        .map((e) => e.method)
        .filter(Boolean)
        .join(', ')}), nằm ngoài phạm vi chọn 2 môn thi tốt nghiệp.`;
    } else if (hasContradictoryData) {
      dataQualityReason = 'Dữ liệu tổ hợp môn xét tuyển của ngành không đầy đủ hoặc bị thiếu môn thành phần.';
    } else if (validExamCombos.length === 0) {
      dataQualityReason = 'Chưa có dữ liệu tổ hợp xét tuyển dùng điểm thi tốt nghiệp THPT trong cơ sở dữ liệu.';
    }

    const isVerified = validExamCombos.length > 0;
    const allExamGroupCodes = Array.from(
      new Set(validExamCombos.map((c) => c.code).filter(Boolean))
    );

    const allSubjects = new Set<string>();
    validExamCombos.forEach((cd) => {
      cd.academicExamComponents.forEach((s) => allSubjects.add(s));
    });

    const subjectsArr = Array.from(allSubjects);
    const compulsoryNeeded = subjectsArr.filter((s) =>
      (COMPULSORY_THPT_CORE as readonly string[]).includes(s)
    );
    const electivesNeeded = subjectsArr.filter(
      (s) => !(COMPULSORY_THPT_CORE as readonly string[]).includes(s)
    );
    const notes = matchingCombos.find((c) => c.dieuKienGhiChu)?.dieuKienGhiChu || '';
    const prospectusUrl =
      matchingCombos.find((c) => c.urlDeAnTuyenSinh)?.urlDeAnTuyenSinh || '';

    const hollandProfile = resolveWishHollandProfile(
      w,
      matchingCombos,
      options?.chuongTrinhList,
      options?.hollandCareerMap
    );

    return {
      wish: w,
      wishOrder: w.order || wishIdx + 1,
      verifiedCombos: matchingCombos,
      comboDetails: validExamCombos,
      nonExamMethodEntries,
      allExamGroupCodes,
      requiredSubjects: subjectsArr,
      electiveSubjectsNeeded: electivesNeeded,
      compulsorySubjectsNeeded: compulsoryNeeded,
      isVerified,
      hasOnlyNonExamMethods,
      hasContradictoryData,
      dataQualityReason,
      hollandProfile,
      namTuyenSinh: selectedYear,
      notes,
      prospectusUrl,
    };
  });
}

/**
 * Thống kê tham khảo mức độ xuất hiện của từng môn trong các tổ hợp đã KHỬ TRÙNG (Mục 4.5, Test 5)
 */
export function computeSubjectFrequencyStats(
  wishesAnalysis: WishAnalysisResult[],
  favoriteSubjects: string[] = []
): {
  frequencyTable: SubjectFrequencyRow[];
  excludedNonExamSubjects: SubjectFrequencyRow[];
} {
  const statsMap = new Map<
    string,
    {
      tanSuatNV1: number;
      tanSuatNV2: number;
      tanSuatNV3: number;
      wishesSet: Set<number>;
      combosSet: Set<string>;
    }
  >();

  wishesAnalysis.forEach((wa, idx) => {
    const order = wa.wishOrder || idx + 1;
    if (order < 1 || order > 3) return;

    wa.comboDetails.forEach((cd) => {
      const uniqueSubjectsInCombo = new Set(cd.subjects);
      uniqueSubjectsInCombo.forEach((sub) => {
        if (!sub || sub === 'Toán' || sub === 'Ngữ văn') return;

        if (!statsMap.has(sub)) {
          statsMap.set(sub, {
            tanSuatNV1: 0,
            tanSuatNV2: 0,
            tanSuatNV3: 0,
            wishesSet: new Set<number>(),
            combosSet: new Set<string>(),
          });
        }
        const entry = statsMap.get(sub)!;
        if (order === 1) entry.tanSuatNV1 += 1;
        else if (order === 2) entry.tanSuatNV2 += 1;
        else if (order === 3) entry.tanSuatNV3 += 1;

        entry.wishesSet.add(order);
        if (cd.code) entry.combosSet.add(`${cd.code} (NV${order})`);
      });
    });
  });

  const normFavorites = favoriteSubjects.map(normalizeSubjectName);

  const allRows: SubjectFrequencyRow[] = Array.from(statsMap.entries()).map(([subject, data]) => {
    const tongTanSuat = data.tanSuatNV1 + data.tanSuatNV2 + data.tanSuatNV3;
    const diemUuTien =
      (WISH_PRIORITY_WEIGHTS[1] ?? 3) * data.tanSuatNV1 +
      (WISH_PRIORITY_WEIGHTS[2] ?? 2) * data.tanSuatNV2 +
      (WISH_PRIORITY_WEIGHTS[3] ?? 1) * data.tanSuatNV3;

    return {
      subject,
      tanSuatNV1: data.tanSuatNV1,
      tanSuatNV2: data.tanSuatNV2,
      tanSuatNV3: data.tanSuatNV3,
      tongTanSuat,
      diemUuTien,
      isValidGraduationExam: VALID_GRADUATION_ELECTIVES.has(subject),
      wishesAppearing: Array.from(data.wishesSet).sort((a, b) => a - b),
      combosAppearing: Array.from(data.combosSet),
    };
  });

  const sortRows = (a: SubjectFrequencyRow, b: SubjectFrequencyRow) => {
    if (b.diemUuTien !== a.diemUuTien) return b.diemUuTien - a.diemUuTien;
    if (b.tanSuatNV1 !== a.tanSuatNV1) return b.tanSuatNV1 - a.tanSuatNV1;
    if (b.tongTanSuat !== a.tongTanSuat) return b.tongTanSuat - a.tongTanSuat;
    const aFav = normFavorites.includes(a.subject) ? 1 : 0;
    const bFav = normFavorites.includes(b.subject) ? 1 : 0;
    if (bFav !== aFav) return bFav - aFav;
    return a.subject.localeCompare(b.subject, 'vi');
  };

  const frequencyTable = allRows.filter((r) => r.isValidGraduationExam).sort(sortRows);
  const excludedNonExamSubjects = allRows.filter((r) => !r.isValidGraduationExam).sort(sortRows);

  return { frequencyTable, excludedNonExamSubjects };
}

// =========================================================================
// TÍNH ĐIỂM THÀNH PHẦN & ĐÁNH GIÁ THEO NGUYỆN VỌNG (MỤC 5 & MỤC 6)
// =========================================================================
function computeWishHollandMatchScore(
  hollandProfile: WishHollandProfile,
  studentScores: Record<RiasecKey, number> | null
): number | null {
  if (!hollandProfile.isReliable || hollandProfile.codes.length === 0 || !studentScores) {
    return null;
  }
  const maxPerGroup = CONSULTATION_CONFIG.hollandMaxScorePerGroup;
  const ratios = hollandProfile.codes.map((code) => (studentScores[code] ?? 0) / maxPerGroup);
  const avgRatio = ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
  return Number((100 * avgRatio).toFixed(2));
}

function computeNormalizedWeights(params: {
  hasEvaluableWishes: boolean;
  hasStrengths: boolean;
  hasHolland: boolean;
}): NormalizedCriterionWeights {
  const wNV = params.hasEvaluableWishes ? CONSULTATION_CONFIG.criteriaWeights.nguyenVong : 0;
  const wNL = params.hasStrengths ? CONSULTATION_CONFIG.criteriaWeights.nangLuc : 0;
  const wHL = params.hasHolland ? CONSULTATION_CONFIG.criteriaWeights.holland : 0;
  const total = wNV + wNL + wHL;
  if (total <= 0) {
    return { nguyenVong: 0, nangLuc: 0, holland: 0 };
  }
  return {
    nguyenVong: wNV / total,
    nangLuc: wNL / total,
    holland: wHL / total,
  };
}

/**
 * Đối chiếu một tập hợp môn học (tập môn học THPT hoặc 4 môn thi tốt nghiệp)
 * với toàn bộ tổ hợp xét tuyển của từng nguyện vọng.
 */
export function evaluateSubjectSetAgainstWishes(
  subjectSet: Set<string>,
  wishesAnalysis: WishAnalysisResult[],
  thptStudiedSet?: Set<string>,
  studentHollandScoresMap?: Record<RiasecKey, number> | null
): {
  breakdown: WishComparisonBreakdown[];
  satisfiedWishesCount: number;
  evaluableWishesCount: number;
  wishWeightScore: number;
  maxPossibleWishWeightScore: number;
  diemNguyenVong: number;
  diemHolland: number | null;
  missingHollandWishes: number[];
  partialOneMissingWishesCount: number;
  supportsNV1: boolean;
  supportsNV2: boolean;
  supportsNV3: boolean;
  totalSatisfiedCombos: number;
} {
  let satisfiedWishesCount = 0;
  let evaluableWishesCount = 0;
  let wishWeightScore = 0;
  let maxPossibleWishWeightScore = 0;
  let partialOneMissingWishesCount = 0;
  let supportsNV1 = false;
  let supportsNV2 = false;
  let supportsNV3 = false;
  let totalSatisfiedCombos = 0;

  let hollandWeightedSum = 0;
  let hollandWeightDenom = 0;
  const missingHollandWishes: number[] = [];

  const breakdown: WishComparisonBreakdown[] = wishesAnalysis.map((wa, wIdx) => {
    const order = wa.wishOrder || wIdx + 1;
    const weight = WISH_PRIORITY_WEIGHTS[order] ?? 0;
    const isEvaluable = wa.comboDetails.length > 0;
    if (isEvaluable) {
      evaluableWishesCount++;
      maxPossibleWishWeightScore += weight;
    }

    const satisfiedCombos: SatisfiedComboItem[] = [];
    const partialCombos: NonSatisfiedComboItem[] = [];
    const unmatchedCombos: NonSatisfiedComboItem[] = [];
    const thptCoveredComboCodes: string[] = [];

    wa.comboDetails.forEach((cd) => {
      const missing = cd.academicExamComponents.filter((sub) => !subjectSet.has(sub));
      const matched = cd.academicExamComponents.filter((sub) => subjectSet.has(sub));

      const missingFromTHPT = thptStudiedSet
        ? cd.academicExamComponents.filter((sub) => !thptStudiedSet.has(sub))
        : undefined;
      const coveredByTHPTSubjects = thptStudiedSet
        ? (missingFromTHPT?.length ?? 0) === 0
        : undefined;

      if (coveredByTHPTSubjects && cd.code) {
        thptCoveredComboCodes.push(cd.code);
      }

      if (cd.academicExamComponents.length > 0 && missing.length === 0) {
        satisfiedCombos.push({
          code: cd.code,
          subjects: cd.subjects,
          academicExamComponents: cd.academicExamComponents,
          aptitudeComponents: cd.aptitudeComponents,
          otherSupplementalComponents: cd.otherSupplementalComponents,
          rawSubjects: cd.rawSubjects,
          notes: cd.notes,
          method: cd.method,
          namTuyenSinh: cd.namTuyenSinh,
          hasSupplementalConditions: cd.hasSupplementalConditions,
        });
      } else {
        const item: NonSatisfiedComboItem = {
          code: cd.code,
          subjects: cd.subjects,
          academicExamComponents: cd.academicExamComponents,
          aptitudeComponents: cd.aptitudeComponents,
          otherSupplementalComponents: cd.otherSupplementalComponents,
          rawSubjects: cd.rawSubjects,
          missing,
          matched,
          notes: cd.notes,
          method: cd.method,
          isPartialMatch: matched.length > 0,
          coveredByTHPTSubjects,
          missingFromTHPT,
        };
        partialCombos.push(item);
        if (matched.length === 0) {
          unmatchedCombos.push(item);
        }
      }
    });

    partialCombos.sort((a, b) => {
      if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
      return b.matched.length - a.matched.length;
    });

    const isSatisfied = satisfiedCombos.length > 0;

    // Ưu tiên tổ hợp đạt KHÔNG có điều kiện bổ sung trước, rồi mới tới tổ hợp có điều kiện bổ sung
    satisfiedCombos.sort((a, b) => {
      if (a.hasSupplementalConditions !== b.hasSupplementalConditions) {
        return a.hasSupplementalConditions ? 1 : -1;
      }
      return a.code.localeCompare(b.code, 'vi');
    });

    const hasCleanSatisfied = satisfiedCombos.some((c) => !c.hasSupplementalConditions);
    const allSatisfiedSupplementalConditions = Array.from(
      new Set(
        satisfiedCombos.flatMap((c) => [
          ...c.aptitudeComponents,
          ...c.otherSupplementalComponents,
        ])
      )
    );

    const wishHollandScore = computeWishHollandMatchScore(
      wa.hollandProfile,
      studentHollandScoresMap || null
    );

    if (isSatisfied) {
      satisfiedWishesCount++;
      wishWeightScore += weight;
      if (order === 1) supportsNV1 = true;
      if (order === 2) supportsNV2 = true;
      if (order === 3) supportsNV3 = true;
      totalSatisfiedCombos += satisfiedCombos.length;

      if (wishHollandScore !== null) {
        hollandWeightedSum += weight * wishHollandScore;
        hollandWeightDenom += weight;
      } else {
        missingHollandWishes.push(order);
      }
    } else if (partialCombos.some((pc) => pc.missing.length === 1)) {
      partialOneMissingWishesCount++;
    }

    // Xác định 4 trạng thái chuẩn (Mục 7)
    let wishStatus: WishEvaluationStatus = 'SUBJECTS_NOT_MET';
    let matchLevel: 'FULL' | 'PARTIAL' | 'NONE' = 'NONE';
    let matchLabel = '';

    if (!isEvaluable) {
      wishStatus = 'INSUFFICIENT_DATA';
      matchLevel = 'NONE';
      matchLabel =
        wa.dataQualityReason || WISH_STATUS_LABELS.INSUFFICIENT_DATA;
    } else if (isSatisfied) {
      matchLevel = 'FULL';
      if (hasCleanSatisfied) {
        wishStatus = 'SUBJECTS_MET';
        const codes = satisfiedCombos
          .filter((c) => !c.hasSupplementalConditions)
          .map((c) => c.code)
          .filter(Boolean)
          .join(', ');
        matchLabel = `${WISH_STATUS_LABELS.SUBJECTS_MET}${codes ? ` (${codes})` : ''}`;
      } else {
        wishStatus = 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED';
        const codes = satisfiedCombos.map((c) => c.code).filter(Boolean).join(', ');
        matchLabel = `${WISH_STATUS_LABELS.SUBJECTS_MET_SUPPLEMENTAL_REQUIRED}${codes ? ` (${codes})` : ''}${
          allSatisfiedSupplementalConditions.length > 0
            ? ` — Cần bổ sung: ${allSatisfiedSupplementalConditions.join(', ')}`
            : ''
        }`;
      }
    } else {
      wishStatus = 'SUBJECTS_NOT_MET';
      const hasAnyPartial = partialCombos.some((pc) => pc.matched.length > 0);
      matchLevel = hasAnyPartial ? 'PARTIAL' : 'NONE';
      const bestPartial = partialCombos[0];
      matchLabel = bestPartial
        ? `${WISH_STATUS_LABELS.SUBJECTS_NOT_MET} (${bestPartial.code || 'tổ hợp'} thiếu ${bestPartial.missing.join(', ')})`
        : WISH_STATUS_LABELS.SUBJECTS_NOT_MET;
    }

    const methodList = Array.from(
      new Set([
        ...wa.comboDetails.map((c) => c.method).filter(Boolean),
        ...wa.nonExamMethodEntries.map((c) => c.method).filter(Boolean),
      ])
    );

    return {
      wish: wa.wish,
      order,
      schoolName: wa.wish.tenVietTat || wa.wish.tenTruongDH || '',
      majorName: wa.wish.tenNganh || '',
      methodSummary: methodList.join('; ') || 'Thi tốt nghiệp THPT',
      namTuyenSinh: wa.namTuyenSinh || '',
      isSatisfied,
      wishStatus,
      wishStatusLabel: WISH_STATUS_LABELS[wishStatus],
      hasSupplementalConditions:
        wishStatus === 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED',
      supplementalConditions: allSatisfiedSupplementalConditions,
      allCombos: wa.comboDetails,
      nonExamMethodEntries: wa.nonExamMethodEntries,
      satisfiedCombos,
      partialCombos,
      unmatchedCombos,
      thptCoveredComboCodes,
      hollandProfile: wa.hollandProfile,
      wishHollandScore,
      matchLevel,
      matchLabel,
    };
  });

  const diemNguyenVong =
    maxPossibleWishWeightScore > 0
      ? Number(((100 * wishWeightScore) / maxPossibleWishWeightScore).toFixed(2))
      : 0;

  const diemHolland =
    hollandWeightDenom > 0
      ? Number((hollandWeightedSum / hollandWeightDenom).toFixed(2))
      : null;

  return {
    breakdown,
    satisfiedWishesCount,
    evaluableWishesCount,
    wishWeightScore,
    maxPossibleWishWeightScore,
    diemNguyenVong,
    diemHolland,
    missingHollandWishes,
    partialOneMissingWishesCount,
    supportsNV1,
    supportsNV2,
    supportsNV3,
    totalSatisfiedCombos,
  };
}

/**
 * Tính tần suất có trọng số của cặp môn thi trong dữ liệu tổ hợp đã khử trùng
 */
function computePairFrequencyWeighted(
  s1: string,
  s2: string,
  wishesAnalysis: WishAnalysisResult[]
): number {
  let score = 0;
  wishesAnalysis.forEach((wa, idx) => {
    const order = wa.wishOrder || idx + 1;
    const weight = WISH_PRIORITY_WEIGHTS[order] ?? 0;
    wa.comboDetails.forEach((cd) => {
      if (cd.academicExamComponents.includes(s1)) score += weight;
      if (cd.academicExamComponents.includes(s2)) score += weight;
    });
  });
  return score;
}

/**
 * Xác định vai trò từng môn trong cặp môn thi tốt nghiệp tự chọn (Bắt buộc theo nguyện vọng vs Đề xuất bổ trợ)
 */
function determinePairSubjectRoles(
  s1: string,
  s2: string,
  breakdown: WishComparisonBreakdown[],
  wishesAnalysis: WishAnalysisResult[]
): {
  sub1Role: ExamSubjectRole;
  sub2Role: ExamSubjectRole;
  sub1Reason: string;
  sub2Reason: string;
} {
  // Môn được xem là "Bắt buộc theo nguyện vọng" nếu việc loại bỏ môn đó khỏi cặp thi
  // làm giảm số nguyện vọng đạt được (hoặc giảm trọng số nguyện vọng đạt)
  const checkIfEssential = (subjectToTest: string, otherSubject: string): {
    essential: boolean;
    supportingWishes: string[];
  } => {
    const testSetWith = new Set(['Toán', 'Ngữ văn', subjectToTest, otherSubject]);
    const testSetWithout = new Set(['Toán', 'Ngữ văn', otherSubject]);

    let weightWith = 0;
    let weightWithout = 0;
    const supportingWishes: string[] = [];

    wishesAnalysis.forEach((wa, idx) => {
      const order = wa.wishOrder || idx + 1;
      const w = WISH_PRIORITY_WEIGHTS[order] ?? 0;
      const satWithCombos = wa.comboDetails.filter(
        (cd) =>
          cd.academicExamComponents.length > 0 &&
          cd.academicExamComponents.every((sub) => testSetWith.has(sub))
      );
      const satWithoutCombos = wa.comboDetails.filter(
        (cd) =>
          cd.academicExamComponents.length > 0 &&
          cd.academicExamComponents.every((sub) => testSetWithout.has(sub))
      );

      if (satWithCombos.length > 0) {
        weightWith += w;
        const usesSubject = satWithCombos.some((cd) =>
          cd.academicExamComponents.includes(subjectToTest)
        );
        if (usesSubject) {
          supportingWishes.push(
            `NV${order} (${satWithCombos
              .filter((cd) => cd.academicExamComponents.includes(subjectToTest))
              .map((cd) => cd.code)
              .filter(Boolean)
              .join(', ')})`
          );
        }
      }
      if (satWithoutCombos.length > 0) {
        weightWithout += w;
      }
    });

    return {
      essential: weightWith > weightWithout,
      supportingWishes,
    };
  };

  const r1 = checkIfEssential(s1, s2);
  const r2 = checkIfEssential(s2, s1);

  const sub1Role: ExamSubjectRole = r1.essential
    ? 'REQUIRED_BY_WISH'
    : 'SUPPLEMENTARY_SUPPORT';
  const sub2Role: ExamSubjectRole = r2.essential
    ? 'REQUIRED_BY_WISH'
    : 'SUPPLEMENTARY_SUPPORT';

  const satDesc = breakdown
    .filter((b) => b.isSatisfied)
    .map((b) => `NV${b.order}`)
    .join(', ');

  const sub1Reason =
    sub1Role === 'REQUIRED_BY_WISH'
      ? `Môn thi tự chọn bắt buộc theo tổ hợp xét tuyển của ${r1.supportingWishes.join('; ')}.`
      : `Môn thi đề xuất bổ trợ (đáp ứng đủ 02 môn tự chọn theo quy chế khi ${satDesc || 'các nguyện vọng'} chỉ yêu cầu 1 môn tự chọn hoặc chỉ yêu cầu Toán, Ngữ văn).`;

  const sub2Reason =
    sub2Role === 'REQUIRED_BY_WISH'
      ? `Môn thi tự chọn bắt buộc theo tổ hợp xét tuyển của ${r2.supportingWishes.join('; ')}.`
      : `Môn thi đề xuất bổ trợ (từ danh mục môn hợp lệ của trường dựa trên năng lực bản thân, định hướng Holland và dữ liệu tuyển sinh).`;

  return { sub1Role, sub2Role, sub1Reason, sub2Reason };
}

/**
 * Đối chiếu một cặp 02 môn thi tự chọn (+ Toán, Ngữ văn) với TỪNG tổ hợp của TỪNG nguyện vọng
 */
export function evaluateExamPairAgainstWishes(
  sub1: string,
  sub2: string,
  wishesAnalysis: WishAnalysisResult[],
  freqMap: Map<string, SubjectFrequencyRow>,
  options?: {
    favoriteSubjects?: string[];
    dominantHollandCode?: RiasecKey;
    studentHollandScoresMap?: Record<RiasecKey, number> | null;
    thptStudiedSet?: Set<string>;
    comboDiemNangLuc?: number | null;
  }
): ExamPairEvaluation {
  const s1Norm = normalizeSubjectName(sub1);
  const s2Norm = normalizeSubjectName(sub2);
  const fourSubjects = Array.from(new Set(['Toán', 'Ngữ văn', s1Norm, s2Norm].filter(Boolean)));
  const examSet = new Set(fourSubjects);

  const evalRes = evaluateSubjectSetAgainstWishes(
    examSet,
    wishesAnalysis,
    options?.thptStudiedSet,
    options?.studentHollandScoresMap
  );

  const allWishesSatisfied =
    evalRes.evaluableWishesCount > 0 &&
    evalRes.satisfiedWishesCount === evalRes.evaluableWishesCount;

  const normFavs = Array.from(
    new Set((options?.favoriteSubjects || []).map(normalizeSubjectName).filter(Boolean))
  );

  // Tính DiemNangLuc: nếu truyền từ tổ hợp THPT thì dùng đúng tập môn học thực tế của tổ hợp THPT đó;
  // nếu đánh giá độc lập ngoài tổ hợp THPT, tính trên tập môn học THPT tối thiểu + 2 môn thi đang xét.
  let diemNangLuc: number | null =
    options?.comboDiemNangLuc !== undefined ? options.comboDiemNangLuc : null;
  if (options?.comboDiemNangLuc === undefined) {
    if (normFavs.length === 0) {
      diemNangLuc = null;
    } else {
      const learningSet = new Set([
        ...COMPULSORY_THPT_LEARNING_SUBJECTS,
        s1Norm,
        s2Norm,
      ]);
      const matched = normFavs.filter((f) => learningSet.has(f)).length;
      diemNangLuc = Number(((100 * matched) / normFavs.length).toFixed(2));
    }
  }

  const normalizedWeights = computeNormalizedWeights({
    hasEvaluableWishes: evalRes.evaluableWishesCount > 0,
    hasStrengths: diemNangLuc !== null,
    hasHolland: evalRes.diemHolland !== null,
  });

  const diemTong = Number(
    Math.min(
      100,
      Math.max(
        0,
        normalizedWeights.nguyenVong * evalRes.diemNguyenVong +
          normalizedWeights.nangLuc * (diemNangLuc ?? 0) +
          normalizedWeights.holland * (evalRes.diemHolland ?? 0)
      )
    ).toFixed(2)
  );

  // Điểm hỗ trợ chọn môn bổ trợ (khi chọn sub2 hoặc sub1-sub2 bên trong cùng 1 tổ hợp THPT)
  const hollandSupportSubs = options?.dominantHollandCode
    ? HOLLAND_SUPPORT_SUBJECTS_MAP[options.dominantHollandCode] || []
    : [];
  let preferenceScore = 0;
  [s1Norm, s2Norm].forEach((s) => {
    if (normFavs.includes(s)) preferenceScore += 10;
    if (hollandSupportSubs.includes(s)) preferenceScore += 5;
  });

  const p1 = freqMap.get(s1Norm)?.diemUuTien || 0;
  const p2 = freqMap.get(s2Norm)?.diemUuTien || 0;
  const frequencyPrioritySum = p1 + p2;
  const pairFrequencyWeighted = computePairFrequencyWeighted(s1Norm, s2Norm, wishesAnalysis);

  const roles = determinePairSubjectRoles(s1Norm, s2Norm, evalRes.breakdown, wishesAnalysis);

  // Sắp xếp thứ tự hiển thị: môn REQUIRED_BY_WISH lên trước nếu môn kia là SUPPLEMENTARY_SUPPORT
  let finalSub1 = s1Norm;
  let finalSub2 = s2Norm;
  let finalRole1 = roles.sub1Role;
  let finalRole2 = roles.sub2Role;
  let finalReason1 = roles.sub1Reason;
  let finalReason2 = roles.sub2Reason;

  if (roles.sub1Role === 'SUPPLEMENTARY_SUPPORT' && roles.sub2Role === 'REQUIRED_BY_WISH') {
    finalSub1 = s2Norm;
    finalSub2 = s1Norm;
    finalRole1 = roles.sub2Role;
    finalRole2 = roles.sub1Role;
    finalReason1 = roles.sub2Reason;
    finalReason2 = roles.sub1Reason;
  }

  const hasNV1 = wishesAnalysis.some(
    (wa, idx) => (wa.wishOrder || idx + 1) === 1 && wa.comboDetails.length > 0
  );

  const coverageScore =
    (hasNV1 && evalRes.supportsNV1 ? 1_000_000 : 0) +
    diemTong * 1000 +
    evalRes.satisfiedWishesCount * 100 +
    pairFrequencyWeighted;

  return {
    sub1: finalSub1,
    sub2: finalSub2,
    sub1Role: finalRole1,
    sub2Role: finalRole2,
    sub1RoleLabel:
      finalRole1 === 'REQUIRED_BY_WISH' ? 'Bắt buộc theo nguyện vọng' : 'Đề xuất bổ trợ',
    sub2RoleLabel:
      finalRole2 === 'REQUIRED_BY_WISH' ? 'Bắt buộc theo nguyện vọng' : 'Đề xuất bổ trợ',
    sub1Reason: finalReason1,
    sub2Reason: finalReason2,
    equivalentSecondSubjects: [],
    fourSubjects,
    satisfiedWishesCount: evalRes.satisfiedWishesCount,
    evaluableWishesCount: evalRes.evaluableWishesCount,
    wishWeightScore: evalRes.wishWeightScore,
    maxPossibleWishWeightScore: evalRes.maxPossibleWishWeightScore,
    diemNguyenVong: evalRes.diemNguyenVong,
    diemNangLuc,
    diemHolland: evalRes.diemHolland,
    normalizedWeights,
    diemTong,
    partialOneMissingWishesCount: evalRes.partialOneMissingWishesCount,
    supportsNV1: evalRes.supportsNV1,
    supportsNV2: evalRes.supportsNV2,
    supportsNV3: evalRes.supportsNV3,
    allWishesSatisfied,
    totalSatisfiedCombos: evalRes.totalSatisfiedCombos,
    preferenceScore,
    frequencyPrioritySum,
    pairFrequencyWeighted,
    breakdown: evalRes.breakdown,
    coverageScore,
  };
}

/**
 * So sánh 2 cặp môn thi tốt nghiệp (dùng cả trong phạm vi tổ hợp THPT và khi đối chiếu tổng thể):
 * 1. Đáp ứng NV1
 * 2. Tổng điểm MCDA (DiemTong)
 * 3. Tổng trọng số NV đạt (3-2-1)
 * 4. Số lượng NV đáp ứng đầy đủ
 * 5. Tần suất có trọng số trong tổ hợp đã khử trùng
 * 6. Mức phù hợp môn sở trường / Holland cho môn thi tự chọn (đặc biệt giúp chọn môn bổ trợ)
 * 7. Số tổ hợp xét tuyển đạt & thứ tự chữ cái ổn định
 */
export function compareExamPairEvaluations(a: ExamPairEvaluation, b: ExamPairEvaluation): number {
  if (a.supportsNV1 !== b.supportsNV1) return a.supportsNV1 ? -1 : 1;
  if (Math.abs(b.diemTong - a.diemTong) > 1e-6) return b.diemTong - a.diemTong;
  if (b.wishWeightScore !== a.wishWeightScore) return b.wishWeightScore - a.wishWeightScore;
  if (b.satisfiedWishesCount !== a.satisfiedWishesCount) {
    return b.satisfiedWishesCount - a.satisfiedWishesCount;
  }
  if (b.pairFrequencyWeighted !== a.pairFrequencyWeighted) {
    return b.pairFrequencyWeighted - a.pairFrequencyWeighted;
  }
  if (b.preferenceScore !== a.preferenceScore) {
    return b.preferenceScore - a.preferenceScore;
  }
  if (b.totalSatisfiedCombos !== a.totalSatisfiedCombos) {
    return b.totalSatisfiedCombos - a.totalSatisfiedCombos;
  }
  return `${a.sub1}|${a.sub2}`.localeCompare(`${b.sub1}|${b.sub2}`, 'vi');
}

function buildLimitationNotice(
  pairEval: ExamPairEvaluation,
  evaluableWishesCount: number
): string | null {
  if (evaluableWishesCount === 0 || pairEval.allWishesSatisfied) return null;

  const satisfiedList = pairEval.breakdown
    .filter((b) => b.isSatisfied)
    .map((b) => `NV${b.order} (${b.satisfiedCombos.map((c) => c.code).join(', ')})`);

  const unsatisfiedList = pairEval.breakdown
    .filter((b) => !b.isSatisfied && b.wishStatus !== 'INSUFFICIENT_DATA')
    .map((b) => {
      const bestPartial = b.partialCombos[0];
      if (!bestPartial) return `NV${b.order} (${b.majorName})`;
      const thptHint = bestPartial.coveredByTHPTSubjects
        ? ' — có học ở THPT nhưng không nằm cùng lúc trong 2 môn thi tự chọn'
        : '';
      return `NV${b.order} (tổ hợp gần nhất ${bestPartial.code} thiếu ${bestPartial.missing.join(', ')}${thptHint})`;
    });

  if (unsatisfiedList.length === 0) return null;

  return `Giới hạn phương án thi tốt nghiệp: Do thí sinh chỉ thi 02 môn tự chọn ngoài Toán và Ngữ văn, không có cặp 02 môn thi nào đáp ứng đồng thời toàn bộ ${evaluableWishesCount} nguyện vọng có dữ liệu thi tốt nghiệp. Phương án tối ưu nhất là ${pairEval.sub1} + ${pairEval.sub2} (đạt ${satisfiedList.length > 0 ? satisfiedList.join('; ') : 'chưa đạt NV nào'}; chưa đáp ứng: ${unsatisfiedList.join('; ')}).`;
}

function buildSelectionReasonText(
  pairEval: ExamPairEvaluation,
  wishesAnalysis: WishAnalysisResult[],
  sourceContext: 'THPT_COMBO' | 'OVERALL',
  thptComboCode?: string
): string {
  const evaluableCount = pairEval.evaluableWishesCount;
  if (evaluableCount === 0) {
    return `Chưa có đủ dữ liệu tổ hợp xét tuyển dùng điểm thi tốt nghiệp THPT cho các nguyện vọng đã chọn nên hệ thống chưa thể xác nhận mức độ đáp ứng môn thi.`;
  }

  const ctxPrefix =
    sourceContext === 'THPT_COMBO' && thptComboCode
      ? `Từ tập môn học thực tế đến lớp 12 của tổ hợp ${thptComboCode} (bao gồm 4 môn văn hóa bắt buộc và 4 môn lựa chọn), thuật toán đã đối chiếu toàn bộ các cặp 02 môn thi tốt nghiệp tự chọn hợp lệ với tổ hợp xét tuyển hoàn chỉnh của từng nguyện vọng.`
      : `Thuật toán đã đối chiếu toàn bộ các cặp 02 môn thi tốt nghiệp tự chọn hợp lệ với tổ hợp xét tuyển hoàn chỉnh của từng nguyện vọng.`;

  const satisfiedWishesDesc = pairEval.breakdown
    .filter((b) => b.isSatisfied)
    .map((b) => {
      const codes = b.satisfiedCombos.map((c) => c.code).filter(Boolean).join(', ');
      const suppNote =
        b.wishStatus === 'SUBJECTS_MET_SUPPLEMENTAL_REQUIRED' && b.supplementalConditions.length > 0
          ? ` [Cần điều kiện bổ sung: ${b.supplementalConditions.join(', ')}]`
          : '';
      return `NV${b.order} (${b.majorName} – ${b.schoolName}) qua ${codes}${suppNote}`;
    })
    .join('; ');

  const unsatisfiedWishesDesc = pairEval.breakdown
    .filter((b) => !b.isSatisfied && b.wishStatus !== 'INSUFFICIENT_DATA')
    .map((b) => {
      const closest = b.partialCombos[0];
      return closest
        ? `NV${b.order} (${closest.code} thiếu ${closest.missing.join(', ')})`
        : `NV${b.order}`;
    })
    .join('; ');

  let reason = `${ctxPrefix} Cặp môn thi tối ưu nhất là ${pairEval.sub1} (${pairEval.sub1RoleLabel}) + ${pairEval.sub2} (${pairEval.sub2RoleLabel}), cùng Toán và Ngữ văn tạo thành 04 môn thi dự kiến (Điểm tổng hợp tư vấn: ${pairEval.diemTong}/100).`;

  if (satisfiedWishesDesc) {
    reason += ` Đáp ứng yêu cầu về môn thi cho ${pairEval.satisfiedWishesCount}/${evaluableCount} nguyện vọng: ${satisfiedWishesDesc}.`;
  }
  if (unsatisfiedWishesDesc) {
    reason += ` Chưa đáp ứng yêu cầu về môn thi: ${unsatisfiedWishesDesc}.`;
  }
  if (pairEval.equivalentSecondSubjects.length > 0) {
    reason += ` Các môn thay thế tương đương cho suất môn bổ trợ (${pairEval.sub2}): ${pairEval.equivalentSecondSubjects.join(', ')}.`;
  }
  reason += ` Lưu ý: Điểm tư vấn chỉ phản ánh mức độ phù hợp hỗ trợ ra quyết định, không phải xác suất trúng tuyển đại học.`;
  return reason;
}

/**
 * Thuật toán tổng hợp đầy đủ theo mô hình MCDA 3 nguồn dữ liệu (Bước 1 -> Bước 6)
 */
export function runFrequencyConsultationAlgorithm(params: {
  activeWishes: UniversityWish[];
  toHopList: ToHopXetTuyenItem[];
  validTHPTCombinations: ToHopTHPTItem[];
  favoriteSubjects: string[];
  dominantHollandCode?: RiasecKey;
  studentHollandScores?: Partial<Record<RiasecKey, number | { totalScore: number }>>;
  hollandCareerMap?: Partial<Record<RiasecKey, HollandCareerLookupItem>>;
  chuongTrinhList?: ChuongTrinhItem[];
}): FrequencyConsultationResult {
  const {
    activeWishes,
    toHopList,
    validTHPTCombinations,
    favoriteSubjects,
    dominantHollandCode,
    studentHollandScores,
    hollandCareerMap,
    chuongTrinhList,
  } = params;

  const studentHollandScoresMap = extractStudentHollandScoreMap(studentHollandScores);
  const effectiveDominantHolland: RiasecKey | undefined =
    dominantHollandCode ||
    (studentHollandScoresMap
      ? (VALID_RIASEC_KEYS.slice().sort(
          (a, b) => studentHollandScoresMap[b] - studentHollandScoresMap[a]
        )[0] as RiasecKey)
      : undefined);

  // BƯỚC 1: Đọc & kiểm định dữ liệu thực tế tổ hợp xét tuyển của từng nguyện vọng (đã khử trùng)
  const wishesAnalysis = extractWishesAdmissionCombos(activeWishes, toHopList, {
    chuongTrinhList,
    hollandCareerMap,
  });

  const evaluableWishesCount = wishesAnalysis.filter((w) => w.comboDetails.length > 0).length;
  const hasEvaluableWishes = evaluableWishesCount > 0;

  // Thống kê tần suất môn học từ các tổ hợp đã khử trùng
  const { frequencyTable, excludedNonExamSubjects } = computeSubjectFrequencyStats(
    wishesAnalysis,
    favoriteSubjects
  );

  const freqMap = new Map<string, SubjectFrequencyRow>();
  frequencyTable.forEach((row) => freqMap.set(row.subject, row));

  // Chuẩn hóa danh sách môn học sở trường (không trùng lặp)
  const uniqueDeclaredStrengths = Array.from(
    new Set(favoriteSubjects.map(normalizeSubjectName).filter(Boolean))
  );
  const declaredStrengthsCount = uniqueDeclaredStrengths.length;

  const targetHollandSubjects = effectiveDominantHolland
    ? HOLLAND_SUPPORT_SUBJECTS_MAP[effectiveDominantHolland] || []
    : [];

  // BƯỚC 2, 3, 4: Đánh giá toàn bộ tổ hợp môn học lớp 10 thực tế của trường THPT đã chọn
  const excludedTHPTCombinations: ExcludedTHPTCombination[] = [];

  const allParsedTHPT: EvaluatedTHPTCombination[] = validTHPTCombinations
    .filter((item) => {
      const status = (item.trangThai || '').trim().toLowerCase();
      const isInactive =
        status.includes('ngừng') ||
        status.includes('hủy') ||
        status.includes('không áp dụng');
      if (isInactive) {
        excludedTHPTCombinations.push({
          maToHopTHPT: item.maToHopTHPT || 'Không rõ mã',
          electives: [],
          reason: 'Tổ hợp đã ngừng áp dụng tại trường THPT.',
        });
      }
      return !isInactive;
    })
    .map((item) => {
      const rawElectives =
        item.monLuaChon && item.monLuaChon.length > 0
          ? item.monLuaChon.filter(Boolean)
          : [item.monLuaChon1, item.monLuaChon2, item.monLuaChon3, item.monLuaChon4].filter(
              (m): m is string => Boolean(m && m.trim())
            );

      const topics =
        item.chuyenDe && item.chuyenDe.length > 0
          ? item.chuyenDe.filter(Boolean)
          : [item.chuyenDe1, item.chuyenDe2, item.chuyenDe3].filter((c): c is string =>
              Boolean(c && c.trim())
            );

      const normElectives = Array.from(
        new Set(rawElectives.map(normalizeSubjectName).filter(Boolean))
      );

      // Tập hợp môn văn hóa học sinh thực tế học đến lớp 12 trong tổ hợp THPT này (bao gồm Toán, Văn, Anh, Sử + 4 môn lựa chọn)
      const actualSubjectsToGrade12 = Array.from(
        new Set<string>([...COMPULSORY_THPT_CORE, ...normElectives])
      );
      const grade12Set = new Set(actualSubjectsToGrade12);

      // Tập hợp môn học thực tế để đối chiếu Năng lực bản thân (bao gồm Giáo dục thể chất là môn bắt buộc ở THPT)
      const learningSetForStrength = Array.from(
        new Set<string>([...COMPULSORY_THPT_LEARNING_SUBJECTS, ...normElectives])
      );
      const learningStrengthSet = new Set(learningSetForStrength);

      const matchedStrengthSubjects = uniqueDeclaredStrengths.filter((s) =>
        learningStrengthSet.has(s)
      );
      const matchedCompulsoryStrengths = matchedStrengthSubjects.filter((s) =>
        (COMPULSORY_THPT_LEARNING_SUBJECTS as readonly string[]).includes(s)
      );
      const matchedElectiveStrengths = matchedStrengthSubjects.filter(
        (s) => !(COMPULSORY_THPT_LEARNING_SUBJECTS as readonly string[]).includes(s)
      );

      const comboDiemNangLuc: number | null =
        declaredStrengthsCount > 0
          ? Number(((100 * matchedStrengthSubjects.length) / declaredStrengthsCount).toFixed(2))
          : null;

      // Đối chiếu tập môn học THPT đến lớp 12 với từng nguyện vọng
      const thptEval = evaluateSubjectSetAgainstWishes(
        grade12Set,
        wishesAnalysis,
        grade12Set,
        studentHollandScoresMap
      );
      const thptSupportedWishesOrders = thptEval.breakdown
        .filter((b) => b.isSatisfied)
        .map((b) => b.order);
      const thptUnsatisfiedWishesOrders = thptEval.breakdown
        .filter((b) => !b.isSatisfied && b.wishStatus !== 'INSUFFICIENT_DATA')
        .map((b) => b.order);

      // Sinh TOÀN BỘ các cặp 2 môn thi tốt nghiệp tự chọn hợp lệ trong tổ hợp THPT này
      // (Cho phép chọn Tiếng Anh / Lịch sử vì là môn bắt buộc học đến lớp 12 theo GDPT 2018 - Test 12)
      const eligibleExamsInCombo = actualSubjectsToGrade12.filter(
        (s) => s !== 'Toán' && s !== 'Ngữ văn' && VALID_GRADUATION_ELECTIVES.has(s)
      );

      const comboPairEvals: ExamPairEvaluation[] = [];
      for (let i = 0; i < eligibleExamsInCombo.length; i++) {
        for (let j = i + 1; j < eligibleExamsInCombo.length; j++) {
          comboPairEvals.push(
            evaluateExamPairAgainstWishes(
              eligibleExamsInCombo[i],
              eligibleExamsInCombo[j],
              wishesAnalysis,
              freqMap,
              {
                favoriteSubjects,
                dominantHollandCode: effectiveDominantHolland,
                studentHollandScoresMap,
                thptStudiedSet: grade12Set,
                comboDiemNangLuc,
              }
            )
          );
        }
      }
      comboPairEvals.sort(compareExamPairEvaluations);

      const bestRawPair =
        comboPairEvals[0] ||
        evaluateExamPairAgainstWishes(
          eligibleExamsInCombo[0] || 'Tiếng Anh',
          eligibleExamsInCombo[1] || 'Lịch sử',
          wishesAnalysis,
          freqMap,
          {
            favoriteSubjects,
            dominantHollandCode: effectiveDominantHolland,
            studentHollandScoresMap,
            thptStudiedSet: grade12Set,
            comboDiemNangLuc,
          }
        );

      // Xác định các môn tương đương cho suất môn thi bổ trợ (nếu sub2 là SUPPLEMENTARY_SUPPORT)
      let equivalentSecondSubjects: string[] = [];
      if (bestRawPair.sub2Role === 'SUPPLEMENTARY_SUPPORT' && comboPairEvals.length > 1) {
        const equivSet = new Set<string>();
        comboPairEvals.forEach((pe) => {
          const sameCoverage =
            pe.supportsNV1 === bestRawPair.supportsNV1 &&
            pe.wishWeightScore === bestRawPair.wishWeightScore &&
            pe.satisfiedWishesCount === bestRawPair.satisfiedWishesCount;
          if (!sameCoverage) return;

          if (bestRawPair.sub1Role === 'REQUIRED_BY_WISH') {
            if (pe.sub1 === bestRawPair.sub1 && pe.sub2 !== bestRawPair.sub2) {
              equivSet.add(pe.sub2);
            } else if (pe.sub2 === bestRawPair.sub1 && pe.sub1 !== bestRawPair.sub2) {
              equivSet.add(pe.sub1);
            }
          } else {
            // Trường hợp cả 2 môn đều là bổ trợ (Test 10)
            if (pe.sub1 !== bestRawPair.sub1 && pe.sub1 !== bestRawPair.sub2) {
              equivSet.add(pe.sub1);
            }
            if (pe.sub2 !== bestRawPair.sub1 && pe.sub2 !== bestRawPair.sub2) {
              equivSet.add(pe.sub2);
            }
          }
        });
        equivalentSecondSubjects = Array.from(equivSet).sort((a, b) => a.localeCompare(b, 'vi'));
      }

      const bestExamPairInCombo: ExamPairEvaluation = {
        ...bestRawPair,
        equivalentSecondSubjects,
      };

      // Các môn lựa chọn bổ sung còn lại ngoài 2 môn thi tốt nghiệp tối ưu của tổ hợp
      const remainingElectives = normElectives.filter(
        (e) => e !== bestExamPairInCombo.sub1 && e !== bestExamPairInCombo.sub2
      );
      const sortedRemaining = [...remainingElectives].sort((a, b) => {
        const ra = freqMap.get(a);
        const rb = freqMap.get(b);
        const pa = ra?.diemUuTien || 0;
        const pb = rb?.diemUuTien || 0;
        if (pb !== pa) return pb - pa;
        const fa = uniqueDeclaredStrengths.includes(a) ? 1 : 0;
        const fb = uniqueDeclaredStrengths.includes(b) ? 1 : 0;
        if (fb !== fa) return fb - fa;
        return a.localeCompare(b, 'vi');
      });

      const additionalElectives = sortedRemaining.slice(0, 2);
      const additionalElectiveDetails = additionalElectives.map((s) => ({
        subject: s,
        diemUuTien: freqMap.get(s)?.diemUuTien || 0,
        tongTanSuat: freqMap.get(s)?.tongTanSuat || 0,
      }));

      const top2AdditionalPriorityScore = additionalElectives.reduce(
        (sum, s) => sum + (freqMap.get(s)?.diemUuTien || 0),
        0
      );
      const allAdditionalPriorityScore = remainingElectives.reduce(
        (sum, s) => sum + (freqMap.get(s)?.diemUuTien || 0),
        0
      );

      // Kiểm tra tính hợp lệ của phương án:
      // - Tổ hợp phải có đủ 4 môn lựa chọn thực tế
      // - Nếu có nguyện vọng đánh giá được: cặp môn thi tốt nghiệp trong tổ hợp phải đáp ứng ít nhất 1 nguyện vọng
      const hasValidElectiveCount = rawElectives.length >= 4 && normElectives.length >= 4;
      const satisfiesAtLeastOneEvaluableWish =
        !hasEvaluableWishes || bestExamPairInCombo.satisfiedWishesCount > 0;
      const isValidOption = hasValidElectiveCount && satisfiesAtLeastOneEvaluableWish;

      let exclusionReason: string | undefined;
      if (!hasValidElectiveCount) {
        exclusionReason = 'Tổ hợp THPT chưa khai báo đủ 4 môn lựa chọn.';
      } else if (hasEvaluableWishes && bestExamPairInCombo.satisfiedWishesCount === 0) {
        exclusionReason =
          'Không đáp ứng được bất kỳ nguyện vọng nào ở kỳ thi tốt nghiệp THPT.';
      }

      const diemNguyenVong = bestExamPairInCombo.diemNguyenVong;
      const diemNangLuc = comboDiemNangLuc;
      const diemHolland = bestExamPairInCombo.diemHolland;
      const normalizedWeights = bestExamPairInCombo.normalizedWeights;
      const diemTong = bestExamPairInCombo.diemTong;

      const missingHollandWishes = bestExamPairInCombo.breakdown
        .filter((b) => b.isSatisfied && b.wishHollandScore === null)
        .map((b) => b.order);

      const favoriteScore = diemNangLuc ?? 0;
      const hollandScore = diemHolland ?? 0;

      const supportedWishesOrders = bestExamPairInCombo.breakdown
        .filter((b) => b.isSatisfied)
        .map((b) => b.order);
      const unsatisfiedWishesOrders = bestExamPairInCombo.breakdown
        .filter((b) => !b.isSatisfied && b.wishStatus !== 'INSUFFICIENT_DATA')
        .map((b) => b.order);

      const strengths: string[] = [];
      const limitations: string[] = [];

      if (supportedWishesOrders.length > 0) {
        strengths.push(
          `Đáp ứng yêu cầu môn thi cho ${supportedWishesOrders.map((o) => `NV${o}`).join(', ')} (Điểm nguyện vọng: ${diemNguyenVong}/100).`
        );
      } else if (hasEvaluableWishes) {
        limitations.push('Chưa đáp ứng yêu cầu môn thi cho các nguyện vọng đã chọn.');
      }

      strengths.push(
        `Cặp môn thi tối ưu: ${bestExamPairInCombo.sub1} (${bestExamPairInCombo.sub1RoleLabel}) + ${bestExamPairInCombo.sub2} (${bestExamPairInCombo.sub2RoleLabel}).`
      );

      if (unsatisfiedWishesOrders.length > 0) {
        limitations.push(
          `Chưa đáp ứng ở kỳ thi tốt nghiệp: ${unsatisfiedWishesOrders.map((o) => `NV${o}`).join(', ')}.`
        );
      }

      if (matchedStrengthSubjects.length > 0) {
        strengths.push(
          `Khớp ${matchedStrengthSubjects.length}/${declaredStrengthsCount} môn sở trường (${matchedStrengthSubjects.join(', ')}).`
        );
      }

      return {
        comb: item,
        electives: rawElectives,
        topics,
        normElectives,
        actualSubjectsToGrade12,
        learningSetForStrength,
        containsBothProjectedExams: true,
        containsProjectedSub1: true,
        containsProjectedSub2: true,
        additionalElectives,
        additionalElectiveDetails,
        top2AdditionalPriorityScore,
        allAdditionalPriorityScore,
        bestExamPairInCombo,
        thptWishesBreakdown: thptEval.breakdown,
        thptWishWeightScore: thptEval.wishWeightScore,
        thptSupportedWishesOrders,
        thptUnsatisfiedWishesOrders,
        supportsNV1: bestExamPairInCombo.supportsNV1,
        supportsNV2: bestExamPairInCombo.supportsNV2,
        supportsNV3: bestExamPairInCombo.supportsNV3,
        supportedWishesCount: supportedWishesOrders.length,
        supportedWishesOrders,
        unsatisfiedWishesOrders,
        totalSatisfiedCombos: bestExamPairInCombo.totalSatisfiedCombos,
        reachableCombosCount: thptEval.totalSatisfiedCombos,
        diemNguyenVong,
        diemNangLuc,
        diemHolland,
        normalizedWeights,
        diemTong,
        matchedStrengthSubjects,
        matchedElectiveStrengths,
        matchedCompulsoryStrengths,
        declaredStrengthsCount,
        hasReliableHollandData: diemHolland !== null,
        missingHollandWishes,
        hollandScore,
        favoriteScore,
        score: Math.round(diemTong),
        rankTierLabel: '',
        rankingReason: '',
        strengths,
        limitations,
        isValidOption,
        exclusionReason,
      };
    });

  // BƯỚC 5.5: Loại bỏ phương án không hợp lệ khi hệ thống đang xét nguyện vọng
  const validEvaluatedTHPT: EvaluatedTHPTCombination[] = [];
  allParsedTHPT.forEach((entry) => {
    if (entry.isValidOption) {
      validEvaluatedTHPT.push(entry);
    } else {
      excludedTHPTCombinations.push({
        maToHopTHPT: entry.comb.maToHopTHPT || 'Không rõ mã',
        electives: entry.electives,
        reason:
          entry.exclusionReason ||
          'Phương án không hợp lệ hoặc không đáp ứng nguyện vọng.',
      });
    }
  });

  // Kiểm tra tồn tại phương án hợp lệ đáp ứng NV1 hay không (Mục 5.5 & Test 3)
  const anyValidSupportsNV1 = validEvaluatedTHPT.some((c) => c.supportsNV1);

  // Xếp hạng phương án hợp lệ theo đúng thứ tự Mục 5.5:
  // 1. Ưu tiên phương án đáp ứng NV1 (nếu tồn tại)
  // 2. Giảm dần theo DiemTong
  // 3. Nhiều nguyện vọng đáp ứng hơn
  // 4. Tần suất xuất hiện có trọng số cao hơn trong dữ liệu đã khử trùng
  // 5. Quy tắc sắp xếp ổn định (số tổ hợp đạt, điểm bổ sung, mã tổ hợp)
  const compareValidTHPT = (a: EvaluatedTHPTCombination, b: EvaluatedTHPTCombination): number => {
    if (anyValidSupportsNV1 && a.supportsNV1 !== b.supportsNV1) {
      return a.supportsNV1 ? -1 : 1;
    }
    if (Math.abs(b.diemTong - a.diemTong) > 1e-6) {
      return b.diemTong - a.diemTong;
    }
    if (b.supportedWishesCount !== a.supportedWishesCount) {
      return b.supportedWishesCount - a.supportedWishesCount;
    }
    if (b.bestExamPairInCombo.pairFrequencyWeighted !== a.bestExamPairInCombo.pairFrequencyWeighted) {
      return (
        b.bestExamPairInCombo.pairFrequencyWeighted -
        a.bestExamPairInCombo.pairFrequencyWeighted
      );
    }
    if (b.totalSatisfiedCombos !== a.totalSatisfiedCombos) {
      return b.totalSatisfiedCombos - a.totalSatisfiedCombos;
    }
    if (b.reachableCombosCount !== a.reachableCombosCount) {
      return b.reachableCombosCount - a.reachableCombosCount;
    }
    if (b.top2AdditionalPriorityScore !== a.top2AdditionalPriorityScore) {
      return b.top2AdditionalPriorityScore - a.top2AdditionalPriorityScore;
    }
    return (a.comb.maToHopTHPT || '').localeCompare(b.comb.maToHopTHPT || '', 'vi');
  };

  // Nếu có nguyện vọng đánh giá được nhưng không có tổ hợp THPT hợp lệ nào -> KHÔNG đề xuất tổ hợp không hợp lệ làm Top 1
  const sortedEvaluatedTHPT = hasEvaluableWishes
    ? [...validEvaluatedTHPT].sort(compareValidTHPT)
    : [];

  // Đánh giá tổng thể các cặp môn thi tốt nghiệp (từ Top 1 tổ hợp THPT nếu có, hoặc trên tập môn tự chọn hợp lệ của trường / quy chế)
  let projectedEvaluation: ExamPairEvaluation;
  let allCandidatePairsEvals: ExamPairEvaluation[] = [];

  if (sortedEvaluatedTHPT.length > 0) {
    const top1 = sortedEvaluatedTHPT[0];
    projectedEvaluation = top1.bestExamPairInCombo;

    const top1Eligible = top1.actualSubjectsToGrade12.filter(
      (s) => s !== 'Toán' && s !== 'Ngữ văn' && VALID_GRADUATION_ELECTIVES.has(s)
    );
    const grade12SetTop1 = new Set(top1.actualSubjectsToGrade12);
    for (let i = 0; i < top1Eligible.length; i++) {
      for (let j = i + 1; j < top1Eligible.length; j++) {
        allCandidatePairsEvals.push(
          evaluateExamPairAgainstWishes(
            top1Eligible[i],
            top1Eligible[j],
            wishesAnalysis,
            freqMap,
            {
              favoriteSubjects,
              dominantHollandCode: effectiveDominantHolland,
              studentHollandScoresMap,
              thptStudiedSet: grade12SetTop1,
              comboDiemNangLuc: top1.diemNangLuc,
            }
          )
        );
      }
    }
    allCandidatePairsEvals.sort(compareExamPairEvaluations);
  } else {
    // Trường chưa có TO_HOP_THPT hoặc chưa có tổ hợp hợp lệ đáp ứng NV -> đánh giá tổng thể trên tập môn hợp lệ để làm thông tin tham khảo
    const schoolElectivePool = Array.from(
      new Set(
        validEvaluatedTHPT.flatMap((c) => c.actualSubjectsToGrade12)
      )
    );
    const fallbackCandidates = Array.from(
      new Set([
        ...frequencyTable.map((r) => r.subject),
        ...schoolElectivePool,
        ...uniqueDeclaredStrengths.filter(
          (s) => s !== 'Toán' && s !== 'Ngữ văn' && VALID_GRADUATION_ELECTIVES.has(s)
        ),
        ...targetHollandSubjects.filter(
          (s) => s !== 'Toán' && s !== 'Ngữ văn' && VALID_GRADUATION_ELECTIVES.has(s)
        ),
        ...NEUTRAL_ELECTIVE_ORDER,
      ])
    ).filter((s) => s !== 'Toán' && s !== 'Ngữ văn' && VALID_GRADUATION_ELECTIVES.has(s));

    const seenKeys = new Set<string>();
    for (let i = 0; i < fallbackCandidates.length; i++) {
      for (let j = i + 1; j < fallbackCandidates.length; j++) {
        const a = fallbackCandidates[i];
        const b = fallbackCandidates[j];
        if (frequencyTable.length > 0 && !freqMap.has(a) && !freqMap.has(b)) continue;
        const key = [a, b].sort().join('|');
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        allCandidatePairsEvals.push(
          evaluateExamPairAgainstWishes(a, b, wishesAnalysis, freqMap, {
            favoriteSubjects,
            dominantHollandCode: effectiveDominantHolland,
            studentHollandScoresMap,
          })
        );
      }
    }
    allCandidatePairsEvals.sort(compareExamPairEvaluations);
    const rawProjected =
      allCandidatePairsEvals[0] ||
      evaluateExamPairAgainstWishes(
        fallbackCandidates[0] || 'Tiếng Anh',
        fallbackCandidates[1] || 'Lịch sử',
        wishesAnalysis,
        freqMap,
        {
          favoriteSubjects,
          dominantHollandCode: effectiveDominantHolland,
          studentHollandScoresMap,
        }
      );

    // Gắn các môn tương đương nếu là suất bổ trợ
    let equivSubs: string[] = [];
    if (rawProjected.sub2Role === 'SUPPLEMENTARY_SUPPORT' && allCandidatePairsEvals.length > 1) {
      const s = new Set<string>();
      allCandidatePairsEvals.forEach((pe) => {
        if (
          pe.supportsNV1 === rawProjected.supportsNV1 &&
          pe.wishWeightScore === rawProjected.wishWeightScore &&
          pe.satisfiedWishesCount === rawProjected.satisfiedWishesCount
        ) {
          if (rawProjected.sub1Role === 'REQUIRED_BY_WISH') {
            if (pe.sub1 === rawProjected.sub1 && pe.sub2 !== rawProjected.sub2) s.add(pe.sub2);
            if (pe.sub2 === rawProjected.sub1 && pe.sub1 !== rawProjected.sub2) s.add(pe.sub1);
          } else {
            if (pe.sub1 !== rawProjected.sub1 && pe.sub1 !== rawProjected.sub2) s.add(pe.sub1);
            if (pe.sub2 !== rawProjected.sub1 && pe.sub2 !== rawProjected.sub2) s.add(pe.sub2);
          }
        }
      });
      equivSubs = Array.from(s).sort((a, b) => a.localeCompare(b, 'vi'));
    }

    projectedEvaluation = {
      ...rawProjected,
      equivalentSecondSubjects: equivSubs,
    };
  }

  const sub1 = projectedEvaluation.sub1;
  const sub2 = projectedEvaluation.sub2;
  const projectedPair: [string, string] = [sub1, sub2];
  const meetsAllWishesByFrequency = projectedEvaluation.allWishesSatisfied;
  const primaryKey = [sub1, sub2].sort().join('|');

  // Cập nhật nhãn xếp hạng và lý do xếp hạng chi tiết cho từng tổ hợp THPT hợp lệ
  const evaluatedTHPTCombinations: EvaluatedTHPTCombination[] = sortedEvaluatedTHPT.map(
    (entry, idx) => {
      const grade12Set = new Set(entry.actualSubjectsToGrade12);
      const containsProjectedSub1 = grade12Set.has(sub1);
      const containsProjectedSub2 = grade12Set.has(sub2);
      const containsBothProjectedExams = containsProjectedSub1 && containsProjectedSub2;

      const rankTierLabel =
        idx === 0
          ? 'Top 1: Phù hợp nhất'
          : idx === 1
          ? 'Top 2: Phương án thay thế'
          : idx === 2
          ? 'Top 3: Phương án dự phòng'
          : `Phương án ${idx + 1}`;

      const examSatText =
        entry.bestExamPairInCombo.satisfiedWishesCount > 0
          ? entry.bestExamPairInCombo.breakdown
              .filter((b) => b.isSatisfied)
              .map((b) => `NV${b.order} (${b.satisfiedCombos.map((c) => c.code).filter(Boolean).join(', ')})`)
              .join('; ')
          : 'chưa đạt trực tiếp';

      const w = entry.normalizedWeights;
      const weightText = `NV=${Math.round(w.nguyenVong * 100)}%` +
        (entry.diemNangLuc !== null ? `, NL=${Math.round(w.nangLuc * 100)}%` : '') +
        (entry.diemHolland !== null ? `, HL=${Math.round(w.holland * 100)}%` : '');

      const nlPart =
        entry.diemNangLuc !== null
          ? `Năng lực: ${entry.diemNangLuc}/100 (${entry.matchedStrengthSubjects.length}/${entry.declaredStrengthsCount} môn sở trường)`
          : 'Năng lực: không tính (bỏ trống)';
      const hlPart =
        entry.diemHolland !== null
          ? `Holland: ${entry.diemHolland}/100`
          : 'Holland: chưa có dữ liệu tin cậy';

      const rankingReason =
        `Điểm tổng hợp ${entry.diemTong}/100 (${weightText}) | Nguyện vọng: ${entry.diemNguyenVong}/100 (${examSatText}) | ${nlPart} | ${hlPart}. Cặp thi tối ưu: ${entry.bestExamPairInCombo.sub1} + ${entry.bestExamPairInCombo.sub2}.`;

      return {
        ...entry,
        containsProjectedSub1,
        containsProjectedSub2,
        containsBothProjectedExams,
        rankTierLabel,
        rankingReason,
      };
    }
  );

  const top3THPTCombinations = evaluatedTHPTCombinations.slice(0, 3);
  const anyTHPTContainsBothProjected = evaluatedTHPTCombinations.some(
    (c) => c.containsBothProjectedExams
  );

  // Phát hiện các phương án ĐỒNG HẠNG (cùng DiemTong, cùng số NV đạt, cùng tần suất trọng số - Test 8)
  const tiedTopOptions: EvaluatedTHPTCombination[] =
    evaluatedTHPTCombinations.length > 1
      ? evaluatedTHPTCombinations.filter((entry) => {
          const top1 = evaluatedTHPTCombinations[0];
          return (
            entry.supportsNV1 === top1.supportsNV1 &&
            Math.abs(entry.diemTong - top1.diemTong) <= 1e-6 &&
            entry.supportedWishesCount === top1.supportedWishesCount &&
            entry.bestExamPairInCombo.pairFrequencyWeighted ===
              top1.bestExamPairInCombo.pairFrequencyWeighted
          );
        })
      : evaluatedTHPTCombinations;

  const tiedTopPairs: ExamPairEvaluation[] = allCandidatePairsEvals.filter((pe) => {
    const key = [pe.sub1, pe.sub2].sort().join('|');
    if (key === primaryKey) return false;
    return (
      pe.supportsNV1 === projectedEvaluation.supportsNV1 &&
      Math.abs(pe.diemTong - projectedEvaluation.diemTong) <= 1e-6 &&
      pe.satisfiedWishesCount === projectedEvaluation.satisfiedWishesCount &&
      pe.pairFrequencyWeighted === projectedEvaluation.pairFrequencyWeighted
    );
  });

  const higherCoverageAlternatives = allCandidatePairsEvals.filter((pe) => {
    const key = [pe.sub1, pe.sub2].sort().join('|');
    if (key === primaryKey) return false;
    if (pe.satisfiedWishesCount > projectedEvaluation.satisfiedWishesCount) return true;
    if (!projectedEvaluation.supportsNV1 && pe.supportsNV1) return true;
    return false;
  });

  const combinedAlternativesMap = new Map<string, ExamPairEvaluation>();
  [...higherCoverageAlternatives, ...tiedTopPairs, ...allCandidatePairsEvals].forEach((pe) => {
    const key = [pe.sub1, pe.sub2].sort().join('|');
    if (key === primaryKey) return;
    if (!combinedAlternativesMap.has(key) && combinedAlternativesMap.size < 4) {
      combinedAlternativesMap.set(key, pe);
    }
  });
  const alternativePairs = Array.from(combinedAlternativesMap.values());

  const statusTag: 'FULL_MATCH' | 'PARTIAL_MATCH' = meetsAllWishesByFrequency
    ? 'FULL_MATCH'
    : 'PARTIAL_MATCH';

  const statusBadgeText = !hasEvaluableWishes
    ? 'Chưa đủ dữ liệu tổ hợp thi tốt nghiệp để đánh giá nguyện vọng'
    : meetsAllWishesByFrequency
    ? `Đáp ứng yêu cầu môn thi cho ${projectedEvaluation.satisfiedWishesCount}/${evaluableWishesCount} nguyện vọng`
    : `Phương án tối ưu hiện có (đạt ${projectedEvaluation.satisfiedWishesCount}/${evaluableWishesCount} nguyện vọng)`;

  const top1Code = evaluatedTHPTCombinations[0]?.comb.maToHopTHPT;
  const selectionReasonText = buildSelectionReasonText(
    projectedEvaluation,
    wishesAnalysis,
    evaluatedTHPTCombinations.length > 0 ? 'THPT_COMBO' : 'OVERALL',
    top1Code
  );
  const examPairLimitationNotice = buildLimitationNotice(
    projectedEvaluation,
    evaluableWishesCount
  );

  // Cảnh báo nếu không có tổ hợp nào đáp ứng NV1 (Test 3)
  let nv1UnavailableNotice: string | null = null;
  const nv1HasEvaluableData = wishesAnalysis.some(
    (w, idx) => (w.wishOrder || idx + 1) === 1 && w.comboDetails.length > 0
  );
  if (
    nv1HasEvaluableData &&
    evaluatedTHPTCombinations.length > 0 &&
    !anyValidSupportsNV1
  ) {
    nv1UnavailableNotice = `Lưu ý quan trọng: Không có tổ hợp môn học nào của trường THPT đáp ứng được Nguyện vọng 1 (${wishesAnalysis[0]?.wish.tenNganh || 'NV1'}). Hệ thống đã tự động xếp hạng các tổ hợp còn lại đáp ứng Nguyện vọng 2/3 theo điểm tổng hợp.`;
  } else if (
    nv1HasEvaluableData &&
    evaluatedTHPTCombinations.length === 0 &&
    validTHPTCombinations.length > 0
  ) {
    nv1UnavailableNotice = `Không có tổ hợp môn học nào của trường THPT đáp ứng được Nguyện vọng 1 (${wishesAnalysis[0]?.wish.tenNganh || 'NV1'}).`;
  }

  // Cảnh báo nếu trường THPT không có tổ hợp nào hợp lệ đáp ứng nguyện vọng (Test 7)
  let noValidThptComboNotice: string | null = null;
  if (!hasEvaluableWishes) {
    noValidThptComboNotice =
      'Các nguyện vọng hiện chưa có dữ liệu tổ hợp xét tuyển dùng điểm thi tốt nghiệp THPT (hoặc chỉ dùng phương thức xét học bạ/ĐGNL/chưa đủ dữ liệu), nên hệ thống chưa thể xếp hạng tổ hợp môn học THPT theo kỳ thi tốt nghiệp.';
  } else if (validTHPTCombinations.length === 0) {
    noValidThptComboNotice =
      'Trường THPT đã chọn chưa có danh sách tổ hợp môn học (TO_HOP_THPT) trên hệ thống.';
  } else if (evaluatedTHPTCombinations.length === 0) {
    noValidThptComboNotice = `Không có tổ hợp môn học nào của trường THPT đáp ứng được yêu cầu môn thi của các nguyện vọng đã chọn (${excludedTHPTCombinations.length} tổ hợp của trường đã bị loại vì không đáp ứng nguyện vọng nào). Học sinh cần xem xét lại danh sách nguyện vọng hoặc tìm hiểu phương thức xét tuyển khác.`;
  }

  // Cảnh báo nếu thiếu dữ liệu Holland tin cậy (Test 11)
  let missingHollandNotice: string | null = null;
  const wishesMissingHolland = wishesAnalysis
    .filter((w) => w.comboDetails.length > 0 && !w.hollandProfile.isReliable)
    .map((w) => `NV${w.wishOrder} (${w.wish.tenNganh})`);
  if (wishesMissingHolland.length > 0) {
    missingHollandNotice = `Chưa có dữ liệu Holland đáng tin cậy trong cơ sở dữ liệu cho: ${wishesMissingHolland.join('; ')}. Hệ thống không tự suy diễn mã Holland và tự động chuẩn hóa lại trọng số cho các tiêu chí còn lại.`;
  }

  // Thông báo nếu học sinh không khai báo môn sở trường (Test 6)
  const noStrengthsNotice =
    declaredStrengthsCount === 0
      ? 'Học sinh chưa chọn môn học sở trường; hệ thống đã bỏ tiêu chí Năng lực bản thân và chuẩn hóa lại trọng số cho Nguyện vọng và Holland.'
      : null;

  const warnings: string[] = [];
  if (noValidThptComboNotice) warnings.push(noValidThptComboNotice);
  if (nv1UnavailableNotice) warnings.push(nv1UnavailableNotice);
  if (missingHollandNotice) warnings.push(missingHollandNotice);
  if (noStrengthsNotice) warnings.push(noStrengthsNotice);
  wishesAnalysis.forEach((wa) => {
    if (wa.dataQualityReason) {
      warnings.push(`NV${wa.wishOrder} (${wa.wish.tenNganh || 'Chưa rõ ngành'}): ${wa.dataQualityReason}`);
    }
  });

  let thptFallbackNotice: string | null = null;
  if (
    evaluatedTHPTCombinations.length > 0 &&
    !evaluatedTHPTCombinations[0].bestExamPairInCombo.allWishesSatisfied &&
    evaluableWishesCount > 0
  ) {
    const top1 = evaluatedTHPTCombinations[0];
    if (top1.thptSupportedWishesOrders.length > top1.bestExamPairInCombo.satisfiedWishesCount) {
      thptFallbackNotice = `Lưu ý: Tổ hợp ${top1.comb.maToHopTHPT} có đủ môn học THPT cho ${top1.thptSupportedWishesOrders.map((o) => `NV${o}`).join(', ')}, nhưng do kỳ thi tốt nghiệp chỉ chọn 02 môn tự chọn nên cặp thi tối ưu (${top1.bestExamPairInCombo.sub1} + ${top1.bestExamPairInCombo.sub2}) đáp ứng đồng thời ${top1.bestExamPairInCombo.satisfiedWishesCount}/${evaluableWishesCount} nguyện vọng.`;
    }
  }

  const nextPriorityCandidates = frequencyTable.filter(
    (row) => row.subject !== sub1 && row.subject !== sub2
  );

  const activeSupplementaryElectives =
    top3THPTCombinations[0]?.additionalElectives ||
    nextPriorityCandidates.slice(0, 2).map((r) => r.subject);

  return {
    configVersion: CONSULTATION_CONFIG.version,
    wishesAnalysis,
    frequencyTable,
    excludedNonExamSubjects,
    projectedPair,
    projectedFourSubjects: projectedEvaluation.fourSubjects,
    projectedEvaluation,
    meetsAllWishesByFrequency,
    statusTag,
    statusBadgeText,
    selectionReasonText,
    examPairLimitationNotice,
    nv1UnavailableNotice,
    noValidThptComboNotice,
    missingHollandNotice,
    noStrengthsNotice,
    warnings,
    tiedTopPairs,
    tiedTopOptions,
    higherCoverageAlternatives,
    alternativePairs,
    evaluatedTHPTCombinations,
    excludedTHPTCombinations,
    top3THPTCombinations,
    anyTHPTContainsBothProjected,
    thptFallbackNotice,
    activeSupplementaryElectives,
    nextPriorityCandidates,
    hasEvaluableWishes,
    anyValidSupportsNV1,
    decisionSupportDisclaimer:
      'Điểm tổng hợp và xếp hạng chỉ phản ánh mức độ phù hợp đa tiêu chí nhằm hỗ trợ ra quyết định chọn tổ hợp môn học, KHÔNG phải xác suất hoặc cam kết trúng tuyển đại học.',
  };
}
