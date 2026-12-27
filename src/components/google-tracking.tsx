import { useEffect } from "react";
import { canTrack, onConsentChange, applySignals } from "@/lib/consent";

// Keep the existing Ads destination; GTM IDs are containers, not gtag destinations.
export function GoogleTracking() {
  useEffect(() => {
    let disposed = false;
    const sync = async () => {
      const [advertising, analytics] = await Promise.all([canTrack("advertising"), canTrack("analytics")]);
      if (disposed) return;
      applySignals("advertising", advertising ? "granted" : "denied");
      applySignals("analytics", analytics ? "granted" : "denied");
      const google = window as unknown as { dataLayer: unknown[]; gtag?: (...args: unknown[]) => void };
      if (advertising && !document.getElementById("boxbot-google-ads")) {
        google.gtag?.("set", "developer_id.dZjgwMW", true);
        google.gtag?.("js", new Date());
        google.gtag?.("config", "AW-18590209343");
        const script = document.createElement("script");
        script.id = "boxbot-google-ads";
        script.async = true;
        script.src = "https://www.googletagmanager.com/gtag/js?id=AW-18590209343";
        document.head.appendChild(script);
      }
      // Unknown container contents must not bypass either purpose's refusal.
      if (advertising && analytics && !document.getElementById("boxbot-google-tag-manager")) {
        google.dataLayer = google.dataLayer || [];
        google.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
        const script = document.createElement("script");
        script.id = "boxbot-google-tag-manager";
        script.async = true;
        script.src = "https://www.googletagmanager.com/gtm.js?id=GTM-WZZDNQDB";
        document.head.appendChild(script);
      }
    };
    void sync();
    const unsubscribe = onConsentChange(() => { void sync(); });
    return () => { disposed = true; unsubscribe(); };
  }, []);
  return null;
}