import { useSearchParams } from "react-router-dom";
import { useAppData } from "../context/AppContext";
import type { IRestaurant } from "../types";
import { useEffect, useState } from "react";
import { restaurantService } from "../main";
import axios from "axios";
import RestaurantCard from "../components/RestaurantCard";

// The seeded demo restaurants are in Pune
const DEMO_LOCATION = { latitude: 18.5204, longitude: 73.8567 };

const Home = () => {
  const { location } = useAppData();
  const [searchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const [restaurants, setRestaurants] = useState<IRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDemoArea, setIsDemoArea] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Ignore responses from an older search or location
    let cancelled = false;

    const fetchNear = async (coords: { latitude: number; longitude: number }, term: string) => {
      const { data } = await axios.get(`${restaurantService}/api/restaurants/all`, {
        params: { latitude: coords.latitude, longitude: coords.longitude, search: term },
      });
      return (data.restaurants ?? []) as IRestaurant[];
    };

    const load = async () => {
      try {
        // Choose the area first (ignoring the search), then search inside it
        const nearby = location ? await fetchNear(location, "") : [];
        const useDemo = nearby.length === 0;
        const area = location && !useDemo ? location : DEMO_LOCATION;
        const list = !useDemo && !search ? nearby : await fetchNear(area, search);
        if (cancelled) return;
        setRestaurants(list);
        setIsDemoArea(useDemo);
        setFailed(false);
      } catch (error) {
        console.error("Error fetching restaurants:", error);
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [location, search]);

  if (loading) {
    return (
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:grid-cols-3 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-56 animate-pulse rounded-xl bg-gray-200" />
        ))}
      </div>
    );
  }

  if (failed) {
    return (
      <p className="mt-24 text-center text-gray-500">
        Couldn't load restaurants. The server may be waking up, so refresh in a moment.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">
        {search ? `Results for “${search}”` : isDemoArea ? "Restaurants in Pune" : "Restaurants near you"}
      </h1>
      {isDemoArea && restaurants.length > 0 && (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-gray-700">
          Showing demo restaurants in Pune.
        </p>
      )}
      {restaurants.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {restaurants.map((res) => (
            <RestaurantCard
              key={res._id}
              id={res._id}
              name={res.name}
              image={res.image ?? ""}
              distance={`${(res as any).distanceKm ?? "?"}`}
              isOpen={res.isOpen}
            />
          ))}
        </div>
      ) : (
        <p className="text-center text-gray-500">No restaurants match your search.</p>
      )}
    </div>
  );
};

export default Home;
