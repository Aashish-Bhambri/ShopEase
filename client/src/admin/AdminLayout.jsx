import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    ChartNoAxesColumn,
    ExternalLink,
    Home,
    Loader2,
    LogOut,
    Megaphone,
    Menu,
    Package,
    Settings,
    ShoppingCart,
    Tag,
    Users,
    X,
} from 'lucide-react';
import { adminGet, clearAdminSession, hasAdminToken } from './lib/adminApi';
import { ToastProvider } from './ui';

export const NAV_ITEMS = [
    { icon: Home, name: 'Dashboard', path: '/admin/dashboard' },
    { icon: Package, name: 'Products', path: '/admin/products' },
    { icon: ShoppingCart, name: 'Orders', path: '/admin/orders' },
    { icon: Users, name: 'Customers', path: '/admin/customers' },
    { icon: ChartNoAxesColumn, name: 'Analysis', path: '/admin/analysis' },
    { icon: Megaphone, name: 'Marketing', path: '/admin/marketing' },
    { icon: Tag, name: 'Discounts', path: '/admin/discounts' },
    { icon: Settings, name: 'Settings', path: '/admin/settings' },
];

const AdminLayout = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [admin, setAdmin] = useState(null);
    const [checking, setChecking] = useState(true);
    const [menuOpen, setMenuOpen] = useState(false);

    // Verify the session with the server instead of trusting a token in localStorage
    useEffect(() => {
        if (!hasAdminToken()) {
            navigate('/admin/login', { replace: true });
            return;
        }
        let cancelled = false;
        adminGet('/me')
            .then((res) => !cancelled && setAdmin(res.admin))
            .catch(() => {
                if (cancelled) return;
                clearAdminSession();
                navigate('/admin/login', { replace: true });
            })
            .finally(() => !cancelled && setChecking(false));
        return () => {
            cancelled = true;
        };
    }, [navigate]);

    useEffect(() => setMenuOpen(false), [location.pathname]);

    const handleLogout = () => {
        clearAdminSession();
        navigate('/admin/login');
    };

    if (checking) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <Loader2 className="animate-spin text-gray-400" size={28} aria-label="Loading" />
            </div>
        );
    }

    const sidebar = (
        <div className="flex h-full flex-col justify-between bg-black p-5 text-white">
            <div className="flex flex-col">
                <div className="mb-8 flex items-center justify-between">
                    <span className="text-xl font-bold tracking-tight">ShopEase Admin</span>
                    <button type="button" className="text-gray-400 hover:text-white lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                        <X size={20} />
                    </button>
                </div>
                <nav className="flex flex-col gap-1" aria-label="Admin">
                    {NAV_ITEMS.map(({ icon: Icon, name, path }) => (
                        <NavLink
                            key={name}
                            to={path}
                            className={({ isActive }) =>
                                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold transition ${
                                    isActive ? 'bg-white text-black' : 'text-white hover:bg-neutral-800'
                                }`
                            }
                        >
                            <Icon size={20} strokeWidth={1.75} />
                            <span>{name}</span>
                        </NavLink>
                    ))}
                </nav>
            </div>

            <div className="flex flex-col gap-2 border-t border-neutral-800 pt-4">
                <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-300 transition hover:bg-neutral-900 hover:text-white">
                    <ExternalLink size={16} />
                    View storefront
                </a>
                <div className="flex items-center gap-3 px-3 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-700 text-sm font-bold">
                        {(admin?.email || 'A').charAt(0).toUpperCase()}
                    </span>
                    <div className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium">Admin</span>
                        <span className="truncate text-xs text-gray-400">{admin?.email}</span>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={handleLogout}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-400 transition hover:bg-neutral-900 hover:text-red-300"
                >
                    <LogOut size={16} />
                    <span>Sign out</span>
                </button>
            </div>
        </div>
    );

    return (
        <ToastProvider>
            <div className="flex min-h-screen bg-gray-50">
                {/* Desktop sidebar */}
                <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block print:hidden">{sidebar}</aside>

                {/* Mobile drawer */}
                {menuOpen && (
                    <div className="fixed inset-0 z-40 lg:hidden">
                        <div className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} />
                        <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">{sidebar}</aside>
                    </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col">
                    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 lg:hidden print:hidden">
                        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" className="rounded-lg p-1.5 text-gray-700 hover:bg-gray-100">
                            <Menu size={22} />
                        </button>
                        <span className="font-bold tracking-tight">ShopEase Admin</span>
                    </header>
                    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
                        <Outlet context={{ admin }} />
                    </main>
                </div>
            </div>
        </ToastProvider>
    );
};

export default AdminLayout;
