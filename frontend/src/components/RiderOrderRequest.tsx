import { useState } from "react";
import { riderService } from "../main";
import toast from "react-hot-toast";
import axios from "axios";

interface Props{
    order:{_id:string; restaurantName:string; riderAmount:number};
    onAccepted:()=>void;
}
const RiderOrderRequest = ({order, onAccepted}:Props) => {
    const [accepting, setAccepting]=useState(false);
    const acceptOrder=async()=>{
        try {
            await axios.post(`${riderService}/api/rider/accept/${order._id}`,
                {},
                {
                    headers:{Authorization:`Bearer ${localStorage.getItem("token")}`},
                }
            );
            toast.success("Order Accepted");
            onAccepted();
        } catch (error:any) {
            toast.error(error.response?.data?.message || "Could not accept order");
            onAccepted();
        }finally{
            setAccepting(false);
        }
    };
    return (
    <div className="rounded-xl bg-white p-4 shadow-sm border border-green-300 space-y-3">
        <p className="text-center text-xs font-semibold text-green-600">
            New Delivery Request
        </p>
        <p className="text-sm text-gray-600">
            Pickup: <b>{order.restaurantName}</b>
        </p>
        <p className="text-sm text-gray-600">
            Your earning: <b>₹{order.riderAmount}</b>
        </p>
        <button disabled={accepting} 
        onClick={acceptOrder}
        className="w-full rounded-lg bg-green-600 py-2 text-sm font-semibold  text-white hover:bg-green-700 disabled:opacity-50">
            {accepting? "Accepting...":"Accept order"}
        </button>
      
    </div>
  )
}

export default RiderOrderRequest
