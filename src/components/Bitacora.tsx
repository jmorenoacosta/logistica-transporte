"use client";

import { useMemo } from "react";
import type { ShipmentDTO } from "@/lib/types";
import { fmtTime } from "@/lib/format";

interface Event {
  t: Date;
  code: string;
  text: string;
  kind: "create" | "step" | "done";
}

const KIND_STYLE: Record<Event["kind"], { border: string; text: string }> = {
  create: { border: "border-safety-600/60", text: "text-safety-400" },
  step: { border: "border-cyanx-400/50", text: "text-cyanx-400" },
  done: { border: "border-go-600/60", text: "text-go-400" },
};

export function Bitacora({ shipments }: { shipments: ShipmentDTO[] | null }) {
  const events = useMemo(() => {
    const list: Event[] = [];
    for (const s of shipments ?? []) {
      list.push({
        t: new Date(s.createdAt),
        code: s.code,
        text: `Orden creada por IA · ${s.originCode} → ${s.destCode}`,
        kind: "create",
      });
      for (const st of s.steps) {
        if (st.status === "completado") {
          list.push({
            t: new Date(st.startsAt),
            code: s.code,
            text: `Etapa «${st.title.toLowerCase()}» completada`,
            kind: "step",
          });
        }
      }
      if (s.status === "completado") {
        list.push({
          t: new Date(s.deliveryAt),
          code: s.code,
          text: s.destination?.trim()
            ? `Entregado en ${s.destination} · POD firmado`
            : `Recolección cerrada en ${s.origin} · evidencia firmada`,
          kind: "done",
        });
      }
    }
    return list.sort((a, b) => b.t.getTime() - a.t.getTime()).slice(0, 11);
  }, [shipments]);

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-ink-600 bg-ink-850/60 px-4 py-3">
        <span className="font-display text-lg font-bold uppercase tracking-wide text-fog-100">Bitácora de torre</span>
        <span className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.18em] text-go-400">
          <span className="dot-live inline-block size-1.5 rounded-full bg-go-400" /> EN VIVO
        </span>
      </div>

      {events.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] leading-relaxed text-fog-500">
          Sin eventos registrados. Cada orden planificada y cada etapa completada quedarán asentadas aquí.
        </p>
      ) : (
        <ul className="max-h-[430px] overflow-y-auto">
          {events.map((e, i) => {
            const st = KIND_STYLE[e.kind];
            return (
              <li key={`${e.code}-${i}`} className={`border-l-2 ${st.border} px-4 py-2.5 transition-colors hover:bg-ink-850/70`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`font-mono text-[10px] font-bold tracking-wider ${st.text}`}>{e.code}</span>
                  <span className="font-mono text-[10px] tabular-nums text-fog-500">{fmtTime(e.t)} h</span>
                </div>
                <p className="mt-0.5 text-[12.5px] leading-snug text-fog-200">{e.text}</p>
              </li>
            );
          })}
        </ul>
      )}

      <div className="border-t border-ink-600 px-4 py-2.5 font-mono text-[9.5px] tracking-[0.16em] text-fog-500">
        REGISTRO AUTOMÁTICO · NO REQUIERE CAPTURA
      </div>
    </div>
  );
}
