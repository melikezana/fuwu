import { create } from "zustand";
import { demoCatalog, loadCatalog, type Catalog } from "@/lib/catalog";

type CatalogState = {
  catalog: Catalog | null;
  status: "idle" | "loading" | "ready" | "error";
  load: (force?: boolean) => Promise<void>;
};

export const useCatalog = create<CatalogState>((set, get) => ({
  catalog: null,
  status: "idle",
  load: async (force = false) => {
    if (!force && (get().status === "loading" || get().status === "ready")) return;
    set({ status: "loading" });
    try {
      set({ catalog: await loadCatalog(), status: "ready" });
    } catch {
      // Gerçek veri okunamazsa örnek veri gösterilmez; kullanıcı yeniden dener.
      set({ status: "error", catalog: get().catalog });
    }
  },
}));

export { demoCatalog };
