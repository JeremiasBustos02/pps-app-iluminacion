import type { ReactNode } from 'react'

export function AccesoLayout({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <header className="bg-marca-700 px-6 py-6 text-white">
        <div className="mx-auto max-w-5xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">
            Municipio de Lobería · Dirección de Infraestructura
          </p>
          <p className="mt-1 text-xl font-semibold">Sistema de Alumbrado Público</p>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10">
        <div className="tarjeta w-full max-w-sm p-6 shadow-sm">
          <h1 className="text-lg font-semibold">{titulo}</h1>
          <p className="mt-1 text-sm text-suave">{subtitulo}</p>
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  )
}
