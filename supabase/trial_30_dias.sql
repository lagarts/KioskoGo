-- ============================================================
-- Cambio de período de prueba: de 3 meses a 30 días (1 mes)
-- Solo aplica a NUEVAS suscripciones (futuros registros).
-- NO modifica ningún usuario existente: ALTER COLUMN SET DEFAULT
-- no altera filas ya insertadas.
-- ============================================================

-- 1) Cambiar el default de la columna para que los próximos
--    INSERT (que no traigan trial_end explícito) reciban 30 días.
ALTER TABLE subscriptions
  ALTER COLUMN trial_end SET DEFAULT (NOW() + INTERVAL '30 days');

-- 2) Hacer explícito el trial de 30 días en la función de registro,
--    así el período no depende del default de la columna.
CREATE OR REPLACE FUNCTION get_or_create_profile()
RETURNS SETOF profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile profiles%ROWTYPE;
  v_business_id uuid;
  v_email text;
  v_name text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  SELECT * INTO v_profile FROM profiles WHERE id = v_user_id;

  IF NOT FOUND THEN
    SELECT u.email, COALESCE(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))
      INTO v_email, v_name
    FROM auth.users u
    WHERE u.id = v_user_id;

    INSERT INTO profiles (id, email, name, role)
    VALUES (v_user_id, COALESCE(v_email, 'sin-email'), COALESCE(v_name, 'Usuario'), 'admin')
    RETURNING * INTO v_profile;
  END IF;

  IF v_profile.business_id IS NULL THEN
    INSERT INTO businesses (name, rubro)
    VALUES (COALESCE(NULLIF(v_profile.name, ''), 'Mi Comercio'), 'otro')
    RETURNING id INTO v_business_id;

    UPDATE profiles SET business_id = v_business_id WHERE id = v_user_id;
    v_profile.business_id := v_business_id;

    INSERT INTO warehouses (name, is_default, business_id)
    VALUES ('Local', true, v_business_id);

    -- Trial de 30 días (1 mes) para cuentas nuevas
    INSERT INTO subscriptions (business_id, trial_start, trial_end)
    VALUES (v_business_id, NOW(), NOW() + INTERVAL '30 days');
  END IF;

  RETURN NEXT v_profile;
END;
$$;

GRANT EXECUTE ON FUNCTION get_or_create_profile() TO authenticated, anon;

-- ============================================================
-- Verificación (opcional): los usuarios existentes NO cambian.
-- Antes y después de correr este SQL, esto debe dar igual:
--   SELECT business_id, trial_start, trial_end FROM subscriptions;
-- ============================================================
