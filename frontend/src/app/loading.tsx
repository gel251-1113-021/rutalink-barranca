export default function Loading() {
  return (
    <div className="min-h-[100dvh] w-full bg-canvas text-ink flex flex-col items-center justify-center gap-3 p-6">
      <div className="w-12 h-12 rounded-2xl bg-brand text-white font-extrabold text-xl flex items-center justify-center shadow-sm">
        R
      </div>
      <div className="text-base font-semibold text-ink">RutaLink Perú</div>
      <div className="text-sm text-muted">Cargando entorno cartográfico…</div>
    </div>
  );
}
