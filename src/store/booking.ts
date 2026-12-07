import { create } from "zustand";
import { readPref, writePref } from "@/lib/prefs";
import type { ContractInput } from "@/lib/legal/distance-contract";
import type { Slot } from "@/lib/types";

// Satın alma sepeti: hizmet → paket/usta → ekstralar → ilçe + saat → adres → ödeme.
type BookingState = {
  serviceId: string | null;
  offeringId: string | null;
  addons: Record<string, number>;
  districtId: string | null;
  slot: Slot | null;
  address: string;
  note: string;
  idempotencyKey: string | null;
  /** Ödeme adımında gösterilen ön bilgilendirme ve sözleşme metninin girdisi. */
  docs: ContractInput | null;
  setDocs: (docs: ContractInput | null) => void;
  start: (serviceId: string, offeringId: string | null) => void;
  setOffering: (offeringId: string) => void;
  setAddon: (id: string, quantity: number) => void;
  setDistrict: (id: string) => void;
  setSlot: (slot: Slot | null) => void;
  setAddress: (address: string) => void;
  setNote: (note: string) => void;
  setIdempotencyKey: (key: string | null) => void;
  reset: () => void;
};

const empty = { serviceId: null, offeringId: null, addons: {}, slot: null, idempotencyKey: null, note: "", docs: null };

export const useBooking = create<BookingState>((set) => ({
  ...empty,
  // İlçe ve adres cihazda hatırlanır; bir sonraki siparişte hazır gelir.
  districtId: readPref<string | null>("districtId", null),
  address: readPref<string>("address", ""),
  start: (serviceId, offeringId) => set((s) => (s.serviceId === serviceId ? { offeringId: offeringId ?? s.offeringId } : { ...empty, serviceId, offeringId })),
  setOffering: (offeringId) => set({ offeringId, slot: null, idempotencyKey: null }),
  setAddon: (id, quantity) =>
    set((s) => {
      const addons = { ...s.addons };
      if (quantity > 0) addons[id] = quantity;
      else delete addons[id];
      return { addons, idempotencyKey: null };
    }),
  setDistrict: (districtId) => { writePref("districtId", districtId); set({ districtId, slot: null, idempotencyKey: null }); },
  setSlot: (slot) => set({ slot, idempotencyKey: null }),
  setAddress: (address) => { writePref("address", address); set({ address, idempotencyKey: null }); },
  setNote: (note) => set({ note: note.slice(0, 500), idempotencyKey: null }),
  setIdempotencyKey: (idempotencyKey) => set({ idempotencyKey }),
  setDocs: (docs) => set({ docs }),
  // İlçe ve adres bir sonraki sipariş için hatırlanır.
  reset: () => set({ ...empty }),
}));
