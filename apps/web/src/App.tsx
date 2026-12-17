import { AnimatePresence } from "framer-motion";
import { useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { AppointmentsPage } from "@/pages/customer/AppointmentsPage";
import { ContactPage } from "@/pages/customer/ContactPage";
import { CategoryPage } from "@/pages/customer/CategoryPage";
import { CartPage } from "@/pages/customer/CartPage";
import { FavoritesPage } from "@/pages/customer/FavoritesPage";
import { HistoryPage } from "@/pages/customer/HistoryPage";
import { CustomerHomePage } from "@/pages/customer/HomePage";
import { OrdersPage } from "@/pages/customer/OrdersPage";
import { ProductDetailPage } from "@/pages/customer/ProductDetailPage";
import { ProductRequestPage } from "@/pages/customer/ProductRequestPage";
import { RequestedProductsPage } from "@/pages/customer/RequestedProductsPage";
import { ProfilePage } from "@/pages/customer/ProfilePage";
import { SupportPage } from "@/pages/customer/SupportPage";
import { AdminBannersPage } from "@/pages/admin/BannersPage";
import { AdminCouponsPage } from "@/pages/admin/CouponsPage";
import { AdminDashboardPage } from "@/pages/admin/DashboardPage";
import { AdminDeliveryPage } from "@/pages/admin/DeliveryPage";
import { AdminGroomingPage } from "@/pages/admin/GroomingPage";
import { AdminOrdersPage } from "@/pages/admin/OrdersPage";
import { AdminProductRequestsPage } from "@/pages/admin/ProductRequestsPage";
import { AdminProductsPage } from "@/pages/admin/ProductsPage";
import { LoginPage } from "@/pages/LoginPage";
import { SuperAdminAdminsPage } from "@/pages/superadmin/AdminsPage";
import { SuperAdminAnalyticsPage } from "@/pages/superadmin/AnalyticsPage";
import { SuperAdminDashboardPage } from "@/pages/superadmin/DashboardPage";
import { SuperAdminShopsPage } from "@/pages/superadmin/ShopsPage";
import { RoleRedirect } from "@/components/common/RoleRedirect";
import { trackEvent } from "@/lib/analytics.js";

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
          path="/admin/banners"
          element={
            <ProtectedRoute allowedRoles={["admin"]} requireApproved>
              <AdminBannersPage />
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
  );
}
