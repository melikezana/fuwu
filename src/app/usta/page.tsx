import { redirect } from "next/navigation";

// Ustaya söylenecek tek adres: fuwu.com.tr/usta → Fuwi usta başvurusu.
export default function UstaShortLink() {
  redirect("/?fuwi=usta");
}
