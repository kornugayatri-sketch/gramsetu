import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { OfflineProvider } from './contexts/OfflineContext';
import { AppShell } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { CitizenDashboard } from './pages/CitizenDashboard';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { ComplaintRegisterPage } from './pages/ComplaintRegisterPage';
import { ComplaintTrackingPage } from './pages/ComplaintTrackingPage';
import { LandAcquisitionPage } from './pages/LandAcquisitionPage';
import { FarmerObjectionsPage } from './pages/FarmerObjectionsPage';
import { CompensationEstimatorPage } from './pages/CompensationEstimatorPage';
import { CompensationVerifyPage } from './pages/CompensationVerifyPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SchemesPage } from './pages/SchemesPage';
import { OfficerDashboard } from './pages/OfficerDashboard';
import { PanchayatAdminDashboard } from './pages/PanchayatAdminDashboard';
import { ComplaintManagementPage } from './pages/ComplaintManagementPage';
import { VerificationCentrePage } from './pages/VerificationCentrePage';
import { VillageMapPage } from './pages/VillageMapPage';
import { VillageAnalyticsPage } from './pages/VillageAnalyticsPage';
import { GramSabhaReportPage } from './pages/GramSabhaReportPage';
import { PublicScorecardPage } from './pages/PublicScorecardPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

const withShell = (el: React.ReactNode) => <AppShell>{el}</AppShell>;
const withAuth = (el: React.ReactNode, roles?: Array<'citizen' | 'officer' | 'admin'>) => (
  <AppShell>
    <ProtectedRoute roles={roles}>{el}</ProtectedRoute>
  </AppShell>
);

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <OfflineProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Full-Bleed Entry Pages */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />

              {/* Public Transparency & Info Routes */}
              <Route path="/scorecard" element={withShell(<PublicScorecardPage />)} />
              <Route path="/land-acquisition" element={withShell(<LandAcquisitionPage />)} />
              <Route path="/compensation/estimator" element={withShell(<CompensationEstimatorPage />)} />
              <Route path="/schemes" element={withShell(<SchemesPage />)} />
              <Route path="/map" element={withShell(<VillageMapPage />)} />

              {/* Authenticated Citizen & Shared Routes */}
              <Route path="/citizen" element={withAuth(<CitizenDashboard />)} />
              <Route path="/voice" element={withAuth(<VoiceAssistantPage />)} />
              <Route path="/complaints/new" element={withAuth(<ComplaintRegisterPage />)} />
              <Route path="/complaints" element={withAuth(<ComplaintTrackingPage />)} />
              <Route path="/land-acquisition/objections" element={withAuth(<FarmerObjectionsPage />)} />
              <Route path="/compensation/verify" element={withAuth(<CompensationVerifyPage />)} />
              <Route path="/notifications" element={withAuth(<NotificationsPage />)} />
              <Route path="/profile" element={withAuth(<ProfileSettingsPage />)} />

              {/* Role-Protected Officer & Admin Routes */}
              <Route path="/admin" element={withAuth(<PanchayatAdminDashboard />, ['admin', 'officer'])} />
              <Route path="/officer" element={withAuth(<OfficerDashboard />, ['officer', 'admin'])} />
              <Route path="/officer/complaints" element={withAuth(<ComplaintManagementPage />, ['officer', 'admin'])} />
              <Route path="/officer/verifications" element={withAuth(<VerificationCentrePage />, ['officer', 'admin'])} />
              <Route path="/admin/analytics" element={withAuth(<VillageAnalyticsPage />, ['admin', 'officer'])} />
              <Route path="/admin/gram-sabha" element={withAuth(<GramSabhaReportPage />, ['admin', 'officer'])} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </OfflineProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
