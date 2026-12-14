import type { Enums } from "@/types/database";

export type BookingStatus = Enums<"booking_status">;

export const BOOKING_LABEL: Record<BookingStatus, string> = {
  not_booked: "未予約",
  booked: "予約済み",
  not_needed: "予約不要",
};

/** キャンプ場・予約の情報（行がなければ空） */
export type QuestSite = {
  address: string | null;
  phone: string | null;
  bookingStatus: BookingStatus;
  bookedBy: string | null;
  bookingRef: string | null;
  price: string | null;
  siteNo: string | null;
  checkIn: string | null;
  checkOut: string | null;
  notes: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

export const EMPTY_SITE: QuestSite = {
  address: null,
  phone: null,
  bookingStatus: "not_booked",
  bookedBy: null,
  bookingRef: null,
  price: null,
  siteNo: null,
  checkIn: null,
  checkOut: null,
  notes: null,
  updatedBy: null,
  updatedAt: null,
};

/** Google マップで探すリンク（住所があれば住所、なければ名前） */
export function mapUrl(name: string, address: string | null): string {
  const query = address?.trim() || name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
