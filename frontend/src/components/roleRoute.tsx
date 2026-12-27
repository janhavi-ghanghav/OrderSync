import { Navigate, Outlet } from "react-router-dom";
import { useAppData } from "../context/AppContext";

// Sends users to their own home page if a URL belongs to another role.
// The APIs check roles too; this only keeps the wrong screens from showing.
const RoleRoute = ({ role }: { role: "customer" | "seller" | "rider" | "admin" }) => {
    const { user } = useAppData();
    return user?.role === role ? <Outlet /> : <Navigate to="/" replace />;
};

export default RoleRoute;
