/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import Header from './components/Header';
import HeroSection from './components/HeroSection';
import GuidanceView from './components/GuidanceView';
import Footer from './components/Footer';
import type { School } from './data/schoolsData';
import { generateStudentSessionIds } from './services/consultationSaveService';

export default function App() {
  const [currentView, setCurrentView] = useState<'home' | 'guidance'>('home');
  const [guidanceStep, setGuidanceStep] = useState<1 | 2 | 3 | 4>(1);
  const [studentName, setStudentName] = useState<string>('');
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);

  // Mã học sinh duy nhất và mã phiếu tư vấn cho phiên làm việc (Yêu cầu 2)
  const [sessionIds, setSessionIds] = useState<{ studentId: string; slipId: string }>(() =>
    generateStudentSessionIds()
  );
  // Đồng ý lưu kết quả tư vấn (Yêu cầu 10)
  const [consentSaveData, setConsentSaveData] = useState<boolean>(true);

  // Theo dõi trạng thái hoàn thành bắt buộc của từng bước
  const [stepCompletion, setStepCompletion] = useState<{
    step2Completed: boolean;
    step3Completed: boolean;
  }>({
    step2Completed: false,
    step3Completed: false,
  });
  const [stepGuardNotice, setStepGuardNotice] = useState<string>('');

  const step1Completed = Boolean(selectedSchool);
  const maxAllowedStep: 1 | 2 | 3 | 4 = !step1Completed
    ? 1
    : !stepCompletion.step2Completed
    ? 2
    : !stepCompletion.step3Completed
    ? 3
    : 4;

  // Start guidance from Hero chatbot input
  const handleStartGuidance = (name: string, consent: boolean = true) => {
    setStudentName(name);
    setConsentSaveData(consent);
    // Để học sinh tự chọn trường trúng tuyển, không chọn sẵn trường đầu tiên
    setSelectedSchool(null);
    setStepCompletion({ step2Completed: false, step3Completed: false });
    setStepGuardNotice('');
    // Tạo mã học sinh và mã phiếu mới cho phiên tư vấn mới
    setSessionIds(generateStudentSessionIds());
    setCurrentView('guidance');
    setGuidanceStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Toolbar navigation: Home
  const handleNavigateHome = () => {
    setStepGuardNotice('');
    setCurrentView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Toolbar navigation: 4 steps (Bắt buộc hoàn thành lần lượt từng bước trước khi chuyển sang bước tiếp theo)
  const handleNavigateGuidanceStep = (step: 1 | 2 | 3 | 4) => {
    if (step > maxAllowedStep) {
      const noticeByStep: Record<1 | 2 | 3, string> = {
        1: 'Em cần hoàn thành Bước 1 (Chọn trường THPT trúng tuyển) trước khi chuyển sang bước tiếp theo.',
        2: 'Em cần hoàn thành Bước 2 (Khám phá Holland 108 câu và chọn ít nhất 1 môn học sở trường của em) trước khi chuyển sang bước tiếp theo.',
        3: 'Em cần hoàn thành Bước 3 (Chọn đầy đủ nguyện vọng đại học) trước khi xem kết quả tư vấn.',
      };
      setStepGuardNotice(noticeByStep[maxAllowedStep as 1 | 2 | 3]);
      setCurrentView('guidance');
      setGuidanceStep(maxAllowedStep);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setStepGuardNotice('');
    setCurrentView('guidance');
    setGuidanceStep(step);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 font-sans overflow-x-clip">
      {/* Top Header with Exact 5 Toolbar items */}
      <Header
        currentView={currentView}
        guidanceStep={guidanceStep}
        maxAllowedStep={maxAllowedStep}
        onNavigateHome={handleNavigateHome}
        onNavigateGuidanceStep={handleNavigateGuidanceStep}
      />

      {/* Main View Area */}
      <main className="flex-1">
        {currentView === 'home' && (
          <HeroSection
            studentName={studentName}
            onStudentNameChange={setStudentName}
            onStartGuidance={handleStartGuidance}
          />
        )}

        {/* Giữ GuidanceView được mount theo phiên để không mất tiến độ khi quay lại Trang chủ */}
        <div className={currentView === 'guidance' ? 'block' : 'hidden'}>
          <GuidanceView
            key={sessionIds.slipId}
            currentStep={guidanceStep}
            onStepChange={handleNavigateGuidanceStep}
            studentName={studentName}
            onStudentNameChange={setStudentName}
            onNavigateHome={handleNavigateHome}
            selectedSchool={selectedSchool}
            onSelectSchool={setSelectedSchool}
            sessionIds={sessionIds}
            consentSaveData={consentSaveData}
            stepGuardNotice={stepGuardNotice}
            onDismissStepGuardNotice={() => setStepGuardNotice('')}
            onStepCompletionChange={setStepCompletion}
          />
        </div>
      </main>

      {/* Footer */}
      <Footer
        maxAllowedStep={maxAllowedStep}
        onNavigateHome={handleNavigateHome}
        onNavigateGuidanceStep={handleNavigateGuidanceStep}
      />
    </div>
  );
}
