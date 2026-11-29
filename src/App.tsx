import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ToastViewport } from './components/shared/ToastViewport';
import { useParkViewStore } from './store/useParkViewStore';
import { SplashPage } from './pages/SplashPage';
import { LoginPage } from './pages/LoginPage';
import { DriverDiscoverPage } from './pages/driver/DriverDiscoverPage';
import { LocationDetailPage } from './pages/driver/LocationDetailPage';
import { SlotSelectionPage } from './pages/driver/SlotSelectionPage';
import { BookingPaymentPage } from './pages/driver/BookingPaymentPage';
import { HoldCountdownPage } from './pages/driver/HoldCountdownPage';
import { DriverHistoryPage } from './pages/driver/DriverHistoryPage';
import { DriverWalletPage } from './pages/driver/DriverWalletPage';
import { DriverNotificationsPage } from './pages/driver/DriverNotificationsPage';
import { DriverProfilePage } from './pages/driver/DriverProfilePage';
import { OrganizerDashboardPage } from './pages/organizer/OrganizerDashboardPage';
import { OrganizerConcertPaymentPage } from './pages/organizer/OrganizerConcertPaymentPage';
import { SpaceCapturePage } from './pages/organizer/SpaceCapturePage';
import { OrganizerEditorMonitorPage } from './pages/organizer/OrganizerEditorMonitorPage';
import { MallDashboardPage } from './pages/mall/MallDashboardPage';
import { MallCamerasPage } from './pages/mall/MallCamerasPage';
import { PartnerApplyPage } from './pages/partner/PartnerApplyPage';
import { PartnerDashboardPage } from './pages/partner/PartnerDashboardPage';
import { AttendantDashboardPage } from './pages/attendant/AttendantDashboardPage';
import { MonthlyAndAutoCarePage } from './pages/driver/MonthlyAndAutoCarePage';
import { AutoCareProviderPage } from './pages/autocare/AutoCareProviderPage';
import { PrivateNetworkAdminPage } from './pages/admin/PrivateNetworkAdminPage';
import { PublicPassPage } from './pages/PublicPassPage';
import { EventParkingSearchPage } from './pages/driver/EventParkingSearchPage';

export const App: React.FC = () => {
  const initRealtimeSync = useParkViewStore((s) => s.initRealtimeSync);
  const theme = useParkViewStore((s) => s.theme);

  useEffect(() => {
    initRealtimeSync();
  }, [initRealtimeSync]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastViewport />
        <Routes>
          {/* Onboarding */}
          <Route path="/" element={<SplashPage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Driver Experience */}
          <Route path="/driver" element={<DriverDiscoverPage />} />
          <Route
            path="/driver/location/:locationId"
            element={<LocationDetailPage />}
          />
          <Route
            path="/driver/event/:locationId/parking"
            element={<EventParkingSearchPage />}
          />
          <Route
            path="/driver/location/:locationId/slots"
            element={<SlotSelectionPage />}
          />
          <Route
            path="/driver/booking/:locationId"
            element={<BookingPaymentPage />}
          />
          <Route path="/driver/hold/:bookingId" element={<HoldCountdownPage />} />
          <Route path="/driver/ticket/:bookingId" element={<HoldCountdownPage />} />
          <Route path="/driver/history" element={<DriverHistoryPage />} />
          <Route path="/driver/wallet" element={<DriverWalletPage />} />
          <Route
            path="/driver/notifications"
            element={<DriverNotificationsPage />}
          />
          <Route path="/driver/profile" element={<DriverProfilePage />} />

          {/* Event Organizer Experience */}
          <Route path="/organizer" element={<OrganizerDashboardPage />} />
          <Route
            path="/organizer/concerts/:concertId/payment"
            element={<OrganizerConcertPaymentPage />}
          />
          <Route path="/organizer/capture" element={<SpaceCapturePage />} />
          <Route
            path="/organizer/monitor"
            element={<OrganizerEditorMonitorPage />}
          />

          {/* Mall / Facility Experience */}
          <Route path="/mall" element={<MallDashboardPage />} />
          <Route path="/mall/cameras" element={<MallCamerasPage />} />

          {/* Redirect /government */}
          <Route path="/government" element={<Navigate to="/driver" replace />} />

          {/* ParkView Private Parking Network */}
          <Route path="/partner/apply" element={<PartnerApplyPage />} />
          <Route path="/partner/dashboard" element={<PartnerDashboardPage />} />
          <Route path="/attendant" element={<AttendantDashboardPage />} />
          <Route path="/driver/monthly" element={<MonthlyAndAutoCarePage />} />
          <Route path="/autocare/provider" element={<AutoCareProviderPage />} />
          <Route path="/admin/private-network" element={<PrivateNetworkAdminPage />} />
          <Route path="/pass/:bookingId" element={<PublicPassPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
