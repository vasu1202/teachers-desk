import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminStats } from "./student.functions";

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

export function AdminDashboard() {
  const load = useServerFn(getAdminStats);
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => load() });
  if (stats.isPending) return <p className="text-sm">Loading dashboard…</p>;
  if (stats.isError || !stats.data) return <p className="text-sm">The dashboard could not load.</p>;
  const d = stats.data;
  const cards: [string, string][] = [
    ["Registered users", String(d.users)],
    ["New this month", String(d.newThisMonth)],
    ["Active subscribers", String(d.activeSubscribers)],
    ["Users with mobile", String(d.withMobile)],
    ["Total earnings", rupees(d.earningsPaise)],
    ["Earnings this month", rupees(d.earningsThisMonthPaise)],
    ["Paid orders", String(d.paidOrders)],
  ];
  return (
    <div className="grid grid-cols-2 gap-3">
      {cards.map(([label, value]) => (
        <div key={label} className="rounded-md border p-3">
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="mt-1 font-serif text-2xl">{value}</div>
        </div>
      ))}
    </div>
  );
}
