import AnnouncementBannerForm from "@/components/admin/AnnouncementBannerForm";
import { getSiteSettings } from "@/lib/actions/site-settings";

export default async function AdminSettingsPage() {
  const { settings, error } = await getSiteSettings();

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl">Configuración</h1>
        <p className="mt-1 text-sm text-forest/60">Administrá el mensaje que aparece en la parte superior de la tienda.</p>
      </div>
      {settings ? <AnnouncementBannerForm initial={settings} /> : (
        <p role="alert" className="max-w-2xl rounded-2xl border border-line bg-white p-6 text-sm text-clay">{error}</p>
      )}
    </div>
  );
}
