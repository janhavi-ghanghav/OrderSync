import { useAppData } from '../context/AppContext';
import { CgShoppingCart } from 'react-icons/cg';
import { useLocation, useSearchParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { BiMapPin } from 'react-icons/bi';


const Navbar = () => {
  const { isAuth, user, city,quantity } = useAppData();
  const showCart = !isAuth || user?.role === "customer";
  const currLocation = useLocation();
  const isHomePage = currLocation.pathname === '/';
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") || "");
useEffect(() => {
  if (!isHomePage) return;
  const timer = setTimeout(() => {
    setSearchParams(search ? { search } : {});
  }, 400);
  return () => clearTimeout(timer);
}, [search, isHomePage]);
  return (
    <div className="w-full bg-white shadow-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link
          to={"/"}
          className="text-2xl font-bold text-brand cursor-pointer"
        >
          OrderSync
        </Link>

        <div className="flex items-center gap-4">
          {showCart && (
            <Link to={"/cart"} aria-label={`Cart, ${quantity} items`} className="relative">
              <CgShoppingCart className="h-6 w-6 text-brand" />
              <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
                {quantity}
              </span>
            </Link>
          )}
          {isAuth ? (
            <Link to="/account" className="font-medium text-brand">
              Account
            </Link>
          ) : (
            <Link to="/login" className="font-medium text-brand">
              Login
            </Link>
          )}
        </div>
      </div>

      {/* Search bar — only on home page */}
      {isHomePage && (
        <div className="border-t px-4 py-3">
          <div className="mx-auto flex max-w-7xl items-center rounded-lg border shadow-sm">
            <div className="flex items-center gap-2 px-3 border-r text-gray-700">
              <BiMapPin className="h-4 w-4 text-brand" />
              <span className="text-sm truncate max-w-35">
                {city === "Fetching Location ..." ? "Detecting..." : city}
              </span>
            </div>
            <div className="flex flex-1 items-center gap-2 rounded-r-lg px-3 focus-within:ring-2 focus-within:ring-inset focus-within:ring-brand">
              <input
                type="text"
                placeholder="Search for restaurant"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="search-input w-full py-2 text-sm outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Navbar;
