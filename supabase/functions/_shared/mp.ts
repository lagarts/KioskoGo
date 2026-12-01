// KioskoGo - Lógica compartida de suscripción Mercado Pago
// Usada por: mp-webhook (notificaciones) y mp-activar (página de éxito).
// Regla: NUNCA confiar en el redirect del navegador; siempre verificar el
// estado REAL contra la API de Mercado Pago y verificar el guardado en DB.

import { createClient } from "npm:@supabase/supabase-js@2";

const MP_ACCESS_TOKEN = Deno.env.get("MP_ACCESS_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export interface PagoMP {
  id: string | number;
  status: string;
  external_reference: string | null;
}

export interface ResultadoProceso {
  activado: boolean;
  motivo: string;
}

/**
 * Consulta el estado REAL del pago contra la API de Mercado Pago.
 * - null: el pago no existe (404).
 * - Lanza error si la API falla (transitorio) para que el llamador
 *   responda 500 y Mercado Pago reintente (nunca fallar en silencio).
 */
export async function fetchPago(paymentId: string): Promise<PagoMP | null> {
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`MP payments API error: ${res.status}`);
  return await res.json();
}

/**
 * Activa la suscripción del comercio usando SERVICE_ROLE (no depende de RLS
 * ni de la sesión del navegador) y VERIFICA que se haya persistido:
 * update con .select() → si 0 filas, insert con .select() → si 0 filas o
 * error, LANZA excepción (nunca fallar en silencio).
 */
export async function activarSuscripcion(businessId: string, paymentId: string): Promise<void> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const now = new Date().toISOString();
  const row = {
    business_id: businessId,
    status: "active",
    plan: "monthly",
    payment_provider: "mercadopago",
    payment_id: String(paymentId),
    current_period_start: now,
    current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  };

  const { data: updated, error: updErr } = await supabase
    .from("subscriptions")
    .update(row)
    .eq("business_id", businessId)
    .select("id");
  if (updErr) {
    throw new Error(`No se pudo actualizar la suscripción: ${updErr.message}`);
  }
  if (updated && updated.length > 0) {
    if (updated.length > 1) {
      console.warn(
        `ATENCIÓN: ${updated.length} filas de suscripción para business ${businessId}; se actualizaron todas`
      );
    }
    console.log(`Suscripción activada para business ${businessId} (pago MP ${paymentId})`);
    return;
  }

  const { data: inserted, error: insErr } = await supabase
    .from("subscriptions")
    .insert(row)
    .select("id");
  if (insErr) {
    throw new Error(`No se pudo crear la suscripción: ${insErr.message}`);
  }
  if (!inserted || inserted.length !== 1) {
    throw new Error("La inserción de la suscripción no guardó exactamente 1 fila");
  }
  console.log(`Suscripción creada y activada para business ${businessId} (pago MP ${paymentId})`);
}

/**
 * Procesa un pago: verifica el estado REAL y activa solo si corresponde.
 * - activado=true: pago aprobado con comercio asociado, persistido y verificado.
 * - activado=false: no corresponde activar (estado no aprobado / sin referencia).
 * - Lanza error: la verificación falló (transitorio) → el llamador responde 5xx
 *   para que Mercado Pago reintente.
 */
export async function procesarPago(paymentId: string): Promise<ResultadoProceso> {
  const pago = await fetchPago(paymentId);
  if (!pago) {
    return { activado: false, motivo: "El pago no existe en Mercado Pago" };
  }
  if (pago.status !== "approved") {
    return {
      activado: false,
      motivo: `El pago tiene estado "${pago.status}" y no está aprobado todavía`,
    };
  }
  if (!pago.external_reference) {
    return {
      activado: false,
      motivo: "El pago no tiene comercio asociado (external_reference)",
    };
  }
  await activarSuscripcion(pago.external_reference, String(pago.id));
  return { activado: true, motivo: "Suscripción activada" };
}
