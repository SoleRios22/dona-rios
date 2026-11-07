export default function AnnouncementBanner({ enabled, text }: { enabled: boolean; text: string }) {
  if (!enabled || !text.trim()) return null;

  return (
    <div data-announcement-banner className="bg-avocado-dark text-cream">
      <p className="mx-auto max-w-[1180px] whitespace-pre-wrap break-words px-4 py-2 text-center text-xs font-medium leading-relaxed [overflow-wrap:anywhere] sm:px-6 sm:text-sm md:px-8">
        {text.trim()}
      </p>
    </div>
  );
}
