// KioskoGo - Activación server-side de suscripción (Supabase Edge Function)
// Recibe un payment_id (p. ej. al volver del checkout), consulta el estado
// REAL contra la API de Mercado Pago y activa solo si está aprobado.
// Funciona SIN sesión del navegador: el estado lo define Mercado Pago, nunca
// el redirect. Comparte la lógica con mp-webhook vía _shared/mp.ts.

import { procesarPago } from "../_shared/mp.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST" && req.method !== "GET") {
    return json({ activado: false, motivo: "Method not allowed" }, 405);
  }

  let paymentId = "";
  try {
    if (req.method === "POST") {
      const body = await req.json();
      paymentId = body?.payment_id ?? body?.collection_id ?? "";
    } else {
      const url = new URL(req.url);
      paymentId =
        url.searchParams.get("payment_id") ?? url.searchParams.get("collection_id") ?? "";
    }
  } catch {
    return json({ activado: false, motivo: "Cuerpo inválido" }, 400);
  }

  if (!paymentId) {
    return json({ activado: false, motivo: "Falta payment_id" }, 400);
  }

  try {
    const resultado = await procesarPago(paymentId);
    console.log(`mp-activar payment ${paymentId}:`, resultado);
    return json(resultado, 200);
  } catch (err) {
    // Falló la verificación contra MP o la DB: reportar (502) para reintento.
    console.error("mp-activar error:", err);
    return json(
      { activado: false, motivo: "No se pudo verificar el pago con Mercado Pago. Intentá de nuevo." },
      502
    );
  }
});
