export type Dish = {
  id: string;
  name: string;
  description: string;
  category: string;
  priceCents: number;
  soldOut: boolean;
};
export type Order = {
  status?: "待制作" | "制作中" | "已出餐" | "已完成" | "已取消";
  trackingHash?: string;
  id: string;
  time: string;
  table: string;
  takeaway: boolean;
  memberId?: string;
  items: (Dish & { qty: number })[];
  amountCents: number;
  done: boolean;
};
export type Entry = {
  cancelled?: boolean;
  id: string;
  date: string;
  kind: "income" | "expense";
  label: string;
  amountCents: number;
  portions: number;
};
export type Member = {
  guestHash?: string;
  id: string;
  name: string;
  visits: number;
  birthMonth: number;
  points: number;
  channel: "站内信" | "短信";
  consent: boolean;
  unsubscribed: boolean;
  couponUsed: boolean;
};
export type Review = {
  id: string;
  dish: string;
  text: string;
  expected?: "好评" | "中评" | "差评";
  status: "NEW" | "DRAFT" | "CONFIRMED_SENT";
  reply: string;
};
export type DB = {
  audit?: {
    time: string;
    actor: Role;
    action: string;
    target: string;
    detail: string;
  }[];
  requests?: Record<string, { message: string; payload: string }>;
  menu: Dish[];
  orders: Order[];
  entries: Entry[];
  members: Member[];
  logs: string[];
  reviews: Review[];
};
export type Role = "owner" | "cashier" | "kitchen" | "guest";
export type Props = {
  role?: Role;
  team?: { cashier: string; kitchen: string };
  backupTime?: string;
  db: DB;
  act: (body: Record<string, unknown>) => Promise<boolean>;
  guest: boolean;
  url: string;
};
