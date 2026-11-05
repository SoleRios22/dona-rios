"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { createPageTracker, GA4_ID, publicPage } from "@/lib/analytics/ga4";

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: (...args: unknown[]) => void;
    "ga-disable-G-YQDBHN7CBT"?: boolean;
  }
}

export default function GoogleAnalytics() {
  const pathname = usePathname();
  const tracker = useRef<ReturnType<typeof createPageTracker> | null>(null);
  const isPublic = pathname !== null && publicPage(pathname) !== null;

  useEffect(() => {
    if (pathname === null) return;
    window["ga-disable-G-YQDBHN7CBT"] = !isPublic;
    if (!tracker.current) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () {
        // Google's command queue uses Arguments objects.
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      tracker.current = createPageTracker(window.gtag, window.location.origin, document.referrer);
    }
    tracker.current(pathname);
  }, [pathname, isPublic]);

  // Initialize the queue before loading Google, including on a slow connection.
  // Private entry pages never load the Google script.
  return isPublic ? (
    <Script
      id="dona-rios-ga4"
      src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`}
      referrerPolicy="origin"
      strategy="afterInteractive"
    />
  ) : null;
}
