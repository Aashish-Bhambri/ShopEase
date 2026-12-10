import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import Home from "./pages/Home";
import ProductDetails from "./components/ProductDetails";
import Cart from "./components/Cart";
import Shop from "./pages/Shop";
import Categories from "./pages/Categories";
import About from "./pages/About";
import Checkout from "./pages/Checkout";
import AdminHomePage from "./pages/AdminHomePage";

// The admin panel (and its chart library) loads only when an admin route is opened
const AdminLayout = lazy(() => import("./admin/AdminLayout"));
const Dashboard = lazy(() => import("./admin/pages/Dashboard"));
const Products = lazy(() => import("./admin/pages/Products"));
const ProductForm = lazy(() => import("./admin/pages/ProductForm"));
const Orders = lazy(() => import("./admin/pages/Orders"));
const OrderDetail = lazy(() => import("./admin/pages/OrderDetail"));
const Customers = lazy(() => import("./admin/pages/Customers"));
const CustomerDetail = lazy(() => import("./admin/pages/CustomerDetail"));
const Analysis = lazy(() => import("./admin/pages/Analysis"));
const Marketing = lazy(() => import("./admin/pages/Marketing"));
const Discounts = lazy(() => import("./admin/pages/Discounts"));
const Settings = lazy(() => import("./admin/pages/Settings"));

const AdminFallback = () => <div className="min-h-screen bg-gray-50" />;

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<AdminFallback />}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/about" element={<About />} />
            <Route path="/products/:id" element={<ProductDetails />} />
            <Route path="/products/:slug" element={<ProductDetails />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
          </Route>

          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/login" element={<AdminHomePage />} />

          <Route path="/admin" element={<AdminLayout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="products/new" element={<ProductForm />} />
            <Route path="products/:id/edit" element={<ProductForm />} />
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="customers" element={<Customers />} />
            <Route path="customers/:email" element={<CustomerDetail />} />
            <Route path="analysis" element={<Analysis />} />
            <Route path="marketing" element={<Marketing />} />
            <Route path="discounts" element={<Discounts />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
