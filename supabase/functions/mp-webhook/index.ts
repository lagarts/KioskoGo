// KioskoGo - Webhook de Mercado Pago (Supabase Edge Function)
// Recibe notificaciones de Mercado Pago y activa suscripciones.
// Importa la lógica compartida de _shared/mp.ts (misma que mp-activar).
//
// Política de respuestas (nunca fallar en silencio):
// - 200: evento procesado o que no requiere acción (pago pendiente/rechazado,
//        otro topic) → Mercado Pago no reintenta, vendrá otra notificación.
// - 500: falló la verificación/DB (transitorio) → Mercado Pago reintenta.
// - 400: notificación mal formada.

import { procesarPago } from "../_shared/mp.ts";

Deno.serve(async (req) => {
  if (req.method === "GET") {
    // Verificación de salud
    return new Response("OK", { status: 200 });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  let paymentId: string | null = null;
  let topic: string | null = null;

  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = await req.json();
      topic = body.type ?? body.topic ?? null;
      paymentId = body.data?.id ?? body["data.id"] ?? null;
    } else {
      const form = await req.formData();
      topic = (form.get("type") as string) ?? (form.get("topic") as string) ?? null;
      paymentId =
        (form.get("data.id") as string) ??
        (form.get("id") as string) ??
        null;
    }
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  console.log(`MP webhook: topic=${topic} payment=${paymentId}`);

  if (topic === "payment" && paymentId) {
    try {
      const resultado = await procesarPago(paymentId);
      console.log(`MP webhook payment ${paymentId}:`, resultado);
      return new Response("OK", { status: 200 });
    } catch (err) {
      // Error transitorio (API de MP o DB): reportar y dejar que MP reintente.
      console.error("mp-webhook error de procesamiento:", err);
      return new Response("Processing error", { status: 500 });
    }
  }

  // Otros topics (merchant_order, etc.): no hay nada que hacer.
  return new Response("OK", { status: 200 });
});
