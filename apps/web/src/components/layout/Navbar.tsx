import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useCart } from "@/contexts/CartContext";
import { CartIcon, HeartIcon, MenuIcon } from "@/components/common/Icons";
import { HeaderPetProfileButton } from "@/components/care/HeaderPetProfileButton";
import { PetProfileDrawer } from "@/components/care/PetProfileDrawer";
import { CustomerSidebar } from "@/components/layout/CustomerSidebar";

const links = [
  { to: "/", label: "Home" },
  { to: "/grooming", label: "Grooming" },
  { to: "/history", label: "History" },
  { to: "/cart", label: "Cart" },
  { to: "/orders", label: "Orders" },
  { to: "/favorites", label: "Favorites" },
  { to: "/profile", label: "Profile" },
  { to: "/customer/support", label: "Support" },
];

export function Navbar(): JSX.Element {
  const { user } = useAuth();
  const { favorites } = useFavorites();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleScroll = (): void => {
      setScrolled(window.scrollY > 40);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-20 border-b transition-all duration-200 ${
          scrolled
            ? "border-brand-100 bg-white/95 shadow-soft backdrop-blur-xl"
            : "border-transparent bg-white/85 backdrop-blur-md"
        }`}
      >
        <div
          className={`mx-auto flex max-w-[1500px] items-center justify-between px-3 transition-all duration-200 md:px-6 ${
            scrolled ? "py-1.5 md:py-2" : "py-2 md:py-3"
          }`}
        >
          {/* Left: Menu + Logo */}
          <div className="flex items-center gap-2.5 md:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-white text-muted transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-70 active:scale-95 md:hidden"
              aria-label="Open menu"
            >
              <MenuIcon />
            </button>

            <button
              type="button"
              onClick={() => navigate("/")}
              className="flex cursor-pointer items-center gap-2.5"
            >
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg text-base font-extrabold text-ink shadow-glow-sm"
                style={{ background: "linear-gradient(135deg, #0df2f2 0%, #00a8a8 100%)" }}
              >
                🐾
              </div>
              <div className="text-left">
                <p className="text-base font-extrabold leading-none text-ink">HappyPets</p>
                <p className="text-[10px] font-medium uppercase tracking-widest text-brand-600">
                  Pet Marketplace
                </p>
              </div>
            </button>
          </div>

          {/* Center: Nav links (desktop) */}
          <nav className="hidden items-center gap-1 rounded-xl border border-gray-100 bg-gray-50/80 p-1 md:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-all duration-150 ${
                    isActive
                      ? "bg-brand-gradient text-ink shadow-glow-sm"
                      : "text-muted hover:bg-white hover:text-ink"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Right: Pet Profile Pill + Icons + User */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <HeaderPetProfileButton />
            <FavoritesBtn count={favorites.length} />
            <CartBtn count={itemCount} />
            {user ? (
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  `hidden items-center gap-2 rounded-lg px-3 py-1.5 transition-all md:flex ${
                    isActive ? "bg-brand-50" : "hover:bg-brand-50"
                  }`
                }
              >
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-ink"
                  style={{ background: "linear-gradient(135deg, #0df2f2, #00a8a8)" }}
                >
                  {user.name?.charAt(0)?.toUpperCase() ?? "U"}
                </div>
                <div className="hidden text-left xl:block">
                  <p className="text-sm font-semibold text-ink leading-none">{user.name}</p>
                  <p className="text-[11px] text-muted">{user.email || "WhatsApp customer"}</p>
                </div>
              </NavLink>
            ) : (
              <NavLink to="/login" className="btn-primary hidden px-3.5 py-1.5 text-xs md:inline-flex">
                Sign In
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <CustomerSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <PetProfileDrawer />

      {/* Mobile sticky bottom navigation bar (hidden on /product/* where sticky CTA lives) */}
      {!location.pathname.startsWith("/product/") ? (
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-100 bg-white/95 backdrop-blur-lg md:hidden"
          style={{ paddingBottom: "max(0.35rem, env(safe-area-inset-bottom))" }}
        >
          <div className="grid grid-cols-5">
            {[
              { to: "/", label: "Home", icon: "🏠" },
              { to: "/category/treats", label: "Treats", icon: "🦴" },
              { to: "/grooming", label: "Grooming", icon: "✂️" },
              { to: "/cart", label: "Cart", icon: "🛒", badge: itemCount },
              { to: user ? "/profile" : "/login", label: user ? "Account" : "Sign In", icon: "👤" },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold transition active:scale-95 ${
                    isActive ? "text-brand-700" : "text-muted"
                  }`
                }
              >
                <span className="relative text-base leading-none">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <motion.span
                      key={item.badge}
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 520, damping: 20 }}
                      className="badge absolute -right-2.5 -top-1.5 !h-4 !min-w-4 !px-1 !text-[9px]"
                    >
                      {item.badge}
                    </motion.span>
                  ) : null}
                </span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      ) : null}
    </>
  );
}

function FavoritesBtn({ count }: { count: number }): JSX.Element {
  return (
    <NavLink
      to="/favorites"
      className={({ isActive }) =>
        `relative inline-flex h-11 w-11 items-center justify-center rounded-xl border transition active:scale-95 md:h-9 md:w-9 md:rounded-lg ${
          isActive
            ? "border-brand-300 bg-brand-50 text-brand-700"
            : "border-gray-200 bg-white text-muted hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
        }`
      }
      aria-label="Favorites"
    >
      <HeartIcon />
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 20 }}
          className="badge absolute -right-1 -top-1 md:-right-1.5 md:-top-1.5"
        >
          {count}
        </motion.span>
      )}
    </NavLink>
  );
}

function CartBtn({ count }: { count: number }): JSX.Element {
  return (
    <NavLink
      to="/cart"
      className={({ isActive }) =>
        `relative inline-flex h-11 w-11 items-center justify-center rounded-xl border transition active:scale-95 md:h-9 md:w-9 md:rounded-lg ${
          isActive
            ? "border-brand-300 bg-brand-50 text-brand-700"
            : "border-gray-200 bg-white text-muted hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
        }`
      }
      aria-label="Cart"
    >
      <CartIcon />
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 20 }}
          className="badge absolute -right-1 -top-1 md:-right-1.5 md:-top-1.5"
        >
          {count}
        </motion.span>
      )}
    </NavLink>
  );
}
