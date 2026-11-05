import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import "@fontsource/fraunces/latin-400.css";
import "@fontsource/fraunces/latin-600.css";
import "@fontsource/fraunces/latin-600-italic.css";

import "@fontsource/work-sans/latin-400.css";
import "@fontsource/work-sans/latin-500.css";
import "@fontsource/work-sans/latin-600.css";
import "@fontsource/work-sans/latin-700.css";

import "@fontsource/caveat/latin-600.css";
import "./globals.css";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import JsonLd from "@/components/JsonLd";
import { SITE_URL, SITE_NAME, SITE_DESCRIPTION, BUSINESS } from "@/lib/constants";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | Río Cuarto`,
    template: `%s | Doña Ríos`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "keto Río Cuarto",
    "low carb Río Cuarto",
    "productos sin gluten Río Cuarto",
    "almacén saludable Río Cuarto",
    "dietética online Río Cuarto",
    "comida sin azúcar Río Cuarto",
    "tienda saludable Río Cuarto",
    "envío Río Cuarto",
    "comprar keto online Argentina",
    "productos low carb Argentina",
  ],
  authors: [{ name: "Doña Ríos" }],
   openGraph: {
    type: "website",
    locale: "es_AR",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
other: {
  "geo.region": "AR-X",
  "geo.placename": "Río Cuarto",
},
  verification: {
    other: {
      "facebook-domain-verification": "7rmiekwbhxeq4qqa0a4bz5ph3pizet",
    },
  },
};

// Datos estructurados de negocio local: ayudan tanto al SEO tradicional (Google)
// como a los buscadores/asistentes con IA a entender qué es Doña Ríos, dónde opera
// y cómo contactarla, sin inventar un domicilio físico que no existe (es 100% online).
const localBusinessJsonLd = {
  "@context": "https://schema.org",
  "@type": ["GroceryStore", "LocalBusiness"],
  name: BUSINESS.name,
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  telephone: `+${BUSINESS.whatsapp}`,
  image: `${SITE_URL}/opengraph-image.png`,
  areaServed: {
    "@type": "City",
    name: BUSINESS.city,
    containedInPlace: { "@type": "AdministrativeArea", name: BUSINESS.region },
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: BUSINESS.city,
    addressRegion: BUSINESS.region,
    addressCountry: BUSINESS.country,
  },
 
  sameAs: [`https://instagram.com/${BUSINESS.instagram}`],
  priceRange: "$$",
  paymentAccepted: "Efectivo, Transferencia bancaria, Mercado Pago, Tarjeta de débito/crédito",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-cream text-forest">
        <JsonLd data={localBusinessJsonLd} />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <Analytics />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
