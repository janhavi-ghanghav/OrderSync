import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom"
import Home from "./pages/Home";
import Login from "./pages/Login";
import ProtectedRoute from './components/protectedRoute';
import RoleRoute from './components/roleRoute';
import PublicRoute from './components/publicRoutes';
import SelectRole from "./pages/SelectRole";
import Navbar from "./components/navbar";
import Account from "./pages/Account";
import { useAppData } from "./context/AppContext";
import Restaurant from "./pages/Restaurant";
import RestaurantPage from "./pages/RestaurantPage";
import Cart from "./pages/Cart";
import AddAddressPage from "./pages/Address";
import CheckoutPage from "./pages/Checkout";
import PaymentSuccess from "./pages/PaymentSuccess";
import OrderSuccess from "./pages/OrderSuccess";
import Orders from "./pages/Orders";
import OrderPage from "./pages/OrderPage";
import RiderDashboard from "./pages/RiderDashboard";
import Admin from "./pages/Admin";


const TITLES: Record<string, string> = {
  "": "Restaurants", restaurants: "Menu", login: "Sign in", cart: "Cart", checkout: "Checkout",
  orders: "Your orders", order: "Order status", account: "Account", address: "Addresses",
  restaurant: "Restaurant dashboard", rider: "Rider dashboard", "admin-panel": "Admin",
  "select-role": "Choose a role", paymentsuccess: "Payment successful", ordersuccess: "Order placed",
};

const PageTitle = () => {
  const page = TITLES[useLocation().pathname.split("/")[1]];
  useEffect(() => { document.title = page ? `${page} | OrderSync` : "OrderSync"; }, [page]);
  return null;
};

const App = () => {
  const { user,loading } = useAppData();
  if(loading){
    return <h1 className="text-2xl font-bold text-red-500 text-center mt-56">Loading...</h1>
  }
  // CHANGE the entire return to wrap everything in BrowserRouter first:
return (
    <BrowserRouter>
        <PageTitle />
        <Navbar />
        <Routes>
            {/* Open to everyone, so visitors can browse before signing in */}
            <Route path="/" element={
                user && !user.role ? <Navigate to="/select-role" replace /> :
                user?.role === "seller" ? <Navigate to="/restaurant" replace /> :
                user?.role === "rider"  ? <Navigate to="/rider" replace /> :
                user?.role === "admin"  ? <Navigate to="/admin-panel" replace /> :
                <Home />
            } />
            <Route path="/restaurants/:id" element={<RestaurantPage />} />
            <Route element={<PublicRoute />}>
                <Route path="/login" element={<Login />} />
            </Route>
            <Route element={<ProtectedRoute />}>
                <Route path="/select-role" element={<SelectRole />} />
                <Route path="/account" element={<Account />} />
                <Route element={<RoleRoute role="customer" />}>
                    <Route path="/address" element={<AddAddressPage />} />
                    <Route path="/cart" element={<Cart />} />
                    <Route path="/checkout" element={<CheckoutPage />} />
                    <Route path="/paymentsuccess/:paymentId" element={<PaymentSuccess />} />
                    <Route path="/ordersuccess" element={<OrderSuccess />} />
                    <Route path="/orders" element={<Orders />} />
                    <Route path="/order/:id" element={<OrderPage />} />
                </Route>
                <Route element={<RoleRoute role="seller" />}>
                    <Route path="/restaurant" element={<Restaurant />} />
                </Route>
                <Route element={<RoleRoute role="rider" />}>
                    <Route path="/rider" element={<RiderDashboard />} />
                </Route>
                <Route element={<RoleRoute role="admin" />}>
                    <Route path="/admin-panel" element={<Admin />} />
                </Route>
            </Route>
        </Routes>
    </BrowserRouter>
);
};

export default App;
