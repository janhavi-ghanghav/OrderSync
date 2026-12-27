import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import type { IOrder } from "../types";
import axios from "axios";
import { restaurantService } from "../main";
import OrderTimeline from "../components/OrderTimeline";
import { Card, EmptyState, Skeleton } from "../components/ui";
import UserOrderMap from "../components/UserOrderMap";

const OrderPage = () => {
    const { id } = useParams();
    const { socket } = useSocket();

    const [order, setOrder] = useState<IOrder | null>(null);
    const [loading, setLoading] = useState(true);
    const [riderLocation, setRiderLocation] = useState<[number, number] | null>(null);

    const [failed, setFailed] = useState(false);

    const fetchOrder = async () => {
        try {
            const { data } = await axios.get(`${restaurantService}/api/order/${id}`, {
                headers: {
                    Authorization: `Bearer ${localStorage.getItem("token")}`,
                },
            });
            setOrder(data);
            setFailed(false);
        } catch (error) {
            console.error(error);
            setFailed(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrder();
    }, [id]);

    useEffect(() => {
        if (!socket) return;
        const onOrderUpdate = () => {
            fetchOrder();
        };
        socket.on("order:update", onOrderUpdate);
        socket.on("order:rider_assigned", onOrderUpdate);
        return () => {
            socket.off("order:update", onOrderUpdate);
            socket.off("order:rider_assigned", onOrderUpdate);
        };
    }, [socket]);

    useEffect(() => {
        if (!socket) return;
        const onRiderLocation = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
            console.log("Rider Location:", latitude, longitude);
            setRiderLocation([latitude, longitude]);
        };
        socket.on("rider:location", onRiderLocation);
        return () => {
            socket.off("rider:location", onRiderLocation);
        };
    }, [socket]);

    if (loading) return <Skeleton />;

    if (!order) {
        return failed ? (
            <EmptyState title="Couldn't load this order" hint="The server may be waking up." onRetry={fetchOrder} />
        ) : (
            <EmptyState title="Order not found" hint="Check your orders list for the right one." />
        );
    }

    return (
        <div className="mx-auto max-w-3xl px-4 py-6 space-y-4">
            <div>
                <h1 className="text-2xl font-bold">Order #{order._id.slice(-6)}</h1>
                <p className="text-sm text-gray-500">{order.restaurantName}</p>
            </div>
            <Card>
                <OrderTimeline status={order.status} />
                {order.riderName && order.status !== "delivered" && order.status !== "cancelled" && (
                    <p className="mt-4 border-t pt-3 text-sm">
                        Your rider: <span className="font-semibold">{String(order.riderName)}</span>
                        {order.riderPhone && <a className="ml-3 text-brand underline" href={`tel:${order.riderPhone}`}>Call</a>}
                    </p>
                )}
            </Card>
            <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
                <h2 className="text-lg font-semibold">Items</h2>
                {order.items.map((item, i) => (
                    <div className="flex justify-between text-sm" key={i}>
                        <span>{item.name} x {item.quantity}</span>
                        <span>₹{item.price * item.quantity}</span>
                    </div>
                ))}
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-1">
                <h2 className="text-lg font-semibold">Delivery address</h2>
                <p className="text-sm text-gray-600">{order.deliveryAddress.formattedAddress}</p>
                <p className="text-sm text-gray-600">Mobile: {order.deliveryAddress.mobile}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
                <div className="flex justify-between text-sm">
                    <span>SubTotal</span><span>₹{order.subtotal}</span>
                </div>
                <div className="flex justify-between text-sm">
                    <span>Delivery Fee</span><span>₹{order.deliveryFee}</span>
                </div>
                <div className="flex justify-between text-sm">
                    <span>Platform Fee</span><span>₹{order.platformFee}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold border-t pt-2">
                    <span>Total</span><span>₹{order.totalAmount}</span>
                </div>
                <p className="text-xs text-gray-500">Payment Method: {order.paymentMethod}</p>
                <p className="text-xs text-gray-500">Payment Status: {order.paymentStatus}</p>
            </div>
            {(order.status === "rider_assigned" || order.status === "picked_up") && (
                riderLocation ? (
                    <UserOrderMap
                        riderLocation={riderLocation}
                        deliveryLocation={[order.deliveryAddress.latitude!, order.deliveryAddress.longitude!]}
                    />
                ) : (
                    <p className="text-sm text-gray-500">Waiting for rider location...</p>
                )
            )}
        </div>
    );
};

export default OrderPage;
