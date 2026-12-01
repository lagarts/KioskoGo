import { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Store,
  Users,
  CreditCard,
  Printer,
  Scale,
  Barcode,
  Ticket,
  HardDrive,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import {
  getBusiness,
  updateBusiness,
  getSubscription,
  listBusinessUsers,
  type BusinessInput,
} from '../../services/business.service';
import { formatDate } from '../../utils/format';
import { getDiasRestantesTrial } from '../../utils/trial';
import { supabase } from '../../lib/supabase';
import { displayUserEmail } from '../../lib/username';
import { PayPalButton } from '../../components/PayPalButton';
import { MPButton } from '../../components/MPButton';
import type { RubroType, Subscription, User, UserRole } from '../../types';

type SettingsSection =
  | 'business'
  | 'users'
  | 'subscription'
  | 'hardware';

const menuItems: { section: SettingsSection; label: string; icon: React.ReactNode }[] = [
  { section: 'business', label: 'Mi Comercio', icon: <Store size={18} /> },
  { section: 'users', label: 'Usuarios', icon: <Users size={18} /> },
  { section: 'subscription', label: 'Suscripción', icon: <CreditCard size={18} /> },
  { section: 'hardware', label: 'Hardware', icon: <HardDrive size={18} /> },
];

const rubros: { value: RubroType; label: string }[] = [
  { value: 'kiosco', label: 'Kiosco' },
  { value: 'almacen', label: 'Almacén' },
  { value: 'supermercado', label: 'Supermercado' },
  { value: 'carniceria', label: 'Carnicería' },
  { value: 'panaderia', label: 'Panadería' },
  { value: 'dietetica', label: 'Dietética' },
  { value: 'despensa', label: 'Despensa' },
  { value: 'fiambre', label: 'Fiambrería' },
  { value: 'verduleria', label: 'Verdulería' },
  { value: 'otro', label: 'Otro' },
];

const roleLabels: Record<UserRole, string> = {
  admin: 'Administrador',
  encargado: 'Encargado',
  cajero: 'Cajero',
};

function BusinessSection() {
  const { user } = useAuth();
  const [form, setForm] = useState<BusinessInput>({
    name: '',
    rubro: 'otro',
    phone: '',
    email: '',
    address: '',
    cuit: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user?.business_id) return;
    (async () => {
      try {
        const business = await getBusiness(user.business_id);
        if (business) {
          setForm({
            name: business.name,
            rubro: business.rubro,
            phone: business.phone ?? '',
            email: business.email ?? '',
            address: business.address ?? '',
            cuit: business.cuit ?? '',
          });
        }
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Error cargando el comercio');
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.business_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.business_id || saving) return;
    setSaving(true);
    setMessage('');
    try {
      await updateBusiness(user.business_id, form);
      setMessage('Cambios guardados');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudieron guardar los cambios');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-surface-400">Cargando comercio...</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-xl font-bold text-white">Mi Comercio</h2>
      {message && (
        <div
          className={`text-sm px-4 py-3 rounded-lg border ${
            message === 'Cambios guardados'
              ? 'bg-green-900/30 border-green-800 text-green-400'
              : 'bg-red-900/30 border-red-800 text-red-400'
          }`}
        >
          {message}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          label="Nombre comercial"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <div>
          <label className="block text-sm font-medium text-surface-300 mb-1.5">Rubro</label>
          <select
            value={form.rubro}
            onChange={(e) => setForm({ ...form, rubro: e.target.value as RubroType })}
            className="w-full bg-surface-800 border border-surface-700 rounded-lg px-4 py-2.5 text-white outline-none"
          >
            {rubros.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <Input
          label="Teléfono"
          value={form.phone ?? ''}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <Input
          label="Email"
          type="email"
          value={form.email ?? ''}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <Input
          label="Dirección"
          value={form.address ?? ''}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <Input
          label="CUIT"
          value={form.cuit ?? ''}
          onChange={(e) => setForm({ ...form, cuit: e.target.value })}
        />
      </div>
      <Button type="submit" disabled={saving}>
        {saving ? 'Guardando...' : 'Guardar cambios'}
      </Button>
    </form>
  );
}

function HardwareSection() {
  const [hardware] = useState({
    scanner: { connected: false, type: 'HID (USB)' },
    printer: { connected: false, type: 'No configurada', size: '' },
    scale: { connected: false, type: 'No conectada' },
  });

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">Hardware</h2>
      <p className="text-sm text-surface-400">Configura los dispositivos conectados a tu sistema POS</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-800 flex items-center justify-center">
                <Barcode size={20} className="text-surface-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Lector de código de barras</h3>
                <p className="text-xs text-surface-500">{hardware.scanner.type}</p>
              </div>
            </div>
            <Badge variant={hardware.scanner.connected ? 'success' : 'danger'}>
              {hardware.scanner.connected ? 'Conectado' : 'No conectado'}
            </Badge>
          </div>
          <p className="text-xs text-surface-400 mb-3">
            El lector de código de barras funciona como un teclado HID. Solo necesitás conectarlo por USB y empezar a escanear.
          </p>
          <Button variant="secondary" fullWidth size="sm">
            Configurar lector
          </Button>
        </Card>

        <Card>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-800 flex items-center justify-center">
                <Printer size={20} className="text-surface-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Impresora de tickets</h3>
                <p className="text-xs text-surface-500">{hardware.printer.type}</p>
              </div>
            </div>
            <Badge variant={hardware.printer.connected ? 'success' : 'danger'}>
              {hardware.printer.connected ? 'Conectada' : 'No configurada'}
            </Badge>
          </div>
          <p className="text-xs text-surface-400 mb-3">
            Configurá tu impresora térmica para imprimir tickets de venta y cierre de caja.
          </p>
          <div className="flex gap-2 mb-3">
            <Button variant="secondary" size="sm" fullWidth>58mm</Button>
            <Button variant="secondary" size="sm" fullWidth>80mm</Button>
          </div>
          <Button variant="secondary" fullWidth size="sm">
            Configurar impresora
          </Button>
        </Card>

        <Card>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-800 flex items-center justify-center">
                <Scale size={20} className="text-surface-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Balanza electrónica</h3>
                <p className="text-xs text-surface-500">{hardware.scale.type}</p>
              </div>
            </div>
            <Badge variant={hardware.scale.connected ? 'success' : 'danger'}>
              {hardware.scale.connected ? 'Conectada' : 'No conectada'}
            </Badge>
          </div>
          <p className="text-xs text-surface-400 mb-3">
            Integración con balanzas electrónicas para productos vendidos por peso.
          </p>
          <div className="bg-yellow-900/20 border border-yellow-800 rounded-lg p-3 mb-3">
            <p className="text-xs text-yellow-400 font-medium">Próximamente</p>
            <p className="text-xs text-surface-400 mt-1">La integración con balanzas estará disponible en una próxima actualización.</p>
          </div>
          <Button variant="secondary" fullWidth size="sm" disabled>
            Configurar balanza
          </Button>
        </Card>

        <Card>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-surface-800 flex items-center justify-center">
                <Ticket size={20} className="text-surface-400" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Impresora de etiquetas</h3>
                <p className="text-xs text-surface-500">No configurada</p>
              </div>
            </div>
            <Badge variant="danger">No configurada</Badge>
          </div>
          <p className="text-xs text-surface-400 mb-3">
            Imprimí etiquetas con nombre, precio y código de barras de tus productos.
          </p>
          <Button variant="secondary" fullWidth size="sm">
            Configurar impresora de etiquetas
          </Button>
        </Card>
      </div>
    </div>
  );
}

type PagoResultado = { tipo: 'exito' | 'error'; mensaje: string };

function SubscriptionSection() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pagoResultado, setPagoResultado] = useState<PagoResultado | null>(null);
  const [pagoVerificando, setPagoVerificando] = useState(false);
  const [pagoPaymentId, setPagoPaymentId] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    if (!user?.business_id) return;
    try {
      const sub = await getSubscription(user.business_id);
      setSubscription(sub);
      setTrialDaysLeft(sub ? getDiasRestantesTrial(sub) : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando suscripción');
    } finally {
      setLoading(false);
    }
  }, [user?.business_id]);

  // Verificación SERVER-SIDE: consulta el estado REAL del pago contra la API de
  // Mercado Pago y activa solo si está aprobado. Nunca confía en el redirect.
  const verificarPago = useCallback(
    async (paymentId: string) => {
      setPagoVerificando(true);
      setPagoResultado(null);
      try {
        const { data, error: fnError } = await supabase.functions.invoke('mp-activar', {
          body: { payment_id: paymentId },
        });
        if (fnError) throw new Error(fnError.message ?? 'No se pudo verificar el pago');
        if (data?.activado) {
          setPagoResultado({ tipo: 'exito', mensaje: '¡Pago verificado! Tu suscripción está activa.' });
          await loadSubscription();
        } else {
          setPagoResultado({
            tipo: 'error',
            mensaje:
              data?.motivo ??
              'No se pudo verificar el pago. Si ya pagaste, contactá con soporte.',
          });
        }
      } catch (err) {
        setPagoResultado({
          tipo: 'error',
          mensaje: err instanceof Error ? err.message : 'Error verificando el pago',
        });
      } finally {
        setPagoVerificando(false);
      }
    },
    [loadSubscription]
  );

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  // Al volver del checkout de Mercado Pago: verificar el pago y limpiar la URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get('payment_id') ?? params.get('collection_id');
    if (!paymentId) return;
    setPagoPaymentId(paymentId);
    params.delete('payment_id');
    params.delete('collection_id');
    params.delete('collection_status');
    params.delete('status');
    params.delete('external_reference');
    const qs = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (qs ? `?${qs}` : ''));
    void verificarPago(paymentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statusLabels: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' }> = {
    trial: { label: 'Período de prueba', variant: 'warning' },
    active: { label: 'Activo', variant: 'success' },
    past_due: { label: 'Pago pendiente', variant: 'warning' },
    expired: { label: 'Vencido', variant: 'danger' },
    cancelled: { label: 'Cancelado', variant: 'danger' },
    blocked: { label: 'Bloqueado', variant: 'danger' },
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-white">Suscripción</h2>
      {pagoVerificando && !pagoResultado && (
        <div className="text-sm px-4 py-3 rounded-lg bg-surface-800 border border-surface-700 text-surface-300">
          Verificando el pago con Mercado Pago...
        </div>
      )}
      {pagoResultado && (
        <div
          className={`text-sm px-4 py-3 rounded-lg flex items-start justify-between gap-3 ${
            pagoResultado.tipo === 'exito'
              ? 'bg-green-900/30 border border-green-800 text-green-400'
              : 'bg-red-900/30 border border-red-800 text-red-400'
          }`}
        >
          <span>{pagoResultado.mensaje}</span>
          {pagoResultado.tipo === 'error' && pagoPaymentId && (
            <button
              onClick={() => void verificarPago(pagoPaymentId)}
              disabled={pagoVerificando}
              className="underline font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {pagoVerificando ? 'Verificando...' : 'Reintentar'}
            </button>
          )}
        </div>
      )}
      {loading && <p className="text-sm text-surface-400">Cargando suscripción...</p>}
      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-400 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {!loading && !error && !subscription && (
        <Card>
          <p className="text-sm text-surface-400">
            Este comercio todavía no tiene una suscripción registrada.
          </p>
        </Card>
      )}
      {subscription && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-white">Plan actual</h3>
              <p className="text-sm text-surface-400">
                {subscription.plan === 'free_trial' ? 'Período de prueba gratuito' : 'Plan mensual'}
              </p>
            </div>
            <Badge variant={statusLabels[subscription.status]?.variant ?? 'info'}>
              {statusLabels[subscription.status]?.label ?? subscription.status}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-surface-400">Inicio</p>
              <p className="text-white font-medium">
                {subscription.trial_start ? formatDate(subscription.trial_start) : '—'}
              </p>
            </div>
            <div>
              <p className="text-surface-400">Vencimiento</p>
              <p className="text-white font-medium">
                {subscription.trial_end
                  ? formatDate(subscription.trial_end)
                  : subscription.status === 'active'
                    ? 'Ilimitado'
                    : '—'}
              </p>
            </div>
            <div>
              <p className="text-surface-400">Días restantes</p>
              <p className="text-kiosko-500 font-bold">
                {trialDaysLeft !== null
                  ? `${trialDaysLeft} días`
                  : subscription.status === 'active'
                    ? 'Ilimitado'
                    : '—'}
              </p>
            </div>
            <div>
              <p className="text-surface-400">Estado</p>
              <Badge variant={statusLabels[subscription.status]?.variant ?? 'info'}>
                {statusLabels[subscription.status]?.label ?? subscription.status}
              </Badge>
            </div>
          </div>
        </Card>
      )}

      <h3 className="text-lg font-semibold text-white">Planes disponibles</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-kiosko-600/50">
          <div className="text-center">
            <h4 className="font-bold text-kiosko-500 text-lg">Mensual ARS</h4>
            <p className="text-3xl font-bold text-white mt-2">$15.000</p>
            <p className="text-sm text-surface-400">por mes</p>
            <div className="mt-4 space-y-2 text-sm text-surface-300">
              <p>✓ Todos los módulos</p>
              <p>✓ Soporte prioritario</p>
              <p>✓ Actualizaciones incluidas</p>
              <p>✓ Sin límite de productos</p>
            </div>
            <MPButton />
          </div>
        </Card>
        <Card>
          <div className="text-center">
            <h4 className="font-bold text-surface-300 text-lg">Mensual USD</h4>
            <p className="text-3xl font-bold text-white mt-2">USD 10</p>
            <p className="text-sm text-surface-400">por mes</p>
            <div className="mt-4 space-y-2 text-sm text-surface-300">
              <p>✓ Todos los módulos</p>
              <p>✓ Soporte prioritario</p>
              <p>✓ Actualizaciones incluidas</p>
              <p>✓ Sin límite de productos</p>
            </div>
            <div className="mt-4">
              <PayPalButton />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function UsersSection() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user?.business_id) return;
    try {
      const list = await listBusinessUsers(user.business_id);
      setUsers(list);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando usuarios');
    } finally {
      setLoading(false);
    }
  }, [user?.business_id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">Usuarios</h2>
      </div>
      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-400 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {loading ? (
        <p className="text-sm text-surface-400">Cargando usuarios...</p>
      ) : (
        <Card padding={false}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-800">
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-400 uppercase">Nombre</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-400 uppercase">Usuario</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-400 uppercase">Rol</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-surface-400 uppercase">Estado</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-surface-500">
                    No hay usuarios cargados
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="border-b border-surface-800/50">
                    <td className="px-4 py-3 font-medium text-white">{u.name}</td>
                    <td className="px-4 py-3 text-surface-300">{displayUserEmail(u.email)}</td>
                    <td className="px-4 py-3"><Badge>{roleLabels[u.role]}</Badge></td>
                    <td className="px-4 py-3 text-center"><Badge variant="success">Activo</Badge></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function SettingsPage() {
  // Si volviste del checkout de Mercado Pago (llega payment_id/collection_id),
  // abrir directo la sección Suscripción.
  const [activeSection, setActiveSection] = useState<SettingsSection>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('payment_id') || params.get('collection_id')
      ? 'subscription'
      : 'business';
  });

  const renderSection = () => {
    switch (activeSection) {
      case 'business': return <BusinessSection />;
      case 'hardware': return <HardwareSection />;
      case 'subscription': return <SubscriptionSection />;
      case 'users': return <UsersSection />;
      default:
        return (
          <div className="flex flex-col items-center py-16">
            <Settings size={48} className="text-surface-600 mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">Próximamente</h3>
            <p className="text-sm text-surface-400">Esta sección está en desarrollo.</p>
          </div>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-kiosko-600/15 flex items-center justify-center">
          <Settings size={20} className="text-kiosko-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Configuración</h1>
          <p className="text-sm text-surface-400">Administra tu comercio</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="lg:w-60 shrink-0">
          <Card className="lg:sticky lg:top-24">
            <nav className="space-y-1">
              {menuItems.map((item) => (
                <button
                  key={item.section}
                  onClick={() => setActiveSection(item.section)}
                  className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm transition-colors ${
                    activeSection === item.section
                      ? 'bg-kiosko-600/15 text-kiosko-500 font-medium'
                      : 'text-surface-400 hover:bg-surface-800 hover:text-white'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </Card>
        </div>

        <div className="flex-1 min-w-0">
          {renderSection()}
        </div>
      </div>
    </div>
  );
}
