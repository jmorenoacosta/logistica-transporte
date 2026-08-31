"use client";

import type { StepDTO } from "@/lib/types";
import { fmtDate, fmtDur, fmtTime } from "@/lib/format";
import { IconCheck, IconPin, STEP_ICONS } from "./icons";

/** Cronograma de referencia de la tarea. Informativo: el avance se marca con el estado. */
export function Timeline({ steps }: { steps: StepDTO[] }) {
  const currentIdx = steps.findIndex((s) => s.status !== "completado");

  return (
    <ol className="relative">
      {steps.map((s, i) => {
        const done = s.status === "completado";
        const active = i === currentIdx;
        const Icon = STEP_ICONS[s.icon] ?? IconPin;
        const last = i === steps.length - 1;
        return (
          <li key={s.id} className="relative flex gap-3 pb-5 last:pb-0 sm:gap-4">
            {/* riel */}
            {!last && (
              <span
                className={`absolute left-[13px] top-8 h-[calc(100%-2rem)] w-px sm:left-[15px] sm:top-9 sm:h-[calc(100%-2.25rem)] ${
                  done ? "bg-go-600/70" : "border-l border-dashed border-ink-500"
                }`}
              />
            )}
            {/* nodo */}
            <span
              className={`relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-sm sm:size-8 ${
                done
                  ? "border-go-600 bg-go-600/15 text-go-400"
                  : active
                    ? "border-safety-500 bg-safety-500/15 text-safety-400"
                    : "border-ink-500 bg-ink-850 text-fog-500"
              }`}
            >
              {done ? <IconCheck className="text-[11px] sm:text-xs" strokeWidth={2.4} /> : <Icon className="text-xs sm:text-[13px]" />}
            </span>
            {/* contenido */}
            <div className={`min-w-0 flex-1 ${active ? "" : done ? "opacity-80" : "opacity-70"}`}>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h4
                  className={`min-w-0 font-display text-base font-semibold leading-tight tracking-wide sm:text-lg ${
                    active ? "text-safety-300" : "text-fog-100"
                  }`}
                >
                  {s.title}
                </h4>
                {active && (
                  <span className="rounded-sm bg-safety-500/15 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.16em] text-safety-400 sm:text-[9px]">
                    SIGUIENTE
                  </span>
                )}
              </div>
              <p className="mt-0.5 break-words text-xs leading-snug text-fog-400 sm:text-[13px]">{s.detail}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-fog-500 sm:gap-x-4 sm:text-[11px]">
                <span className="text-fog-400">
                  {fmtTime(s.startsAt)}
                  <span className="ml-1.5 text-fog-500">{fmtDate(s.startsAt)}</span>
                </span>
                <span className="flex min-w-0 items-center gap-1">
                  <IconPin className="shrink-0 text-[11px] text-safety-500/80" />
                  <span className="break-words">{s.location}</span>
                </span>
                <span className="rounded-sm border border-ink-600 bg-ink-850 px-1.5 py-px">{fmtDur(s.durationMin)}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
