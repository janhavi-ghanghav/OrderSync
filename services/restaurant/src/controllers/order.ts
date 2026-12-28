import axios from "axios";
import { AuthenticatedRequest } from "../middlewares/isAuth.js";
import TryCatch from "../middlewares/trycatch.js";
import Address from "../models/Address.js";
import Cart from "../models/Cart.js";
import { IMenuItem } from "../models/MenuItems.js";
import Order, { IOrder } from "../models/Order.js";
import Restaurant, { IRestaurant } from "../models/Restaurant.js";
import { publishEvent } from "../config/order.publisher.js";

// Keep the same as RIDER_RADIUS_METERS in the rider service's consumer
const RIDER_RADIUS_METERS = 5000;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const getDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2);
};

// Live updates are best-effort: the order is already saved, so a sleeping or
// failing realtime service must not fail or delay the request. Screens also poll.
const emitToRealtime = (event: string, room: string, payload: object) => {
    axios
        .post(
            `${process.env.REALTIME_SERVICE}/api/v1/internal/emit`,
            { event, room, payload },
            { headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY }, timeout: 60_000 }
        )
        .catch((error) => console.warn(`Live update "${event}" failed:`, error.message));
};

// ─── Controllers ─────────────────────────────────────────────────────────────

export const createOrder = TryCatch(async (req: AuthenticatedRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ message: "Unauthorized" });

    const { paymentMethod, addressId } = req.body;
    if (!addressId) return res.status(400).json({ message: "Address is required" });
    if (!["razorpay", "stripe", "demo"].includes(paymentMethod)) {
        return res.status(400).json({ message: "Invalid payment method" });
    }

    const address = await Address.findOne({ _id: addressId, userId: user._id });
    if (!address) return res.status(404).json({ message: "Address not found" });

    const cartItems = await Cart.find({ userId: user._id })
        .populate<{ itemId: IMenuItem }>("itemId")
        .populate<{ restaurantId: IRestaurant }>("restaurantId");

    if (cartItems.length === 0) return res.status(400).json({ message: "Cart is empty" });

    const firstCartItem = cartItems[0];
    if (!firstCartItem?.restaurantId) {
        return res.status(400).json({ message: "Invalid cart data" });
    }

    const restaurantId = firstCartItem.restaurantId._id;
    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) return res.status(404).json({ message: "Restaurant not found" });
    if (!restaurant.isOpen) return res.status(400).json({ message: "This restaurant is currently closed" });

    const distance = getDistanceKm(
        address.location.coordinates[1],
        address.location.coordinates[0],
        restaurant.autoLocation.coordinates[1],
        restaurant.autoLocation.coordinates[0],
    );

    // Keep the same as the 25 km radius used to list restaurants
    if (distance > 25) {
        return res.status(400).json({ message: "This address is more than 25 km from the restaurant. Choose a closer address." });
    }

    // Block checkout if a dish was deleted or marked unavailable
    const deleted = cartItems.filter((c) => !c.itemId);
    if (deleted.length > 0) {
        await Cart.deleteMany({ _id: { $in: deleted.map((c) => c._id) } });
        return res.status(400).json({ message: "A dish in your cart is no longer on the menu. Please check your cart." });
    }
    const unavailable = cartItems.filter((c) => !c.itemId.isAvailable);
    if (unavailable.length > 0) {
        const names = unavailable.map((c) => c.itemId.name).join(", ");
        return res.status(400).json({ message: `Not available right now: ${names}. Remove it from your cart.` });
    }

    let subtotal = 0;
    const orderItems = cartItems.map((cart) => {
        const item = cart.itemId;
        subtotal += item.price * cart.quantity;
        return { itemId: item._id.toString(), name: item.name, price: item.price, quantity: cart.quantity };
    });

    const deliveryFee = subtotal < 250 ? 49 : 0;
    const platformFee = 7;
    const totalAmount = subtotal + deliveryFee + platformFee;
    const riderAmount = Math.ceil(distance) * 17;
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const [longitude, latitude] = address.location.coordinates;

    const order = await Order.create({
        userId: user._id.toString(),
        restaurantId: restaurantId.toString(),
        restaurantName: restaurant.name,
        distance,
        riderAmount,
        riderId: null,
        items: orderItems,
        subtotal,
        deliveryFee,
        platformFee,
        totalAmount,
        addressId: address._id.toString(),
        deliveryAddress: {
            formattedAddress: address.formattedAddress,
            mobile: address.mobile,
            latitude,
            longitude,
        },
        paymentMethod,
        paymentStatus: "pending",
        status: "placed",
        expiresAt,
    });

    res.json({ message: "Order created successfully", orderId: order._id.toString(), amount: totalAmount });
});

// Route is already protected by internalAuth middleware — no manual header check needed.
export const fetchOrderForPayment = TryCatch(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.paymentStatus !== "pending") return res.status(400).json({ message: "Order already paid" });
    res.json({ orderId: order._id, userId: order.userId, amount: order.totalAmount, currency: "INR" });
});

export const fetchRestaurantOrders = TryCatch(async (req: AuthenticatedRequest, res) => {
    const user = req.user;
    const { restaurantId } = req.params;
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    if (!restaurantId) return res.status(400).json({ message: "Restaurant ID is required" });

  const ownsRestaurant = await Restaurant.exists({ _id: restaurantId, ownerId: user._id });
  if (!ownsRestaurant) {
    return res.status(403).json({ message: "Not authorised to view these orders" });
  }

  const limit = req.query.limit ? Number(req.query.limit) : 0;
    const orders = await Order.find({ restaurantId, paymentStatus: "paid" })
        .sort({ createdAt: -1 })
        .limit(limit);

    return res.json({ success: true, count: orders.length, orders });
});

const ALLOWED_STATUSES = ["accepted", "preparing", "ready_for_rider"] as const;

// Which current statuses each new status may come from.
// ready_for_rider can be repeated: the seller's "Retry" button re-sends it.
const PREVIOUS_STATUSES: Record<(typeof ALLOWED_STATUSES)[number], string[]> = {
    accepted: ["placed"],
    preparing: ["accepted"],
    ready_for_rider: ["preparing", "ready_for_rider"],
};

export const updateOrderStatus = TryCatch(async (req: AuthenticatedRequest, res) => {
    const user = req.user;
    const { orderId } = req.params;
    const { status } = req.body as { status: (typeof ALLOWED_STATUSES)[number] };
    if (!user) return res.status(401).json({ message: "Unauthorized" });
    if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.paymentStatus !== "paid") return res.status(400).json({ message: "Order not yet paid" });

    const restaurant = await Restaurant.findById(order.restaurantId);
    if (!restaurant) return res.status(404).json({ message: "Restaurant not found" });
    if (restaurant.ownerId !== user._id.toString()) {
        return res.status(403).json({ message: "Not authorised to update this order" });
    }

    // Atomic, so a rider accepting at the same moment can't be overwritten
    const updated = await Order.findOneAndUpdate({ _id: order.id }, { status }, { new: true })
        .where("status")
        .in(PREVIOUS_STATUSES[status]);
    if (!updated) {
        return res.status(409).json({ message: `Order can't be moved from ${order.status} to ${status}` });
    }

    emitToRealtime("order:update", `user:${order.userId}`, {
        orderId: order._id,
        status,
    });

    if (status === "ready_for_rider") {
        await publishEvent("ORDER_READY_FOR_RIDER", {
            orderId: order._id.toString(),
            restaurantId: restaurant._id.toString(),
            location: restaurant.autoLocation,
        });
    }

    res.json({ message: "Order status updated", order: updated });
});

export const getMyOrders = TryCatch(async (req: AuthenticatedRequest, res) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });

    const orders = await Order.find({
        userId: req.user._id.toString(),
        paymentStatus: "paid",
    }).sort({ createdAt: -1 });

    res.json({ orders });
});

export const fetchSingleOrder = TryCatch(async (req: AuthenticatedRequest, res) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.userId !== req.user._id.toString()) {
        return res.status(403).json({ message: "Not authorised to view this order" });
    }
    res.json(order);
});

// Route already protected by internalAuth middleware.
export const assignRiderToOrder = TryCatch(async (req, res) => {
    const { orderId, riderId, riderUserId, riderName, riderPhone } = req.body;

    const activeOrder = await Order.findOne({
        riderId,
        status: { $in: ["rider_assigned", "picked_up"] },
    });
    if (activeOrder) {
        return res.status(400).json({ message: "Rider already has an active order" });
    }

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.riderId != null) return res.status(400).json({ message: "Order already taken" });

    const orderUpdated = await Order.findOneAndUpdate(
        { _id: orderId, riderId: null, status: "ready_for_rider", paymentStatus: "paid" },
        { riderId, riderName, riderPhone, status: "rider_assigned" },
        { new: true }
    );

    if (!orderUpdated) {
        return res.status(400).json({ message: "Order is no longer available" });
    }

    emitToRealtime("order:rider_assigned", `user:${order.userId}`, { order: orderUpdated });
    emitToRealtime("order:rider_assigned", `restaurant:${order.restaurantId}`, { order: orderUpdated });

    res.json({ message: "Rider assigned successfully", success: true, order: orderUpdated });
});

// Route already protected by internalAuth middleware.
export const getCurrentOrderForRider = TryCatch(async (req, res) => {
    const { riderId } = req.query;
    if (!riderId) return res.status(400).json({ message: "Rider ID is required" });

    const order = await Order.findOne({
        riderId:String(riderId),
        status: { $in: ["rider_assigned", "picked_up"] },
    });
    res.json(order ?? null);
});

// Route already protected by internalAuth middleware.
// Orders still waiting for a rider near the given location.
export const getWaitingOrders = TryCatch(async (req, res) => {
    const latitude = Number(req.query.latitude);
    const longitude = Number(req.query.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return res.status(400).json({ message: "Location is required" });
    }

    const nearby = await Restaurant.find({
        autoLocation: {
            $near: {
                $geometry: { type: "Point", coordinates: [longitude, latitude] },
                $maxDistance: RIDER_RADIUS_METERS,
            },
        },
    }).select("_id");

    const orders = await Order.find({
        restaurantId: { $in: nearby.map((r) => r._id.toString()) },
        status: "ready_for_rider",
        riderId: null,
        paymentStatus: "paid",
    })
        .sort({ createdAt: 1 })
        .limit(10)
        .select("_id restaurantName riderAmount");

    res.json({ orders });
});

// Route already protected by internalAuth middleware.
export const updateOrderStatusRider = TryCatch(async (req, res) => {
    const { orderId, riderId } = req.body;
    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (!riderId || order.riderId !== riderId) {
      return res.status(403).json({ message: "This order is not assigned to you" });
    }

    if (order.status === "rider_assigned") {
        order.status = "picked_up";
        await order.save();
        emitToRealtime("order:update", `restaurant:${order.restaurantId}`, order);
        emitToRealtime("order:update", `user:${order.userId}`, { order });
        return res.json({ message: "Order picked up — heading to customer" });
    }

    if (order.status === "picked_up") {
        order.status = "delivered";
        await order.save();
        emitToRealtime("order:update", `restaurant:${order.restaurantId}`, order);
        emitToRealtime("order:update", `user:${order.userId}`, { order });

        try {
            await axios.patch(
                `${process.env.RIDER_SERVICE}/api/rider/internal/reset/${order.riderId}`,
                {},
                { headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY } }
            );
        } catch {
            console.warn("Could not reset rider availability after delivery");
        }

        return res.json({ message: "Order delivered successfully" });
    }

    return res.status(400).json({ message: "Order status cannot be updated from its current state" });
});

export const getRestaurantSales = TryCatch(async (req: AuthenticatedRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ message: "Unauthorized" });

    const restaurant = await Restaurant.findOne({ ownerId: user._id });
    if (!restaurant) return res.status(404).json({ message: "Restaurant not found" });

    const restaurantId = restaurant._id.toString();

    const [summary] = await Order.aggregate([
        { $match: { restaurantId, paymentStatus: "paid" } },
        {
            $group: {
                _id: null,
                totalRevenue: { $sum: "$totalAmount" },
                totalOrders: { $sum: 1 },
                avgOrderValue: { $avg: "$totalAmount" },
            },
        },
    ]);

    const statusBreakdown = await Order.aggregate([
        { $match: { restaurantId, paymentStatus: "paid" } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);

    const recentOrders = await Order.find({ restaurantId, paymentStatus: "paid" })
        .sort({ createdAt: -1 })
        .limit(5)
        .select("_id status totalAmount items createdAt");

    res.json({
        totalRevenue: summary?.totalRevenue ?? 0,
        totalOrders: summary?.totalOrders ?? 0,
        avgOrderValue: summary?.avgOrderValue ? +summary.avgOrderValue.toFixed(2) : 0,
        statusBreakdown,
        recentOrders,
    });
});