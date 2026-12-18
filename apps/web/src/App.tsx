import { AnimatePresence } from "framer-motion";
import { Suspense, lazy, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Loader } from "@/components/common/Loader";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { CustomerHomePage } from "@/pages/customer/HomePage";
import { RoleRedirect } from "@/components/common/RoleRedirect";
import { trackEvent } from "@/lib/analytics.js";

const AppointmentsPage = lazy(() =>
  import("@/pages/customer/AppointmentsPage").then((m) => ({ default: m.AppointmentsPage })),
);
const ContactPage = lazy(() =>
  import("@/pages/customer/ContactPage").then((m) => ({ default: m.ContactPage })),
);
const CategoryPage = lazy(() =>
  import("@/pages/customer/CategoryPage").then((m) => ({ default: m.CategoryPage })),
);
const CartPage = lazy(() =>
  import("@/pages/customer/CartPage").then((m) => ({ default: m.CartPage })),
);
const FavoritesPage = lazy(() =>
  import("@/pages/customer/FavoritesPage").then((m) => ({ default: m.FavoritesPage })),
);
const HistoryPage = lazy(() =>
  import("@/pages/customer/HistoryPage").then((m) => ({ default: m.HistoryPage })),
);
const OrdersPage = lazy(() =>
  import("@/pages/customer/OrdersPage").then((m) => ({ default: m.OrdersPage })),
);
const ProductDetailPage = lazy(() =>
  import("@/pages/customer/ProductDetailPage").then((m) => ({ default: m.ProductDetailPage })),
);
const ProductRequestPage = lazy(() =>
  import("@/pages/customer/ProductRequestPage").then((m) => ({ default: m.ProductRequestPage })),
);
const RequestedProductsPage = lazy(() =>
  import("@/pages/customer/RequestedProductsPage").then((m) => ({ default: m.RequestedProductsPage })),
);
const ProfilePage = lazy(() =>
  import("@/pages/customer/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);
const SupportPage = lazy(() =>
  import("@/pages/customer/SupportPage").then((m) => ({ default: m.SupportPage })),
);
const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const AdminBannersPage = lazy(() =>
  import("@/pages/admin/BannersPage").then((m) => ({ default: m.AdminBannersPage })),
);
const AdminBillingCounterPage = lazy(() =>
  import("@/pages/admin/BillingCounterPage").then((m) => ({ default: m.AdminBillingCounterPage })),
);
const AdminPetSpotlightsPage = lazy(() =>
  import("@/pages/admin/PetSpotlightsPage").then((m) => ({ default: m.AdminPetSpotlightsPage })),
);
const AdminCouponsPage = lazy(() =>
  import("@/pages/admin/CouponsPage").then((m) => ({ default: m.AdminCouponsPage })),
);
const AdminDashboardPage = lazy(() =>
  import("@/pages/admin/DashboardPage").then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminDeliveryPage = lazy(() =>
  import("@/pages/admin/DeliveryPage").then((m) => ({ default: m.AdminDeliveryPage })),
);
const AdminGroomingPage = lazy(() =>
  import("@/pages/admin/GroomingPage").then((m) => ({ default: m.AdminGroomingPage })),
);
const AdminOrdersPage = lazy(() =>
  import("@/pages/admin/OrdersPage").then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminProductRequestsPage = lazy(() =>
  import("@/pages/admin/ProductRequestsPage").then((m) => ({ default: m.AdminProductRequestsPage })),
);
const AdminProductsPage = lazy(() =>
  import("@/pages/admin/ProductsPage").then((m) => ({ default: m.AdminProductsPage })),
);
const AdminCompaniesRankingsPage = lazy(() =>
  import("@/pages/admin/CompaniesRankingsPage").then((m) => ({
    default: m.AdminCompaniesRankingsPage,
  })),
);
const AdminFeedingGuidelinesPage = lazy(() =>
  import("@/pages/admin/FeedingGuidelinesPage").then((m) => ({
    default: m.AdminFeedingGuidelinesPage,
  })),
);
const AdminHealthGuidesPage = lazy(() =>
  import("@/pages/admin/HealthGuidesPage").then((m) => ({
    default: m.AdminHealthGuidesPage,
  })),
);
const AdminPetProfilesOverviewPage = lazy(() =>
  import("@/pages/admin/PetProfilesOverviewPage").then((m) => ({
    default: m.AdminPetProfilesOverviewPage,
  })),
);
const PetCareHubPage = lazy(() =>
  import("@/pages/customer/PetCareHubPage").then((m) => ({ default: m.PetCareHubPage })),
);
const SuperAdminAdminsPage = lazy(() =>
  import("@/pages/superadmin/AdminsPage").then((m) => ({ default: m.SuperAdminAdminsPage })),
);
const SuperAdminAnalyticsPage = lazy(() =>
  import("@/pages/superadmin/AnalyticsPage").then((m) => ({ default: m.SuperAdminAnalyticsPage })),
);
const SuperAdminDashboardPage = lazy(() =>
  import("@/pages/superadmin/DashboardPage").then((m) => ({ default: m.SuperAdminDashboardPage })),
);
const SuperAdminShopsPage = lazy(() =>
  import("@/pages/superadmin/ShopsPage").then((m) => ({ default: m.SuperAdminShopsPage })),
);

export default function App(): JSX.Element {
  const location = useLocation();
  const lastTrackedPathRef = useRef<string>("");

  useEffect(() => {
    const pagePath = `${location.pathname}${location.search}${location.hash}`;

    // Prevent duplicate page_view events in React StrictMode and repeated renders.
    if (lastTrackedPathRef.current === pagePath) {
      return;
    }

    lastTrackedPathRef.current = pagePath;

    trackEvent("page_view", {
      page_title: document.title,
      page_path: pagePath,
      page_location: window.location.href,
    });
  }, [location.hash, location.pathname, location.search]);

  return (
    <Suspense fallback={<Loader label="Loading HappyPets…" />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/login" element={<LoginPage />} />

        <Route path="/product/:id" element={<ProductDetailPage />} />
        <Route path="/request-product" element={<ProductRequestPage />} />
        <Route path="/requested-products" element={<RequestedProductsPage />} />
        <Route path="/category/:type" element={<CategoryPage />} />
        <Route path="/favorites" element={<FavoritesPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route
          path="/orders"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route path="/customer/home" element={<CustomerHomePage />} />
        <Route path="/pet-care" element={<PetCareHubPage />} />
        <Route path="/customer/history" element={<HistoryPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/customer/appointments" element={<AppointmentsPage />} />
        <Route path="/customer/grooming" element={<AppointmentsPage />} />
        <Route path="/grooming" element={<AppointmentsPage />} />
        <Route path="/customer/contact" element={<ContactPage />} />
        <Route path="/customer/support" element={<SupportPage />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/products"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminProductsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/companies"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminCompaniesRankingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rankings"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminCompaniesRankingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/feeding-guidelines"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminFeedingGuidelinesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/health-guides"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminHealthGuidesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/pet-profiles"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminPetProfilesOverviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/billing"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminBillingCounterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/banners"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminBannersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/pet-spotlights"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminPetSpotlightsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/coupons"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminCouponsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/delivery"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminDeliveryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/requests"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminProductRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/grooming"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminGroomingPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/superadmin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["superadmin"]}>
              <SuperAdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/admins"
          element={
            <ProtectedRoute allowedRoles={["superadmin"]}>
              <SuperAdminAdminsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/shops"
          element={
            <ProtectedRoute allowedRoles={["superadmin"]}>
              <SuperAdminShopsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/superadmin/analytics"
          element={
            <ProtectedRoute allowedRoles={["superadmin"]}>
              <SuperAdminAnalyticsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
    </Suspense>
  );
}
