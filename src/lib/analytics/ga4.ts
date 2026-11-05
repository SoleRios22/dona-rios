export const GA4_ID = "G-YQDBHN7CBT";

type Gtag = (...args: unknown[]) => void;

const publicPages: Record<string, string> = {
  "/": "Inicio",
  "/contacto": "Contacto",
  "/sobre-nosotros": "Sobre nosotros",
  "/guias": "Guías",
  "/privacidad": "Privacidad",
  "/terminos": "Términos",
  "/carrito": "Carrito",
  "/favoritos": "Favoritos",
};

// Never forward arbitrary paths, query strings, hashes, titles or customer IDs.
export function publicPage(pathname: string) {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  if (Object.hasOwn(publicPages, path)) {
    return { path, title: publicPages[path] };
  }
  if (/^\/producto\/[^/]+$/.test(path)) {
    return { path: "/producto/[slug]", title: "Producto" };
  }
  if (/^\/categoria\/[^/]+$/.test(path)) {
    return { path: "/categoria/[tag]", title: "Categoría" };
  }
  return null;
}

export function referrerOrigin(referrer: string) {
  try {
    const url = new URL(referrer);
    return /^https?:$/.test(url.protocol) ? url.origin : "";
  } catch {
    return "";
  }
}

export function createPageTracker(gtag: Gtag, origin: string, referrer: string) {
  let lastPath: string | null = null;
  let previousLocation = referrerOrigin(referrer);
  let initialized = false;

  return (pathname: string) => {
    const page = publicPage(pathname);
    if (!page) {
      lastPath = null;
      previousLocation = "";
      // Keep background engagement events free of sensitive page metadata.
      if (initialized) gtag("set", { page_location: origin + "/", page_title: "Doña Ríos", page_referrer: "" });
      return;
    }
    const metadata = {
      page_location: origin + page.path,
      page_title: page.title + " | Doña Ríos",
      page_referrer: previousLocation,
    };
    if (!initialized) {
      gtag("consent", "default", {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
      gtag("js", new Date());
      gtag("config", GA4_ID, {
        ...metadata,
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      initialized = true;
    }
    // Strict Mode and repeated renders must not produce additional pageviews.
    // Use the actual pathname so navigation between two products still counts.
    if (lastPath === pathname) return;
    gtag("set", metadata);
    gtag("event", "page_view", { ...metadata, send_to: GA4_ID });
    lastPath = pathname;
    previousLocation = metadata.page_location;
  };
}
