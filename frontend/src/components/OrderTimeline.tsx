import type { IOrder } from "../types";

const STEPS: [IOrder["status"], string][] = [
  ["placed", "Order placed"],
  ["accepted", "Accepted by restaurant"],
  ["preparing", "Being prepared"],
  ["ready_for_rider", "Ready for pickup"],
  ["rider_assigned", "Rider assigned"],
  ["picked_up", "On the way"],
  ["delivered", "Delivered"],
];

export const statusLabel = (status: IOrder["status"]) =>
  STEPS.find(([key]) => key === status)?.[1] ?? "Cancelled";

const OrderTimeline = ({ status }: { status: IOrder["status"] }) => {
  if (status === "cancelled") {
    return <p className="rounded-lg bg-red-50 p-3 font-semibold text-brand">This order was cancelled.</p>;
  }
  const current = STEPS.findIndex(([key]) => key === status);
  return (
    <ol aria-label="Order progress">
      {STEPS.map(([key, label], i) => {
        const done = i <= current;
        return (
          <li key={key} aria-current={i === current ? "step" : undefined} className="relative flex gap-3 pb-4 last:pb-0">
            {i < STEPS.length - 1 && (
              <span className={`absolute left-[7px] top-4 h-full w-0.5 ${i < current ? "bg-brand" : "bg-gray-200"}`} />
            )}
            <span className={`relative mt-0.5 size-4 shrink-0 rounded-full border-2 ${done ? "border-brand bg-brand" : "border-gray-300 bg-white"} ${i === current && status !== "delivered" ? "ring-4 ring-red-100" : ""}`} />
            <span className={`text-sm ${i === current ? "font-semibold" : done ? "" : "text-gray-400"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default OrderTimeline;
