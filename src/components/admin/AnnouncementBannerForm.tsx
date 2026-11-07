"use client";

import { useState, useTransition } from "react";
import AnnouncementBanner from "@/components/layout/AnnouncementBanner";
import { saveSiteSettings } from "@/lib/actions/site-settings";
import type { SiteSettings } from "@/types/database";

export default function AnnouncementBannerForm({ initial }: { initial: SiteSettings }) {
  const [enabled, setEnabled] = useState(initial.banner_enabled);
  const [text, setText] = useState(initial.banner_text);
  const [saving, startSaving] = useTransition();
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    startSaving(async () => {
      try {
        const result = await saveSiteSettings({ banner_enabled: enabled, banner_text: text });
        if (!result.error) setText(text.trim());
        setMessage({ text: result.error ?? "Configuración guardada.", ok: !result.error });
      } catch {
        setMessage({ text: "No se pudo guardar. Revisá tu conexión e intentá nuevamente.", ok: false });
      }
    });
  }

  return (
    <form onSubmit={handleSave} className="max-w-2xl rounded-2xl border border-line bg-white p-5 sm:p-7">
      <fieldset disabled={saving} className="min-w-0 space-y-6 disabled:opacity-70">
        <legend className="mb-5 font-display text-xl">Banner del header</legend>
        <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => { setEnabled(event.target.checked); setMessage(null); }}
            className="mt-0.5 h-4 w-4 accent-avocado-dark"
          />
          <span>Activar banner<span className="mt-1 block font-normal text-forest/60">Al desactivarlo, el texto guardado se conserva.</span></span>
        </label>

        <div>
          <label htmlFor="banner-text" className="mb-2 block text-sm font-semibold">Texto del banner</label>
          <textarea
            id="banner-text"
            name="banner_text"
            value={text}
            maxLength={160}
            rows={3}
            onChange={(event) => { setText(event.target.value); setMessage(null); }}
            aria-describedby="banner-text-help banner-text-count"
            className="w-full resize-y rounded-xl border border-line bg-cream/40 px-4 py-3 text-sm focus:border-avocado-dark focus:outline-none focus:ring-2 focus:ring-avocado-dark/20"
          />
          <div className="mt-2 flex items-start justify-between gap-3 text-xs text-forest/60">
            <p id="banner-text-help">Solo texto, sin HTML. El banner se muestra cuando está activado y tiene texto.</p>
            <span id="banner-text-count" className="shrink-0 tabular-nums">{text.length}/160</span>
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold">Vista previa</h2>
          {enabled && text.trim() ? (
            <div className="overflow-hidden rounded-xl"><AnnouncementBanner enabled={enabled} text={text} /></div>
          ) : (
            <p className="rounded-xl bg-cream-2 p-4 text-sm text-forest/70">El banner está oculto y no ocupará espacio en el header.</p>
          )}
          <p className="mt-2 text-xs text-forest/60">Los cambios se publican al guardar.</p>
        </div>
      </fieldset>

      {message && <p role={message.ok ? "status" : "alert"} className={`mt-5 text-sm ${message.ok ? "text-avocado-dark" : "text-clay"}`}>{message.text}</p>}
      <button type="submit" disabled={saving} className="mt-6 rounded-full bg-avocado px-6 py-3 text-sm font-semibold text-cream shadow-[0_4px_0_var(--color-avocado-dark)] disabled:cursor-wait disabled:opacity-60">
        {saving ? "Guardando…" : "Guardar configuración"}
      </button>
    </form>
  );
}
