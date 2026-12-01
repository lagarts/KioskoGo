import type { Subscription } from '../types';

/**
 * Lógica CENTRALIZADA del período de prueba (free trial).
 * Única fuente de verdad: la usan el cálculo de estado (subscription.ts),
 * el panel de admin (AdminPage) y los textos de UI (SettingsPage).
 * No hardcodear 90/30 en otros archivos.
 */

/** Fecha de corte: cuentas creadas ANTES → 90 días (3 meses); DESPUÉS → 30 días (1 mes). */
export const FECHA_CORTE_TRIAL = new Date('2026-11-30T00:00:00-03:00');

const DIA_MS = 24 * 60 * 60 * 1000;
/** Duración para cuentas nuevas (después de la fecha de corte). */
export const DURACION_TRIAL_NUEVO_MS = 30 * DIA_MS;
/** Duración para cuentas existentes (antes de la fecha de corte). Nunca reducir. */
export const DURACION_TRIAL_LEGADO_MS = 90 * DIA_MS;

export interface TrialDates {
  trial_start?: string | null;
  trial_end?: string | null;
  created_at?: string | null;
}

/**
 * Duración del trial en milisegundos.
 * Si start/end están guardados, se usa la diferencia real (los existentes
 * conservan su período tal cual). Si faltan, se decide por FECHA_CORTE:
 * antes → 90 días, después → 30 días. Si falta created_at → 90 días
 * (nunca reducir a nadie).
 */
export function getDuracionTrialMs(sub: TrialDates): number {
  if (sub.trial_start && sub.trial_end) {
    const dur = new Date(sub.trial_end).getTime() - new Date(sub.trial_start).getTime();
    if (dur > 0) return dur;
  }
  const creada = sub.created_at ? new Date(sub.created_at).getTime() : NaN;
  if (Number.isNaN(creada) || creada < FECHA_CORTE_TRIAL.getTime()) {
    return DURACION_TRIAL_LEGADO_MS;
  }
  return DURACION_TRIAL_NUEVO_MS;
}

/**
 * Fecha de vencimiento efectiva del trial.
 * Devuelve null cuando no aplica trial (plan activo ilimitado, vencido sin
 * fecha o estados que no son trial). Solo se deriva la fecha (inicio + duración)
 * cuando hay trial activo explícito sin trial_end: fallback perezoso que
 * nunca regala un período nuevo.
 */
export function getVencimientoTrial(sub: TrialDates & { status?: Subscription['status'] }): Date | null {
  if (sub.trial_end) return new Date(sub.trial_end);
  if (sub.status !== 'trial') return null;
  const inicio = sub.trial_start
    ? new Date(sub.trial_start).getTime()
    : sub.created_at
      ? new Date(sub.created_at).getTime()
      : Date.now();
  return new Date(inicio + getDuracionTrialMs(sub));
}

/**
 * Días restantes del trial (0 = vencido).
 * null = no aplica trial (ilimitado / sin fecha).
 */
export function getDiasRestantesTrial(sub: TrialDates & { status?: Subscription['status'] }): number | null {
  const venc = getVencimientoTrial(sub);
  if (!venc) return null;
  const diff = venc.getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / DIA_MS));
}

/** true si el trial ya venció por fecha. */
export function isTrialVencido(sub: TrialDates & { status?: Subscription['status'] }): boolean {
  const venc = getVencimientoTrial(sub);
  return venc !== null && venc.getTime() < Date.now();
}
