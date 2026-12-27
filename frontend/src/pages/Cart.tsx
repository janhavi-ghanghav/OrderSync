import { Link } from 'react-router-dom';
import { confirmDialog } from '../components/confirmDialog';
import { useEffect, useState } from 'react'
import { useAppData } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import type { ICart, IMenuItem, IRestaurant } from '../types';
import { restaurantService } from '../main';
import { toast } from 'react-hot-toast';
import axios from 'axios';
import { VscLoading } from 'react-icons/vsc';
import { BiMinus, BiPlus } from 'react-icons/bi';
import { TbTrash } from 'react-icons/tb';

const Cart = () => {
  const { cart, subTotal, quantity, fetchCart } = useAppData();
  const navigate = useNavigate();
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);
  const [clearingCart, setClearingCart] = useState(false);

  // Refresh so availability and deleted dishes are up to date
  useEffect(() => {
    fetchCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!cart || cart.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">Your cart is empty</h1>
        <p className="text-sm text-gray-500">Add a dish and it will show up here.</p>
        <Link to="/" className="rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white">Browse restaurants</Link>
      </div>
    );
  }

  const restaurant = cart[0].restaurantId as IRestaurant;
  const hasUnavailable = cart.some((c: ICart) => !(c.itemId as IMenuItem).isAvailable);
  const canCheckout = restaurant.isOpen && !hasUnavailable;
  const deliveryFee = subTotal < 250 ? 49 : 0;
  const platformFee = 7;
  const grandTotal = subTotal + deliveryFee + platformFee;

  const increaseQty = async (itemId: string) => {
    try {
      setLoadingItemId(itemId);
      await axios.put(
        `${restaurantService}/api/cart/inc`,
        { itemId },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      await fetchCart();
    } catch (error) {
      toast.error('Failed to increase quantity');
    } finally {
      setLoadingItemId(null);
    }
  };

  const decreaseQty = async (itemId: string) => {
    try {
      setLoadingItemId(itemId);
      await axios.put(
        `${restaurantService}/api/cart/dec`,
        { itemId },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      await fetchCart();
    } catch (error) {
      toast.error('Failed to decrease quantity');
    } finally {
      setLoadingItemId(null);
    }
  };

  const clearCart = async () => {
    if (!(await confirmDialog("Clear your cart?", "Clear cart"))) return;
    try {
      setClearingCart(true);
      await axios.delete(
        `${restaurantService}/api/cart/clear`,
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );
      await fetchCart();
    } catch (error) {
      toast.error('Failed to clear cart');
    } finally {
      setClearingCart(false);
    }
  };

  const checkout = () => { navigate('/checkout'); };

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-24 sm:pb-6 space-y-4">
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h1 className="text-2xl font-bold">{restaurant.name}</h1>
        <p className="text-gray-500 text-sm">{restaurant.autoLocation.formattedAddress}</p>
      </div>
      {canCheckout && (
        <button onClick={checkout} className="fixed inset-x-4 bottom-4 z-20 flex justify-between rounded-lg bg-brand px-4 py-3 font-semibold text-white shadow-lg sm:hidden">
          <span>Checkout</span><span>₹{grandTotal}</span>
        </button>
      )}
      <div className="space-y-4">
        {cart.map((cartItem: ICart) => {
          const item = cartItem.itemId as IMenuItem;
          const isLoading = loadingItemId === item._id;
          return (
            <div key={item._id} className="flex items-center rounded-xl bg-white p-4 shadow-sm">
              <img src={item.image} alt="" className="h-20 w-20 object-cover rounded-md" />
              <div className="flex-1 px-2">
                <h3 className="font-semibold">{item.name}</h3>
                <p className="text-sm text-gray-500">₹{item.price} each</p>
                {!item.isAvailable && (
                  <p className="text-sm font-semibold text-red-600">Not available. Remove it to check out.</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  className="flex size-11 items-center justify-center rounded-full border hover:bg-gray-100 disabled:opacity-50"
                  disabled={isLoading}
                  aria-label={`Remove one ${item.name}`}
                  onClick={() => decreaseQty(item._id)}
                >
                  {isLoading ? <VscLoading size={16} className="animate-spin" /> : <BiMinus size={16} />}
                </button>
                <span className="font-medium">{cartItem.quantity}</span>
                <button
                  className="flex size-11 items-center justify-center rounded-full border hover:bg-gray-100 disabled:opacity-50"
                  disabled={isLoading || !item.isAvailable}
                  aria-label={`Add one ${item.name}`}
                  onClick={() => increaseQty(item._id)}
                >
                  {isLoading ? <VscLoading size={16} className="animate-spin" /> : <BiPlus size={16} />}
                </button>
              </div>
              <p className="w-20 text-right font-medium">₹{item.price * cartItem.quantity}</p>
            </div>
          );
        })}
      </div>
      <div className="rounded-xl bg-white p-4 shadow-sm">
        <div className="flex justify-between font-semibold">
          <span>Total Items:</span>
          <span>{quantity}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>Subtotal:</span>
          <span>₹{subTotal}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>Delivery Fee:</span>
          <span>₹{deliveryFee}</span>
        </div>
        <div className="flex justify-between font-semibold">
          <span>Platform Fee:</span>
          <span>₹{platformFee}</span>
        </div>
        {subTotal < 250 && (
          <p className="mt-2 text-sm text-gray-500">
            Add items worth ₹{250 - subTotal} more for free delivery
          </p>
        )}
        <div className="flex justify-between text-base font-semibold border-t pt-2">
          <span>Grand Total</span>
          <span>₹{grandTotal}</span>
        </div>
        <button
          onClick={checkout}
          className={`mt-3 w-full rounded-lg bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark ${
            !canCheckout ? "opacity-50 cursor-not-allowed" : ""
          }`}
          disabled={!canCheckout}
        >
          {!restaurant.isOpen ? "Restaurant is Closed" : hasUnavailable ? "Remove unavailable items" : "Proceed to Checkout"}
        </button>
        <button
          onClick={clearCart}
          disabled={clearingCart}
          className="mt-3 w-full rounded-lg bg-[#222222] py-3 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
        >
          Clear Cart <TbTrash size={16} className="inline" />
        </button>
      </div>
    </div>
  );
};

export default Cart;
