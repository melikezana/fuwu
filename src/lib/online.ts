import NetInfo from "@react-native-community/netinfo";
import { useEffect, useState } from "react";

/** Cihazın internet bağlantısı var mı? Belirsizken (ilk an) true; bant yalnızca kesin kopukta çıkar. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener((state) => setOnline(state.isConnected !== false && state.isInternetReachable !== false)), []);
  return online;
}
