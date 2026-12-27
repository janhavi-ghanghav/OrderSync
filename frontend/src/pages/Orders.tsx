import { useEffect, useState } from "react";
import type { IOrder } from "../types";
import { restaurantService } from "../main";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketContext";

 
import axios from "axios";
import { EmptyState, Skeleton } from "../components/ui";
import { statusLabel } from "../components/OrderTimeline";

const ACTIVE_STATUSES=[
    "placed",
    "accepted",
    "preparing",
    "ready_for_rider",
    "rider_assigned",
    "picked_up",
];
const Orders=()=>{
    const [orders,setOrders]=useState<IOrder[]>([]);
    const [loading, setLoading]=useState(true)
    const [failed, setFailed]=useState(false)
    const navigate=useNavigate()
    const {socket}=useSocket()

    const fetchOrders=async()=>{
        try{
            const {data}=await axios.get(`${restaurantService}/api/order/my`,{
                headers:{
                    Authorization: `Bearer ${localStorage.getItem("token")}`,
                },
            });
            setOrders(data.orders || []);
            setFailed(false);
        }catch(error){
            console.error(error);
            setFailed(true);
        }finally{
            setLoading(false);
        }
    };
    useEffect(()=>{
        fetchOrders();
    },[]);
    useEffect(()=>{
        if(!socket)return;
        const onOrderUpdate=()=>{
            fetchOrders();
        };
        socket.on("order:update",onOrderUpdate);
        socket.on("order:rider_assigned",onOrderUpdate);
        return()=>{
            socket.off("order:update", onOrderUpdate);
            socket.off("order:rider_assigned",onOrderUpdate);
        }
    },[socket]);

    if(loading) return <Skeleton />;
    if(failed && orders.length===0){
        return <EmptyState title="Couldn't load your orders" hint="The server may be waking up." onRetry={fetchOrders} />;
    }
    if(orders.length===0){
        return <EmptyState title="No orders yet" hint="Your orders and their live status will show here." />;
    }
    const activeOrders=orders.filter((o)=> ACTIVE_STATUSES.includes(o.status));
    const completedOrders=orders.filter((o)=>!ACTIVE_STATUSES.includes(o.status));


    return(
        <div className="mx-auto max-w-3xl px-4 py-6 space-y-6">
             <h1 className="text-2xl font-bold">Your orders</h1>
            <section className="space-y-3">
                <h2 className="text-lg font-semibold">Active orders</h2>
                {activeOrders.length===0 ? <p>No Active orders yet</p>:activeOrders.map((order)=>(
                    <OrderRow key={order._id}
                    order={order}
                    onClick={()=>navigate(`/order/${order._id}`)}
                    />
                ))}
            </section>
            <section className="space-y-3">
                <h2 className="text-lg font-semibold">Past orders</h2>
                {completedOrders.length===0 ? <p>No Past orders</p>:completedOrders.map((order)=>(
                    <OrderRow key={order._id}
                    order={order}
                    onClick={()=>navigate(`/order/${order._id}`)}
                    />
                ))}
            </section>
        </div>
    );
};


//component order row

const OrderRow=({order,onClick,}:{order:IOrder;
    onClick:()=>void;
})=>{
    return <button type="button" onClick={onClick}
        className="block w-full rounded-xl border border-gray-200 bg-white p-4 text-left hover:border-brand">
        <span className="flex justify-between gap-3">
            <span className="font-semibold">{order.restaurantName}</span>
            <span className="font-semibold">₹{order.totalAmount}</span>
        </span>
        <span className="mt-1 block text-sm text-gray-500">
            {order.items.map((i)=>`${i.quantity} × ${i.name}`).join(", ")}
        </span>
        <span className="mt-2 block text-sm text-brand">{statusLabel(order.status)}</span>
    </button>
}

export default Orders;
