import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { BackendHealthNotice } from "@/components/layout/BackendHealthNotice";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ErrorBoundary, PageSkeleton } from "@/components/ui/primitives";
import { AboutPage, FeaturesPage, LandingPage, NotFoundPage } from "@/pages/PublicPages";
import { ForgotPasswordPage, LoginPage, RegisterPage } from "@/pages/AuthPages";
import { OnboardingPage, ProfilePage, SettingsPage } from "@/pages/AccountPages";
import DashboardPage from "@/pages/DashboardPage";
import DiagnosePage from "@/pages/DiagnosePage";
import DiagnoseSessionPage from "@/pages/DiagnoseSessionPage";
import LearningPathPage from "@/pages/LearningPathPage";
import { SubjectDetailPage, SubjectsPage } from "@/pages/SubjectsPages";
import HistoryPage from "@/pages/HistoryPage";
import SharedReportPage from "@/pages/SharedReportPage";
import { ClassesPage, InstructorPage } from "@/pages/ClassroomPages";
import AdminPage from "@/pages/AdminPage";

// The graph library is large, so the map page is loaded on demand.
const KnowledgeMapPage = lazy(() => import("@/pages/KnowledgeMapPage"));

export default function App() {
  const location = useLocation();
  return (
    <>
      <BackendHealthNotice />
      <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<div className="p-6"><PageSkeleton /></div>}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/features" element={<FeaturesPage />} />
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
    </>
  );
}
