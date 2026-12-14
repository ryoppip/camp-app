import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_SITE, type QuestSite } from "@/lib/site";

/** クエストのキャンプ場・予約の情報（まだ何も書かれていなければ空） */
export const getQuestSite = cache(async (questId: string): Promise<QuestSite> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quest_sites")
    .select(
      "address, phone, booking_status, booked_by, booking_ref, price, site_no, check_in, check_out, notes, updated_by, updated_at",
    )
    .eq("quest_id", questId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_SITE;
  return {
    address: data.address,
    phone: data.phone,
    bookingStatus: data.booking_status,
    bookedBy: data.booked_by,
    bookingRef: data.booking_ref,
    price: data.price,
    siteNo: data.site_no,
    checkIn: data.check_in,
    checkOut: data.check_out,
    notes: data.notes,
    updatedBy: data.updated_by,
    updatedAt: data.updated_at,
  };
});
