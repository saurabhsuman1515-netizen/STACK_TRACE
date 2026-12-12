import { lazy, Suspense } from "react";
import { MotionConfig } from "framer-motion";
import { Route, Routes, useLocation } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { BackendHealthNotice } from "@/components/layout/BackendHealthNotice";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ErrorBoundary, PageSkeleton } from "@/components/ui/primitives";
import { AboutPage, FeaturesPage, LandingPage, NotFoundPage } from "@/pages/PublicPages";
import { PrivacyPage, TermsPage } from "@/pages/LegalPages";
const LoginPage = lazy(() => import("@/pages/AuthPages").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/pages/AuthPages").then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import("@/pages/AuthPages").then((m) => ({ default: m.ForgotPasswordPage })));
const OnboardingPage = lazy(() => import("@/pages/AccountPages").then((m) => ({ default: m.OnboardingPage })));
const ProfilePage = lazy(() => import("@/pages/AccountPages").then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import("@/pages/AccountPages").then((m) => ({ default: m.SettingsPage })));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const DiagnosePage = lazy(() => import("@/pages/DiagnosePage"));
const DiagnoseSessionPage = lazy(() => import("@/pages/DiagnoseSessionPage"));
const LearningPathPage = lazy(() => import("@/pages/LearningPathPage"));
const SubjectsPage = lazy(() => import("@/pages/SubjectsPages").then((m) => ({ default: m.SubjectsPage })));
const SubjectDetailPage = lazy(() => import("@/pages/SubjectsPages").then((m) => ({ default: m.SubjectDetailPage })));
const HistoryPage = lazy(() => import("@/pages/HistoryPage"));
const SharedReportPage = lazy(() => import("@/pages/SharedReportPage"));
const ClassesPage = lazy(() => import("@/pages/ClassroomPages").then((m) => ({ default: m.ClassesPage })));
const InstructorPage = lazy(() => import("@/pages/ClassroomPages").then((m) => ({ default: m.InstructorPage })));
const AdminPage = lazy(() => import("@/pages/AdminPage"));

// The graph library is large, so the map page is loaded on demand.
const KnowledgeMapPage = lazy(() => import("@/pages/KnowledgeMapPage"));

export default function App() {
  const location = useLocation();
  return (
    <MotionConfig reducedMotion="user">
      <BackendHealthNotice />
      <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<div className="p-6"><PageSkeleton /></div>}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/share/:token" element={<SharedReportPage />} />
            </Route>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/diagnose" element={<DiagnosePage />} />
              <Route path="/diagnose/:sessionId" element={<DiagnoseSessionPage />} />
              <Route path="/learning-path/:id" element={<LearningPathPage />} />
              <Route path="/knowledge-map" element={<KnowledgeMapPage />} />
              <Route path="/subjects" element={<SubjectsPage />} />
              <Route path="/subjects/:id" element={<SubjectDetailPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/instructor" element={<InstructorPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route element={<PublicLayout />}><Route path="*" element={<NotFoundPage />} /></Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </MotionConfig>
  );
}
