import React, { useState, useEffect, useMemo } from 'react';
import {
  MessageSquare,
  CheckCircle2,
  XCircle,
  Users,
  Settings,
  ShieldAlert,
  FileText,
  Plus,
  Minus,
  Send,
  Search,
  AlertTriangle,
  Baby,
  Building2,
  RefreshCw,
  Eye,
  Trash2,
  ClipboardList,
  Sparkles,
  ChevronRight,
  Cloud,
} from 'lucide-react';

// ============================================================================
// CONFIGURACIÓN GLOBAL DE SUPABASE (COMPLETADA PARA TODOS LOS EQUIPOS)
// ============================================================================
const DEFAULT_SUPABASE_URL = 'https://xshdklzzkadxmrgeltns.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_KbvSVFiIdkQD9H5DTCZZaA_adDY5UfG';

function getSupabaseCredentials() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('mv_supabase_creds_v1') || '{}');
  } catch {
    saved = {};
  }
  const url = (DEFAULT_SUPABASE_URL || saved.url || '').trim();
  const anonKey = (DEFAULT_SUPABASE_ANON_KEY || saved.anonKey || '').trim();
  return { url, anonKey };
}

function buildSupabaseHeaders(anonKey) {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=representation',
  };
}

async function loadStateFromSupabase() {
  const { url, anonKey } = getSupabaseCredentials();
  if (!url.startsWith('http') || !anonKey) {
    return null;
  }
  try {
    const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/medivalidar_state?id=eq.main&select=data`;
    const res = await fetch(endpoint, { headers: buildSupabaseHeaders(anonKey) });
    if (!res.ok) throw new Error('Error leyendo de Supabase');
    const rows = await res.json();
    return rows?.[0]?.data || null;
  } catch (err) {
    throw err;
  }
}

async function saveStateToSupabase(data) {
  const { url, anonKey } = getSupabaseCredentials();
  if (!url.startsWith('http') || !anonKey) {
    return false;
  }
  try {
    const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/medivalidar_state?on_conflict=id`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildSupabaseHeaders(anonKey),
      body: JSON.stringify([
        {
          id: 'main',
          data,
          updated_at: new Date().toISOString(),
        },
      ]),
    });
    if (!res.ok) throw new Error('Error guardando en Supabase');
    return true;
  } catch (err) {
    throw err;
  }
}

// ============================================================================
// DATOS INICIALES Y CONFIGURACIÓN POR DEFECTO (EN CERO)
// ============================================================================

const INITIAL_IPS_CONFIG = {
  remissionName: '',
  nit: '',
};

const INITIAL_CLOUD_CONFIG = {
  syncUrl: '',
  whatsappWebhookUrl: '',
  autoSync: false,
};

const INITIAL_SPECIALTIES = [];
const INITIAL_EXEMPT_RULES = [];
const INITIAL_ULTRASOUND_RULES = [];
const INITIAL_USED_AUTHS = [];
const INITIAL_PATIENTS_DB = [];
const INITIAL_QUOTAS = [];
const INITIAL_APPOINTMENTS = [];
const INITIAL_EPS_LIST = ['Nueva EPS', 'Coosalud', 'Mutual Ser', 'Cajacopi', 'Salud Total', 'Otra'];

const REJECTION_REASONS = [
  'Autorización vencida',
  'No remitida a nuestro centro',
  'Soporte ilegible',
  'EPS sin convenio / regla',
  'Autorización repetida o ya facturada',
];

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

function calculateAge(birthDateStr) {
  if (!birthDateStr) return null;
  const birth = new Date(`${birthDateStr}T00:00:00`);
  if (isNaN(birth.getTime())) return null;
  const today = new Date('2026-11-28T00:00:00');
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : 0;
}

function usePersistentState(key, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [key, state]);

  return [state, setState];
}

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================

export default function App() {
  const [activeTab, setActiveTab] = useState('whatsapp');

  const [ipsConfig, setIpsConfig] = usePersistentState('mv_ips_config_clean_v1', INITIAL_IPS_CONFIG);
  const [cloudConfig, setCloudConfig] = usePersistentState('mv_cloud_config_v1', INITIAL_CLOUD_CONFIG);
  const [specialties, setSpecialties] = usePersistentState('mv_specialties_clean_v1', INITIAL_SPECIALTIES);
  const [epsList, setEpsList] = usePersistentState('mv_eps_list_clean_v1', INITIAL_EPS_LIST);
  const [exemptRules, setExemptRules] = usePersistentState('mv_exempt_rules_clean_v1', INITIAL_EXEMPT_RULES);
  const [ultrasoundRules, setUltrasoundRules] = usePersistentState(
    'mv_ultrasound_rules_clean_v1',
    INITIAL_ULTRASOUND_RULES
  );
  const [usedAuths, setUsedAuths] = usePersistentState('mv_used_auths_clean_v1', INITIAL_USED_AUTHS);
  const [patientsDb, setPatientsDb] = usePersistentState('mv_patients_db_clean_v1', INITIAL_PATIENTS_DB);
  const [quotas, setQuotas] = usePersistentState('mv_quotas_clean_v1', INITIAL_QUOTAS);
  const [appointments, setAppointments] = usePersistentState('mv_appointments_clean_v1', INITIAL_APPOINTMENTS);

  const [cloudReady, setCloudReady] = useState(false);
  const [credsVersion, setCredsVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setCloudReady(false);
    (async () => {
      try {
        const remote = await loadStateFromSupabase();
        if (active && remote && Object.keys(remote).length > 0) {
          if (remote.ipsConfig) setIpsConfig(remote.ipsConfig);
          if (Array.isArray(remote.specialties)) setSpecialties(remote.specialties);
          if (Array.isArray(remote.epsList)) setEpsList(remote.epsList);
          if (Array.isArray(remote.exemptRules)) setExemptRules(remote.exemptRules);
          if (Array.isArray(remote.ultrasoundRules)) setUltrasoundRules(remote.ultrasoundRules);
          if (Array.isArray(remote.usedAuths)) setUsedAuths(remote.usedAuths);
          if (Array.isArray(remote.patientsDb)) setPatientsDb(remote.patientsDb);
          if (Array.isArray(remote.quotas)) setQuotas(remote.quotas);
          if (Array.isArray(remote.appointments)) setAppointments(remote.appointments);
        }
      } catch {
        // Si falla la red, continúa con datos locales
      } finally {
        if (active) setCloudReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [credsVersion]);

  useEffect(() => {
    if (!cloudReady) return;
    const timer = setTimeout(() => {
      saveStateToSupabase({
        ipsConfig,
        specialties,
        epsList,
        exemptRules,
        ultrasoundRules,
        usedAuths,
        patientsDb,
        quotas,
        appointments,
      }).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [
    cloudReady,
    ipsConfig,
    specialties,
    epsList,
    exemptRules,
    ultrasoundRules,
    usedAuths,
    patientsDb,
    quotas,
    appointments,
  ]);

  const [toast, setToast] = useState(null);
  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3600);
  };

  const dispatchToCloud = async (eventName, payload, targetUrlOverride = '') => {
    const url = (targetUrlOverride || cloudConfig.syncUrl || '').trim();
    if (!url) return false;
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: eventName,
          timestamp: new Date().toISOString(),
          ips: ipsConfig,
          payload,
        }),
      });
      return true;
    } catch {
      return false;
    }
  };

  const pullFromCloud = async () => {
    const creds = getSupabaseCredentials();
    if (creds.url && creds.anonKey) {
      try {
        const remote = await loadStateFromSupabase();
        if (remote && Object.keys(remote).length > 0) {
          if (remote.ipsConfig) setIpsConfig(remote.ipsConfig);
          if (Array.isArray(remote.specialties)) setSpecialties(remote.specialties);
          if (Array.isArray(remote.epsList)) setEpsList(remote.epsList);
          if (Array.isArray(remote.exemptRules)) setExemptRules(remote.exemptRules);
          if (Array.isArray(remote.ultrasoundRules)) setUltrasoundRules(remote.ultrasoundRules);
          if (Array.isArray(remote.usedAuths)) setUsedAuths(remote.usedAuths);
          if (Array.isArray(remote.patientsDb)) setPatientsDb(remote.patientsDb);
          if (Array.isArray(remote.quotas)) setQuotas(remote.quotas);
          if (Array.isArray(remote.appointments)) setAppointments(remote.appointments);
          notify('Datos cargados desde Supabase.');
          return;
        }
      } catch {
        notify('No se pudo leer desde Supabase. Verifica la tabla y claves.', 'error');
        return;
      }
    }

    const url = (cloudConfig.syncUrl || '').trim();
    if (!url) {
      notify('Configura primero Supabase o una URL de sincronización en la nube.', 'error');
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Respuesta no válida');
      const data = await res.json();
      if (data.ipsConfig) setIpsConfig(data.ipsConfig);
      if (Array.isArray(data.specialties)) setSpecialties(data.specialties);
      if (Array.isArray(data.epsList)) setEpsList(data.epsList);
      if (Array.isArray(data.exemptRules)) setExemptRules(data.exemptRules);
      if (Array.isArray(data.ultrasoundRules)) setUltrasoundRules(data.ultrasoundRules);
      if (Array.isArray(data.usedAuths)) setUsedAuths(data.usedAuths);
      if (Array.isArray(data.patientsDb)) setPatientsDb(data.patientsDb);
      if (Array.isArray(data.quotas)) setQuotas(data.quotas);
      if (Array.isArray(data.appointments)) setAppointments(data.appointments);
      notify('Datos sincronizados desde la nube.');
    } catch {
      notify('No se pudo leer desde la nube. Verifica la URL o permisos CORS.', 'error');
    }
  };

  const pushSnapshotToCloud = async () => {
    const snapshot = {
      ipsConfig,
      specialties,
      epsList,
      exemptRules,
      ultrasoundRules,
      usedAuths,
      patientsDb,
      quotas,
      appointments,
    };
    const creds = getSupabaseCredentials();
    if (creds.url && creds.anonKey) {
      try {
        await saveStateToSupabase(snapshot);
        notify('Estado guardado en Supabase.');
        return;
      } catch {
        notify('Error al guardar en Supabase. Revisa la URL, clave o tabla.', 'error');
        return;
      }
    }

    const ok = await dispatchToCloud('SNAPSHOT_SYNC', snapshot);
    if (ok) {
      notify('Estado completo enviado a la nube.');
    } else {
      notify('Configura Supabase o una URL de sincronización en la nube para enviar.', 'error');
    }
  };

  const applyOperationalLaunchPreset = () => {
    const baseSpecs = [
      { id: 'gineco', name: 'Ginecología', frequency: '1 día al mes', mode: 'arrival' },
      { id: 'med-int', name: 'Medicina Interna', frequency: '1 día al mes', mode: 'arrival' },
      { id: 'pediatria', name: 'Pediatría', frequency: '1 día al mes', mode: 'scheduled' },
    ];
    const baseQuotas = [
      {
        id: 'Q-GIN-1',
        specialtyId: 'gineco',
        date: '2026-12-10',
        dayLabel: 'Jueves, 10 dic',
        total: 25,
        walkInTaken: 0,
      },
      {
        id: 'Q-MED-1',
        specialtyId: 'med-int',
        date: '2026-12-15',
        dayLabel: 'Martes, 15 dic',
        total: 30,
        walkInTaken: 0,
      },
      {
        id: 'Q-PED-1',
        specialtyId: 'pediatria',
        date: '2026-12-18',
        dayLabel: 'Viernes, 18 dic',
        total: 20,
        walkInTaken: 0,
      },
    ];
    const baseExempt = [
      {
        id: 'EX-1',
        eps: 'Nueva EPS',
        specialtyId: 'gineco',
        note: 'Control prenatal / gestantes solo orden médica',
      },
    ];
    const baseUltrasounds = [
      {
        id: 'ECO-1',
        minWeek: 11,
        maxWeek: 14,
        name: 'Ecografía Obstétrica de Primer Trimestre / Tamizaje',
        cups: '881401',
        indication: 'Realizada y facturable por ginecólogo entre semanas 11 y 13.6.',
      },
      {
        id: 'ECO-2',
        minWeek: 18,
        maxWeek: 24,
        name: 'Ecografía Obstétrica Detalle Anatómico',
        cups: '881402',
        indication: 'Realizada y facturable por ginecólogo entre semanas 18 y 24.',
      },
    ];

    setIpsConfig((prev) => ({
      remissionName: prev.remissionName || 'IPS Centro de Salud Integral',
      nit: prev.nit || '900.123.456-7',
    }));
    setSpecialties(baseSpecs);
    setQuotas(baseQuotas);
    setExemptRules(baseExempt);
    setUltrasoundRules(baseUltrasounds);
    notify('Configuración base de puesta en marcha activada.');
  };

  const removeServiceCompletely = (specId) => {
    const target = specialties.find((s) => s.id === specId);
    setSpecialties((prev) => prev.filter((s) => s.id !== specId));
    setQuotas((prev) => prev.filter((q) => q.specialtyId !== specId));
    setExemptRules((prev) => prev.filter((r) => r.specialtyId !== specId));
    notify(target ? `"${target.name}" eliminado del sistema.` : 'Servicio eliminado del sistema.');
  };

  const getQuotaStats = (quota) => {
    const waActive = appointments.filter(
      (a) => a.quotaId === quota.id && (a.status === 'pending' || a.status === 'approved')
    ).length;
    const free = Math.max(0, quota.total - quota.walkInTaken - waActive);
    return {
      total: quota.total,
      walkIn: quota.walkInTaken,
      waActive,
      free,
    };
  };

  const pendingCount = appointments.filter((a) => a.status === 'pending').length;

  const handleResetAll = () => {
    const keys = [
      'mv_ips_config_clean_v1',
      'mv_cloud_config_v1',
      'mv_specialties_clean_v1',
      'mv_eps_list_clean_v1',
      'mv_exempt_rules_clean_v1',
      'mv_ultrasound_rules_clean_v1',
      'mv_used_auths_clean_v1',
      'mv_patients_db_clean_v1',
      'mv_quotas_clean_v1',
      'mv_appointments_clean_v1',
    ];
    keys.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // noop
      }
    });
    setIpsConfig(INITIAL_IPS_CONFIG);
    setCloudConfig(INITIAL_CLOUD_CONFIG);
    setSpecialties(INITIAL_SPECIALTIES);
    setEpsList(INITIAL_EPS_LIST);
    setExemptRules(INITIAL_EXEMPT_RULES);
    setUltrasoundRules(INITIAL_ULTRASOUND_RULES);
    setUsedAuths(INITIAL_USED_AUTHS);
    setPatientsDb(INITIAL_PATIENTS_DB);
    setQuotas(INITIAL_QUOTAS);
    setAppointments(INITIAL_APPOINTMENTS);
    notify('Plataforma reiniciada en cero.');
  };

  const hasSupabase = Boolean(getSupabaseCredentials().url && getSupabaseCredentials().anonKey);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between py-3 gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                      MediValidar <span className="text-emerald-600">WA</span>
                    </h1>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {specialties.length} servicios prestados
                    </span>
                    {(hasSupabase || cloudConfig.syncUrl) && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 flex items-center gap-1">
                        <Cloud className="w-3 h-3" /> {hasSupabase ? 'Supabase activo' : 'Nube conectada'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate max-w-xs sm:max-w-md">
                    IPS:{' '}
                    <span className="font-medium text-slate-700">
                      {ipsConfig.remissionName || 'Sin configurar'}
                    </span>
                  </p>
                </div>
              </div>

              <button
                onClick={handleResetAll}
                title="Reiniciar plataforma en cero"
                className="md:hidden p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              <button
                onClick={() => setActiveTab('whatsapp')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === 'whatsapp'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Simulador Bot WA</span>
              </button>

              <button
                onClick={() => setActiveTab('validation')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === 'validation'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Bandeja de Validación</span>
                {pendingCount > 0 && (
                  <span
                    className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                      activeTab === 'validation'
                        ? 'bg-white text-blue-700'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('quotas')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === 'quotas'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Cupos y Ventanilla</span>
              </button>

              <button
                onClick={() => setActiveTab('config')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === 'config'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Reglas y Nube</span>
              </button>

              <button
                onClick={handleResetAll}
                title="Limpiar todos los registros y dejar en cero"
                className="hidden md:flex items-center gap-1 ml-1 px-2.5 py-2 text-xs text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 border border-transparent hover:border-slate-200 transition whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Limpiar Todo</span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast.msg}</span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'whatsapp' && (
          <WhatsAppBotSimulatorTab
            specialties={specialties}
            quotas={quotas}
            getQuotaStats={getQuotaStats}
            epsList={epsList}
            exemptRules={exemptRules}
            usedAuths={usedAuths}
            patientsDb={patientsDb}
            setPatientsDb={setPatientsDb}
            appointments={appointments}
            setAppointments={setAppointments}
            ipsConfig={ipsConfig}
            cloudConfig={cloudConfig}
            dispatchToCloud={dispatchToCloud}
            notify={notify}
            goToValidation={() => setActiveTab('validation')}
          />
        )}

        {activeTab === 'validation' && (
          <ValidationInboxTab
            appointments={appointments}
            setAppointments={setAppointments}
            specialties={specialties}
            quotas={quotas}
            getQuotaStats={getQuotaStats}
            ipsConfig={ipsConfig}
            cloudConfig={cloudConfig}
            dispatchToCloud={dispatchToCloud}
            exemptRules={exemptRules}
            ultrasoundRules={ultrasoundRules}
            usedAuths={usedAuths}
            setUsedAuths={setUsedAuths}
            notify={notify}
          />
        )}

        {activeTab === 'quotas' && (
          <QuotasAndWalkInTab
            specialties={specialties}
            setSpecialties={setSpecialties}
            quotas={quotas}
            setQuotas={setQuotas}
            getQuotaStats={getQuotaStats}
            onRemoveService={removeServiceCompletely}
            notify={notify}
          />
        )}

        {activeTab === 'config' && (
          <RulesAndConfigTab
            ipsConfig={ipsConfig}
            setIpsConfig={setIpsConfig}
            cloudConfig={cloudConfig}
            setCloudConfig={setCloudConfig}
            onPullCloud={pullFromCloud}
            onPushCloud={pushSnapshotToCloud}
            onCredsUpdated={() => setCredsVersion((v) => v + 1)}
            specialties={specialties}
            setSpecialties={setSpecialties}
            quotas={quotas}
            setQuotas={setQuotas}
            onRemoveService={removeServiceCompletely}
            onApplyLaunchPreset={applyOperationalLaunchPreset}
            epsList={epsList}
            setEpsList={setEpsList}
            exemptRules={exemptRules}
            setExemptRules={setExemptRules}
            ultrasoundRules={ultrasoundRules}
            setUltrasoundRules={setUltrasoundRules}
            usedAuths={usedAuths}
            setUsedAuths={setUsedAuths}
            notify={notify}
          />
        )}
      </main>
    </div>
  );
}

// ============================================================================
// PESTAÑA 1: SIMULADOR BOT WHATSAPP (PASO A PASO, 10 PASOS)
// ============================================================================

function WhatsAppBotSimulatorTab({
  specialties,
  quotas,
  getQuotaStats,
  epsList,
  exemptRules,
  usedAuths,
  patientsDb,
  setPatientsDb,
  appointments,
  setAppointments,
  ipsConfig,
  cloudConfig,
  dispatchToCloud,
  notify,
  goToValidation,
}) {
  const initialDraft = {
    specialtyId: '',
    visitType: '',
    docType: '',
    docNumber: '',
    fullName: '',
    birthDate: '',
    eps: '',
    location: '',
    phone: '',
    isExempt: false,
    supportFile: '',
    supportNote: '',
    quotaId: '',
  };

  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState(initialDraft);
  const [inputVal, setInputVal] = useState('');
  const [foundPatient, setFoundPatient] = useState(null);
  const [messages, setMessages] = useState([]);

  const buildServicesMenuText = () => {
    if (specialties.length === 0) {
      return '⚠️ En este momento no hay servicios configurados en el sistema.';
    }
    return specialties.map((s, idx) => `${idx + 1}. ${s.name}`).join('\n');
  };

  useEffect(() => {
    if (messages.length === 0) {
      const ipsTitle = ipsConfig.remissionName || 'nuestro centro de salud';
      setMessages([
        {
          id: 'm-init',
          sender: 'bot',
          text: `👋 ¡Hola! Bienvenido al agendamiento de ${ipsTitle}.\n\nEscribe el número del servicio que necesitas:\n\n${buildServicesMenuText()}`,
          time: 'Ahora',
        },
      ]);
    }
  }, [messages.length, specialties, ipsConfig.remissionName]);

  const resetChat = () => {
    setDraft(initialDraft);
    setStep(1);
    setInputVal('');
    setFoundPatient(null);
    setMessages([]);
  };

  const pushChat = (sender, text) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}-${Math.random()}`,
        sender,
        text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const checkIsExempt = (epsName, specId) => {
    return exemptRules.some((r) => r.eps === epsName && r.specialtyId === specId);
  };

  const handleUserSubmit = (overrideVal) => {
    const raw = overrideVal !== undefined ? overrideVal : inputVal;
    const val = String(raw).trim();
    if (!val) return;

    pushChat('user', val);
    setInputVal('');

    if (step === 1) {
      const num = parseInt(val, 10);
      const picked =
        (!isNaN(num) && num >= 1 && num <= specialties.length ? specialties[num - 1] : null) ||
        specialties.find((s) => s.name.toLowerCase().includes(val.toLowerCase()));

      if (!picked) {
        pushChat(
          'bot',
          `⚠️ Selecciona un número válido de nuestros servicios:\n\n${buildServicesMenuText()}`
        );
        return;
      }

      setDraft((d) => ({ ...d, specialtyId: picked.id }));
      setStep(1.5);
      pushChat(
        'bot',
        `Servicio elegido: ${picked.name}.\n\n¿Tu consulta es de primera vez o control?\n1. Primera vez\n2. Control`
      );
      return;
    }

    if (step === 1.5) {
      const lower = val.toLowerCase();
      let chosenVisit = null;
      if (val === '1' || lower.includes('primera')) {
        chosenVisit = 'Primera vez';
      } else if (val === '2' || lower.includes('control')) {
        chosenVisit = 'Control';
      }

      if (!chosenVisit) {
        pushChat('bot', '⚠️ Responde con 1 (Primera vez) o 2 (Control).');
        return;
      }

      setDraft((d) => ({ ...d, visitType: chosenVisit }));
      setStep(2);
      pushChat(
        'bot',
        `Tipo de consulta: ${chosenVisit}.\n\nPaso 2: Indica el tipo de documento:\n1. CC\n2. TI\n3. RC\n4. PPT / CE`
      );
      return;
    }

    if (step === 2) {
      const docMap = { '1': 'CC', '2': 'TI', '3': 'RC', '4': 'PPT / CE' };
      const upper = val.toUpperCase();
      const chosen =
        docMap[val] ||
        (['CC', 'TI', 'RC', 'PPT', 'CE', 'PPT / CE', 'PPT/CE'].includes(upper) ? upper : null);

      if (!chosen) {
        pushChat('bot', '⚠️ Responde con 1 (CC), 2 (TI), 3 (RC) o 4 (PPT / CE).');
        return;
      }

      setDraft((d) => ({ ...d, docType: chosen }));
      setStep(3);
      pushChat('bot', 'Paso 3: Escribe el número de documento (sin puntos ni espacios):');
      return;
    }

    if (step === 3) {
      const cleanDoc = val.replace(/\D/g, '') || val;
      const existing = patientsDb.find((p) => p.docNumber === cleanDoc);
      setDraft((d) => ({ ...d, docNumber: cleanDoc }));

      if (existing) {
        setFoundPatient(existing);
        setStep(3.5);
        pushChat(
          'bot',
          `✨ Encontramos tus datos registrados:\n• Nombre: ${existing.fullName}\n• Nacimiento: ${existing.birthDate}\n• EPS: ${existing.eps}\n• Residencia: ${existing.location}\n• Teléfono: ${existing.phone}\n\n¿Confirmas estos datos?\n1. Sí, confirmar\n2. No, actualizar`
        );
      } else {
        setStep(4);
        pushChat('bot', 'Paso 4: Escribe el nombre completo del paciente:');
      }
      return;
    }

    if (step === 3.5) {
      if (val === '1' || val.toLowerCase().startsWith('s')) {
        const exempt = checkIsExempt(foundPatient.eps, draft.specialtyId);
        setDraft((d) => ({
          ...d,
          fullName: foundPatient.fullName,
          birthDate: foundPatient.birthDate,
          eps: foundPatient.eps,
          location: foundPatient.location,
          phone: foundPatient.phone,
          isExempt: exempt,
        }));

        setStep(9);
        if (exempt) {
          pushChat(
            'bot',
            `✅ Datos confirmados.\n\nℹ️ Para ${foundPatient.eps} en este servicio no requiere autorización.\nPaso 9 (Último): Adjunta la foto o PDF de tu orden médica y selecciona una fecha disponible:`
          );
        } else {
          pushChat(
            'bot',
            '✅ Datos confirmados.\n\nPaso 9 (Último): Adjunta la foto o PDF de tu orden médica y autorización, y selecciona una fecha disponible:'
          );
        }
      } else {
        setFoundPatient(null);
        setStep(4);
        pushChat('bot', 'Perfecto. Paso 4: Escribe el nombre completo del paciente:');
      }
      return;
    }

    if (step === 4) {
      setDraft((d) => ({ ...d, fullName: val }));
      setStep(5);
      pushChat('bot', 'Paso 5: Escribe la fecha de nacimiento (AAAA-MM-DD o DD/MM/AAAA):');
      return;
    }

    if (step === 5) {
      let normalizedDate = val;
      const slashMatch = val.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (slashMatch) {
        normalizedDate = `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
      }
      setDraft((d) => ({ ...d, birthDate: normalizedDate }));
      setStep(6);
      const epsMenu = epsList.map((e, idx) => `${idx + 1}. ${e}`).join('\n');
      pushChat('bot', `Paso 6: Selecciona o escribe la EPS del paciente:\n\n${epsMenu}`);
      return;
    }

    if (step === 6) {
      const num = parseInt(val, 10);
      const pickedEps =
        (!isNaN(num) && num >= 1 && num <= epsList.length ? epsList[num - 1] : null) ||
        epsList.find((e) => e.toLowerCase().includes(val.toLowerCase())) ||
        val;

      setDraft((d) => ({ ...d, eps: pickedEps }));
      setStep(7);
      pushChat('bot', 'Paso 7: Escribe la vereda o barrio de residencia:');
      return;
    }

    if (step === 7) {
      setDraft((d) => ({ ...d, location: val }));
      setStep(8);
      pushChat('bot', 'Paso 8: Escribe el número de teléfono o WhatsApp de contacto:');
      return;
    }

    if (step === 8) {
      const cleanPhone = val;
      setDraft((d) => ({
        ...d,
        phone: cleanPhone,
      }));
      setStep(8.5);
      pushChat(
        'bot',
        `Por favor revisa tus datos personales antes de continuar:\n• Documento: ${draft.docType} ${draft.docNumber}\n• Nombre completo: ${draft.fullName}\n• Fecha de nacimiento: ${draft.birthDate}\n• EPS: ${draft.eps}\n• Vereda / barrio: ${draft.location}\n• Teléfono: ${cleanPhone}\n\n¿Todo está correcto?\n1. Sí, está correcto\n2. No, corregir datos`
      );
      return;
    }

    if (step === 8.5) {
      const lower = val.toLowerCase();
      if (val === '1' || lower.startsWith('s') || lower.includes('correct')) {
        const exempt = checkIsExempt(draft.eps, draft.specialtyId);
        setDraft((d) => ({
          ...d,
          isExempt: exempt,
        }));
        setStep(9);

        if (exempt) {
          pushChat(
            'bot',
            `Datos confirmados. Tu EPS (${draft.eps}) está exenta de autorización en este servicio (solo requiere orden médica).\n\nPaso 9 (Último): Adjunta la foto o PDF de tu orden médica y selecciona una fecha disponible para preagendar:`
          );
        } else {
          pushChat(
            'bot',
            'Datos confirmados.\n\nPaso 9 (Último): Adjunta la foto o PDF de tu orden médica y de tu autorización, y selecciona una fecha disponible para preagendar:'
          );
        }
      } else if (val === '2' || lower.startsWith('n') || lower.includes('correg')) {
        setDraft((d) => ({
          ...d,
          docType: '',
          docNumber: '',
          fullName: '',
          birthDate: '',
          eps: '',
          location: '',
          phone: '',
        }));
        setFoundPatient(null);
        setStep(2);
        pushChat(
          'bot',
          'Sin problema, volvamos a llenar tus datos personales.\n\nPaso 2: Indica el tipo de documento:\n1. CC\n2. TI\n3. RC\n4. PPT / CE'
        );
      } else {
        pushChat(
          'bot',
          'Responde con 1 si tus datos están correctos o con 2 si deseas llenarlos nuevamente.'
        );
      }
      return;
    }
  };

  const handleFinishSupportsStep = ({ quota, fileName, note }) => {
    if (!quota) return;
    const spec = specialties.find((s) => s.id === draft.specialtyId);
    const newId = `REQ-${Math.floor(104 + Math.random() * 890)}`;

    const newReq = {
      id: newId,
      createdAt: 'Justo ahora',
      status: 'pending',
      specialtyId: draft.specialtyId,
      visitType: draft.visitType || 'Primera vez',
      quotaId: quota.id,
      date: quota.date,
      dayLabel: quota.dayLabel,
      docType: draft.docType,
      docNumber: draft.docNumber,
      fullName: draft.fullName,
      birthDate: draft.birthDate,
      eps: draft.eps,
      location: draft.location,
      phone: draft.phone,
      authNumber: '',
      isExempt: draft.isExempt,
      docImageTitle:
        fileName ||
        (draft.isExempt ? 'Soporte_Orden_Medica.pdf' : 'Soporte_Orden_y_Autorizacion.pdf'),
      docSimData: {
        remittedTo: ipsConfig.remissionName,
        diagnosis:
          note?.trim() ||
          (draft.specialtyId === 'gineco'
            ? 'Z34.9 - Control prenatal / Consulta especializada'
            : `Solicitud ${spec?.name || ''}`),
        orderDate: new Date().toISOString().slice(0, 10),
      },
      gestationalWeeks: '',
      modality: spec?.mode || 'arrival',
      assignedTime: '',
      adminNotes: '',
      rejectionReason: '',
      correctionDeadline: '',
      finalWhatsappMessage: '',
    };

    setAppointments((prev) => [newReq, ...prev]);

    setPatientsDb((prev) => {
      const others = prev.filter((p) => p.docNumber !== draft.docNumber);
      return [
        ...others,
        {
          docType: draft.docType,
          docNumber: draft.docNumber,
          fullName: draft.fullName,
          birthDate: draft.birthDate,
          eps: draft.eps,
          location: draft.location,
          phone: draft.phone,
        },
      ];
    });

    if (cloudConfig.autoSync && cloudConfig.syncUrl) {
      dispatchToCloud('NEW_APPOINTMENT_REQUEST', newReq);
    }

    pushChat(
      'user',
      `📎 ${fileName || 'Soporte adjunto'}${note ? ` — "${note}"` : ''} | 📅 ${quota.dayLabel}`
    );
    pushChat(
      'bot',
      'Hemos registrado tu solicitud de preagendamiento y los soportes adjuntos. Nuestro equipo verificará la información y los documentos correspondientes; una vez finalizada la validación, te enviaremos la respuesta o confirmación oficial por este medio en un plazo máximo de 24 horas.'
    );

    setDraft((d) => ({ ...d, supportFile: fileName, supportNote: note, quotaId: quota.id }));
    setStep(10);
    notify(`Preagendamiento ${newId} enviado a Bandeja de Validación.`);
  };

  const availableQuotas = quotas.filter(
    (q) => q.specialtyId === draft.specialtyId && getQuotaStats(q).free > 0
  );

  const outboundLog = appointments.filter(
    (a) => (a.status === 'approved' || a.status === 'rejected') && a.finalWhatsappMessage
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 flex flex-col bg-[#efeae2] rounded-2xl shadow-md border border-slate-300 overflow-hidden h-[690px]">
        <div className="bg-[#075e54] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/30 border border-emerald-300/40 flex items-center justify-center font-bold text-sm">
              WA
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-sm">Bot de Agendamiento — Paso a Paso</h2>
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              </div>
              <p className="text-[11px] text-emerald-100">
                Paso {Math.min(Math.ceil(step), 9)} de 9 • Sin mensajes intermedios
              </p>
            </div>
          </div>

          <button
            onClick={resetChat}
            className="text-xs bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reiniciar Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px]">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm whitespace-pre-line ${
                  m.sender === 'user'
                    ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none'
                    : 'bg-white text-slate-800 rounded-tl-none border border-slate-200/70'
                }`}
              >
                <div>{m.text}</div>
                <div className="text-[10px] text-slate-400 text-right mt-1">{m.time}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-slate-100 border-t border-slate-200 px-3 py-2">
          {step === 1 && (
            <div className="flex flex-wrap gap-1.5">
              {specialties.map((s, idx) => (
                <button
                  key={s.id}
                  onClick={() => handleUserSubmit(String(idx + 1))}
                  className="text-xs bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-300 px-2.5 py-1.5 rounded-lg font-medium transition"
                >
                  {idx + 1}. {s.name}
                </button>
              ))}
            </div>
          )}

          {step === 1.5 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => handleUserSubmit('1')}
                className="text-xs bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-300 px-3 py-1.5 rounded-lg font-medium transition"
              >
                1. Primera vez
              </button>
              <button
                onClick={() => handleUserSubmit('2')}
                className="text-xs bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-300 px-3 py-1.5 rounded-lg font-medium transition"
              >
                2. Control
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { k: '1', label: '1. CC' },
                { k: '2', label: '2. TI' },
                { k: '3', label: '3. RC' },
                { k: '4', label: '4. PPT / CE' },
              ].map((item) => (
                <button
                  key={item.k}
                  onClick={() => handleUserSubmit(item.k)}
                  className="text-xs bg-white hover:bg-emerald-50 border border-slate-300 px-3 py-1.5 rounded-lg font-medium"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-500">
                Escribe el número de documento del paciente (sin puntos ni espacios).
              </span>
            </div>
          )}

          {step === 3.5 && (
            <div className="flex gap-2">
              <button
                onClick={() => handleUserSubmit('1')}
                className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium"
              >
                1. Sí, confirmar datos
              </button>
              <button
                onClick={() => handleUserSubmit('2')}
                className="text-xs bg-white border border-slate-300 px-3 py-1.5 rounded-lg font-medium"
              >
                2. No, actualizar
              </button>
            </div>
          )}

          {step === 8.5 && (
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => handleUserSubmit('1')}
                className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium"
              >
                1. Sí, está correcto
              </button>
              <button
                onClick={() => handleUserSubmit('2')}
                className="text-xs bg-white border border-slate-300 text-slate-800 px-3 py-1.5 rounded-lg font-medium"
              >
                2. No, corregir datos
              </button>
            </div>
          )}

          {step === 6 && (
            <div className="flex flex-wrap gap-1.5">
              {epsList.map((e, i) => (
                <button
                  key={e}
                  onClick={() => handleUserSubmit(String(i + 1))}
                  className="text-xs bg-white hover:bg-emerald-50 border border-slate-300 px-2.5 py-1.5 rounded-lg font-medium"
                >
                  {i + 1}. {e}
                </button>
              ))}
            </div>
          )}

          {step === 9 && (
            <StepNineSupportComposer
              isExempt={draft.isExempt}
              availableQuotas={availableQuotas}
              getQuotaStats={getQuotaStats}
              onFinish={handleFinishSupportsStep}
            />
          )}

          {step === 10 && (
            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 gap-2">
              <span className="text-xs font-medium text-emerald-900">
                Preagendamiento creado. Queda en espera de validación de soportes.
              </span>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={resetChat}
                  className="text-xs bg-white border border-slate-300 px-3 py-1.5 rounded-lg font-medium hover:bg-slate-50"
                >
                  Nuevo usuario
                </button>
                <button
                  onClick={goToValidation}
                  className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg font-medium hover:bg-blue-700 flex items-center gap-1"
                >
                  <span>Validar</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {step < 9 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUserSubmit();
            }}
            className="bg-[#f0f2f5] px-3 py-2.5 flex items-center gap-2 border-t border-slate-200"
          >
            <input
              type={step === 5 ? 'date' : 'text'}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Escribe tu respuesta..."
              className="flex-1 bg-white border border-slate-300 rounded-full px-4 py-2 text-sm focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-sm transition shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <span>Datos Capturados en el Flujo</span>
            </h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
              En vivo
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Servicio</span>
              <span className="font-semibold text-slate-800">
                {specialties.find((s) => s.id === draft.specialtyId)?.name || '—'}
                {draft.visitType ? ` (${draft.visitType})` : ''}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Documento</span>
              <span className="font-semibold text-slate-800">
                {draft.docType ? `${draft.docType} ${draft.docNumber}` : '—'}
              </span>
            </div>
            <div className="col-span-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Nombre Completo</span>
              <span className="font-semibold text-slate-800">{draft.fullName || '—'}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Nacimiento / Edad</span>
              <span className="font-semibold text-slate-800">
                {draft.birthDate
                  ? `${draft.birthDate} (${calculateAge(draft.birthDate)} años)`
                  : '—'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">EPS</span>
              <span className="font-semibold text-slate-800">{draft.eps || '—'}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Vereda / Barrio</span>
              <span className="font-semibold text-slate-800">{draft.location || '—'}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Teléfono</span>
              <span className="font-semibold text-slate-800">{draft.phone || '—'}</span>
            </div>
            <div className="col-span-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 block">Soporte Requerido al Usuario</span>
              <span className="font-semibold text-slate-800">
                {draft.eps
                  ? draft.isExempt
                    ? 'Solo Foto/PDF de Orden Médica (EPS exenta)'
                    : 'Foto/PDF de Orden Médica + Autorización'
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-600" />
              <span>Registro de Mensajes Salientes Enviados</span>
            </h3>
            <span className="text-xs text-slate-400">{outboundLog.length}</span>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Se envían únicamente cuando el validador aprueba o rechaza una solicitud.
          </p>

          <div className="space-y-2.5 max-h-[250px] overflow-y-auto pr-1">
            {outboundLog.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                Sin mensajes finales enviados todavía.
              </div>
            ) : (
              outboundLog.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border text-xs whitespace-pre-line ${
                    item.status === 'approved'
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-rose-50/70 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold mb-1">
                    <span>
                      {item.fullName} ({item.phone})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] text-white ${
                        item.status === 'approved' ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}
                    >
                      {item.status === 'approved' ? 'APROBADA' : 'RECHAZADA'}
                    </span>
                  </div>
                  <div className="text-slate-700">{item.finalWhatsappMessage}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepNineSupportComposer({ isExempt, availableQuotas, getQuotaStats, onFinish }) {
  const [fileName, setFileName] = useState(
    isExempt ? 'Foto_Orden_Medica.pdf' : 'Foto_Orden_y_Autorizacion.pdf'
  );
  const [note, setNote] = useState('');
  const [quotaId, setQuotaId] = useState(availableQuotas[0]?.id || '');

  useEffect(() => {
    if (availableQuotas.length > 0 && !availableQuotas.some((q) => q.id === quotaId)) {
      setQuotaId(availableQuotas[0].id);
    }
  }, [availableQuotas, quotaId]);

  if (availableQuotas.length === 0) {
    return (
      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
        No hay fechas con cupos libres en este momento para el servicio seleccionado.
      </div>
    );
  }

  return (
    <div className="bg-white p-3 rounded-xl border border-slate-300 space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Soporte ({isExempt ? 'Solo Foto/PDF Orden Médica' : 'Foto/PDF Orden + Autorización'})
          </label>
          <select
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
          >
            {isExempt ? (
              <>
                <option value="Foto_Orden_Medica.jpg">🖼️ Foto_Orden_Medica.jpg</option>
                <option value="Orden_Medica_PDF.pdf">📄 Orden_Medica_PDF.pdf</option>
              </>
            ) : (
              <>
                <option value="Foto_Orden_y_Autorizacion.pdf">
                  📄 Foto_Orden_y_Autorizacion.pdf
                </option>
                <option value="Soportes_Completos_WA.jpg">🖼️ Soportes_Completos_WA.jpg</option>
              </>
            )}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Fecha disponible para preagendar
          </label>
          <select
            value={quotaId}
            onChange={(e) => setQuotaId(e.target.value)}
            className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
          >
            {availableQuotas.map((q) => (
              <option key={q.id} value={q.id}>
                {q.dayLabel} ({getQuotaStats(q).free} libres)
              </option>
            ))}
          </select>
        </div>
      </div>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Nota opcional del usuario..."
        className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
      />

      <button
        onClick={() => {
          const chosen = availableQuotas.find((q) => q.id === quotaId);
          onFinish({ quota: chosen, fileName, note });
        }}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2 rounded-lg transition"
      >
        Enviar Soportes y Preagendar
      </button>
    </div>
  );
}

// ============================================================================
// PESTAÑA 2: BANDEJA DE VALIDACIÓN
// ============================================================================

function ValidationInboxTab({
  appointments,
  setAppointments,
  specialties,
  quotas = [],
  getQuotaStats = () => ({ free: 0 }),
  ipsConfig,
  cloudConfig,
  dispatchToCloud,
  exemptRules,
  ultrasoundRules,
  usedAuths,
  setUsedAuths,
  notify,
}) {
  const [statusFilter, setStatusFilter] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState(() => {
    const firstPending = appointments.find((a) => a.status === 'pending');
    return firstPending ? firstPending.id : appointments[0]?.id || null;
  });

  const [gestWeeks, setGestWeeks] = useState('');
  const [reviewAuthCode, setReviewAuthCode] = useState('');
  const [confirmMode, setConfirmMode] = useState('arrival');
  const [exactTime, setExactTime] = useState('08:20 AM');
  const [rescheduleQuotaId, setRescheduleQuotaId] = useState('');
  const [manualDateOverride, setManualDateOverride] = useState('');
  const [dateChangeReason, setDateChangeReason] = useState('');
  const [optionalNote, setOptionalNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState(REJECTION_REASONS[0]);
  const [correctionDeadline, setCorrectionDeadline] = useState('');
  const [zoomDoc, setZoomDoc] = useState(false);

  const filteredList = useMemo(() => {
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          a.fullName.toLowerCase().includes(q) ||
          a.docNumber.toLowerCase().includes(q) ||
          a.authNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, statusFilter, searchTerm]);

  const activeReq = appointments.find((a) => a.id === selectedId) || filteredList[0] || null;

  useEffect(() => {
    if (!activeReq) return;
    const spec = specialties.find((s) => s.id === activeReq.specialtyId);
    setGestWeeks(activeReq.gestationalWeeks || '');
    setReviewAuthCode(activeReq.authNumber || '');
    setConfirmMode(activeReq.modality || spec?.mode || 'arrival');
    setExactTime(activeReq.assignedTime || '08:20 AM');
    setRescheduleQuotaId(activeReq.quotaId || '');
    setManualDateOverride(activeReq.manualDateOverride || '');
    setDateChangeReason(activeReq.dateChangeReason || '');
    setOptionalNote(activeReq.adminNotes || '');
    setRejectionReason(activeReq.rejectionReason || REJECTION_REASONS[0]);
    setCorrectionDeadline(activeReq.correctionDeadline || activeReq.date);
    setZoomDoc(false);
  }, [activeReq?.id]);

  const availableServiceQuotas = useMemo(() => {
    if (!activeReq) return [];
    return quotas.filter(
      (q) =>
        q.specialtyId === activeReq.specialtyId &&
        (q.id === activeReq.quotaId || getQuotaStats(q).free > 0)
    );
  }, [activeReq, quotas, getQuotaStats]);

  const selectedQuotaObj = useMemo(() => {
    if (!activeReq) return null;
    const baseQuota =
      quotas.find((q) => q.id === (rescheduleQuotaId || activeReq.quotaId)) || {
        id: activeReq.quotaId,
        date: activeReq.date,
        dayLabel: activeReq.dayLabel,
      };

    if (manualDateOverride.trim()) {
      const cleanManualDate = manualDateOverride.trim();
      let formattedLabel = cleanManualDate;
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleanManualDate)) {
        const parsed = new Date(`${cleanManualDate}T00:00:00`);
        if (!isNaN(parsed.getTime())) {
          const dayStr = parsed.toLocaleDateString('es-CO', {
            weekday: 'long',
            day: '2-digit',
            month: 'short',
          });
          formattedLabel = dayStr.charAt(0).toUpperCase() + dayStr.slice(1);
        }
      }
      return {
        id: baseQuota.id,
        date: cleanManualDate,
        dayLabel: formattedLabel,
      };
    }

    return baseQuota;
  }, [activeReq, quotas, rescheduleQuotaId, manualDateOverride]);

  const isDateChanged = Boolean(
    activeReq &&
      selectedQuotaObj &&
      (selectedQuotaObj.id !== activeReq.quotaId || selectedQuotaObj.date !== activeReq.date)
  );

  const duplicateMatch = useMemo(() => {
    const cleanCode = reviewAuthCode.trim().toUpperCase();
    if (!activeReq || activeReq.isExempt || !cleanCode) return null;
    return usedAuths.find((u) => u.code.trim().toUpperCase() === cleanCode);
  }, [activeReq, reviewAuthCode, usedAuths]);

  const isExemptByRule = useMemo(() => {
    if (!activeReq) return false;
    return (
      activeReq.isExempt ||
      exemptRules.some((r) => r.eps === activeReq.eps && r.specialtyId === activeReq.specialtyId)
    );
  }, [activeReq, exemptRules]);

  const matchedUltrasound = useMemo(() => {
    const weeks = parseFloat(gestWeeks);
    if (isNaN(weeks)) return null;
    return ultrasoundRules.find((r) => weeks >= r.minWeek && weeks <= r.maxWeek) || null;
  }, [gestWeeks, ultrasoundRules]);

  const handleApprove = () => {
    if (!activeReq) return;
    const spec = specialties.find((s) => s.id === activeReq.specialtyId);
    const cleanAuth = reviewAuthCode.trim().toUpperCase();

    if (isDateChanged && !dateChangeReason.trim()) {
      notify(
        'Escribe el motivo del cambio de fecha para explicárselo con claridad al usuario.',
        'error'
      );
      return;
    }

    const targetQuota = selectedQuotaObj || {
      id: activeReq.quotaId,
      date: activeReq.date,
      dayLabel: activeReq.dayLabel,
    };

    const modeLine =
      confirmMode === 'arrival'
        ? 'Modalidad: Atención por orden de llegada.'
        : `Hora asignada: ${exactTime}`;

    const dateChangeLine = isDateChanged
      ? `\nAjuste de fecha: Tu cita pasó de ${activeReq.dayLabel} (${activeReq.date}) a ${targetQuota.dayLabel} (${targetQuota.date}).\nMotivo: ${dateChangeReason.trim()}`
      : '';

    const noteLine = optionalNote.trim() ? `\nObservación: ${optionalNote.trim()}` : '';
    const visitLabel = activeReq.visitType ? ` (${activeReq.visitType})` : '';

    const finalMsg = `CITA APROBADA - ${ipsConfig.remissionName}\n\nHola ${activeReq.fullName}, tu cita de ${spec?.name || ''}${visitLabel} ha sido confirmada.\nFecha: ${targetQuota.dayLabel} (${targetQuota.date})\n${modeLine}${dateChangeLine}${noteLine}`;

    if (!isExemptByRule && cleanAuth && !duplicateMatch) {
      setUsedAuths((prev) => [
        {
          code: cleanAuth,
          patient: activeReq.fullName,
          date: targetQuota.date,
          service: spec?.name || '',
        },
        ...prev,
      ]);
    }

    setAppointments((prev) =>
      prev.map((a) =>
        a.id === activeReq.id
          ? {
              ...a,
              status: 'approved',
              quotaId: targetQuota.id,
              date: targetQuota.date,
              dayLabel: targetQuota.dayLabel,
              manualDateOverride: manualDateOverride.trim(),
              dateChangeReason: isDateChanged ? dateChangeReason.trim() : '',
              authNumber: cleanAuth,
              gestationalWeeks: gestWeeks,
              modality: confirmMode,
              assignedTime: confirmMode === 'scheduled' ? exactTime : '',
              adminNotes: optionalNote,
              finalWhatsappMessage: finalMsg,
            }
          : a
      )
    );

    if (cloudConfig.whatsappWebhookUrl) {
      dispatchToCloud(
        'SEND_WHATSAPP_MESSAGE',
        {
          to: activeReq.phone,
          appointmentId: activeReq.id,
          status: 'approved',
          message: finalMsg,
        },
        cloudConfig.whatsappWebhookUrl
      );
    }

    notify(`Solicitud ${activeReq.id} aprobada y mensaje final enviado.`);
  };

  const handleReject = () => {
    if (!activeReq) return;
    const spec = specialties.find((s) => s.id === activeReq.specialtyId);

    const finalMsg = `❌ CITA RECHAZADA - ${ipsConfig.remissionName}\n\nHola ${activeReq.fullName}, tu preagendamiento para ${spec?.name || ''} (${activeReq.dayLabel}) fue rechazado.\n⚠️ Motivo: ${rejectionReason}\n⏳ Fecha límite de corrección: ${correctionDeadline || activeReq.date} (antes de la cita).`;

    setAppointments((prev) =>
      prev.map((a) =>
        a.id === activeReq.id
          ? {
              ...a,
              status: 'rejected',
              gestationalWeeks: gestWeeks,
              rejectionReason,
              correctionDeadline,
              finalWhatsappMessage: finalMsg,
            }
          : a
      )
    );

    if (cloudConfig.whatsappWebhookUrl) {
      dispatchToCloud(
        'SEND_WHATSAPP_MESSAGE',
        {
          to: activeReq.phone,
          appointmentId: activeReq.id,
          status: 'rejected',
          message: finalMsg,
        },
        cloudConfig.whatsappWebhookUrl
      );
    }

    notify(`Solicitud ${activeReq.id} rechazada; cupo liberado y mensaje enviado.`, 'error');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'pending', label: 'Pendientes' },
            { id: 'approved', label: 'Aprobadas' },
            { id: 'rejected', label: 'Rechazadas' },
            { id: 'all', label: 'Todas' },
          ].map((f) => {
            const cnt =
              f.id === 'all'
                ? appointments.length
                : appointments.filter((a) => a.status === f.id).length;
            return (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                  statusFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[11px] ${
                    statusFilter === f.id ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar paciente, doc o código..."
            className="text-xs border border-slate-300 rounded-xl pl-8 pr-3 py-2 bg-slate-50 w-full sm:w-56"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-2.5 max-h-[730px] overflow-y-auto pr-1">
          {filteredList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
              No hay solicitudes en este filtro.
            </div>
          ) : (
            filteredList.map((item) => {
              const spec = specialties.find((s) => s.id === item.specialtyId);
              const isSelected = activeReq?.id === item.id;
              const isDup =
                !item.isExempt &&
                usedAuths.some(
                  (u) => u.code.trim().toUpperCase() === item.authNumber.trim().toUpperCase()
                );

              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition ${
                    isSelected
                      ? 'bg-blue-50/70 border-blue-500 ring-1 ring-blue-500'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-slate-400">{item.id}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        item.status === 'pending'
                          ? 'bg-amber-100 text-amber-800'
                          : item.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {item.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="font-bold text-sm text-slate-900 truncate">{item.fullName}</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {spec?.name}
                    {item.visitType ? ` (${item.visitType})` : ''} •{' '}
                    <span className="font-semibold text-blue-700">{item.dayLabel}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium">
                      {item.eps}
                    </span>
                    {isDup && item.status === 'pending' && (
                      <span className="text-[10px] bg-rose-100 text-rose-800 px-2 py-0.5 rounded-md font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Duplicada
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8">
          {!activeReq ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-sm">
              Selecciona una solicitud para validar.
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-900">{activeReq.fullName}</h2>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                      {specialties.find((s) => s.id === activeReq.specialtyId)?.name}
                    </span>
                    {activeReq.visitType && (
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
                        {activeReq.visitType}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {activeReq.docType} {activeReq.docNumber} •{' '}
                    <strong>{calculateAge(activeReq.birthDate)} años</strong> • EPS:{' '}
                    <strong>{activeReq.eps}</strong> • Residencia:{' '}
                    <strong>{activeReq.location}</strong> • Tel: <strong>{activeReq.phone}</strong>
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl text-right">
                  <span className="text-[10px] uppercase text-slate-400 font-bold block">
                    Preagendado
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {activeReq.dayLabel} ({activeReq.date})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200 text-xs">
                  <span className="text-blue-700 font-semibold flex items-center gap-1.5 mb-0.5">
                    <Building2 className="w-3.5 h-3.5" />
                    Nombre Exacto de Remisión Esperado:
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {ipsConfig.remissionName}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-xl border text-xs ${
                    duplicateMatch && activeReq.status === 'pending'
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : isExemptByRule
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <span className="font-semibold block mb-1">
                    {isExemptByRule
                      ? 'EPS Exenta de Autorización (Solo soporte de orden médica)'
                      : 'Validar N° de Autorización visto en el soporte:'}
                  </span>
                  {!isExemptByRule ? (
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={reviewAuthCode}
                        onChange={(e) => setReviewAuthCode(e.target.value)}
                        placeholder="Digita aquí el N° de autorización que ves en la foto/PDF..."
                        className="w-full font-mono font-bold text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                      />
                      {duplicateMatch && activeReq.status === 'pending' && (
                        <span className="px-2 py-1 rounded-full bg-rose-600 text-white text-[10px] font-bold shrink-0">
                          YA USADA ({duplicateMatch.date})
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-emerald-800 font-medium">
                      No requiere número ni soporte de autorización.
                    </span>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>Soporte Adjunto: {activeReq.docImageTitle}</span>
                  </span>
                  <button
                    onClick={() => setZoomDoc((z) => !z)}
                    className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{zoomDoc ? 'Contraer vista' : 'Ampliar soporte'}</span>
                  </button>
                </div>

                <div
                  className={`bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700 space-y-1 transition-all ${
                    zoomDoc ? 'text-sm p-4 shadow-inner' : ''
                  }`}
                >
                  <p>
                    <strong>Remitido a:</strong>{' '}
                    {activeReq.docSimData?.remittedTo ||
                      ipsConfig.remissionName ||
                      'Sin especificar'}
                  </p>
                  <p>
                    <strong>Diagnóstico / Nota:</strong> {activeReq.docSimData?.diagnosis || '—'}
                  </p>
                  <p>
                    <strong>Fecha de orden:</strong> {activeReq.docSimData?.orderDate || '—'}
                  </p>
                </div>
              </div>

              {activeReq.specialtyId === 'gineco' && (
                <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                      <Baby className="w-4 h-4 text-teal-700" />
                      <span>Semanas de gestación registradas en la orden:</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="42"
                      value={gestWeeks}
                      onChange={(e) => setGestWeeks(e.target.value)}
                      placeholder="Ej. 12, 22, 32..."
                      className="w-28 text-xs border border-teal-300 rounded-lg px-2.5 py-1.5 bg-white font-bold text-slate-900"
                    />
                  </div>

                  {matchedUltrasound ? (
                    <div className="bg-white border border-teal-200 rounded-lg p-2.5 text-xs text-teal-950">
                      <span className="font-bold text-teal-700">
                        Ecografía aplicable ({matchedUltrasound.name} — CUPS {matchedUltrasound.cups}):
                      </span>{' '}
                      {matchedUltrasound.indication}
                    </div>
                  ) : (
                    <p className="text-[11px] text-teal-700">
                      Ingresa las semanas de gestación para verificar si corresponde ecografía
                      facturable por el ginecólogo.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                  <h4 className="text-xs font-bold text-emerald-900 uppercase">
                    Aprobar y Enviar Confirmación
                  </h4>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmMode('arrival')}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                        confirmMode === 'arrival'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Orden de llegada
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMode('scheduled')}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                        confirmMode === 'scheduled'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Con hora exacta
                    </button>
                  </div>

                  {confirmMode === 'scheduled' && (
                    <input
                      type="text"
                      value={exactTime}
                      onChange={(e) => setExactTime(e.target.value)}
                      placeholder="Ej. 08:20 AM"
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    />
                  )}

                  <div className="p-2.5 rounded-lg bg-white border border-emerald-200/80 space-y-2">
                    <label className="block text-[11px] font-semibold text-emerald-950">
                      Fecha asignada (puedes cambiarla si requiere ser antes o después):
                    </label>
                    <select
                      value={rescheduleQuotaId || activeReq.quotaId}
                      onChange={(e) => {
                        setRescheduleQuotaId(e.target.value);
                        setManualDateOverride('');
                      }}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
                    >
                      {availableServiceQuotas.length === 0 ? (
                        <option value={activeReq.quotaId}>
                          {activeReq.dayLabel} ({activeReq.date})
                        </option>
                      ) : (
                        availableServiceQuotas.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.dayLabel} ({q.date})
                            {q.id === activeReq.quotaId
                              ? ' — Preagendada'
                              : ` — ${getQuotaStats(q).free} libres`}
                          </option>
                        ))
                      )}
                    </select>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        O escribe la fecha manualmente (ej. 2026-12-15 o 15 de diciembre):
                      </label>
                      <input
                        type="text"
                        value={manualDateOverride}
                        onChange={(e) => setManualDateOverride(e.target.value)}
                        placeholder="Escribir fecha manual..."
                        className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                      />
                    </div>

                    {isDateChanged && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold text-amber-900">
                          Explicación para el usuario sobre el cambio de fecha:
                        </label>
                        <input
                          type="text"
                          value={dateChangeReason}
                          onChange={(e) => setDateChangeReason(e.target.value)}
                          placeholder="Ej. Por semanas de gestación o necesidad clínica se programa en esta fecha..."
                          className="w-full text-xs border border-amber-300 rounded-lg px-2.5 py-1.5 bg-amber-50/50"
                        />
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={optionalNote}
                    onChange={(e) => setOptionalNote(e.target.value)}
                    placeholder="Observación adicional (ej. Llevar documento original)..."
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                  />

                  <button
                    onClick={handleApprove}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Aprobar y Enviar Mensaje</span>
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-200 space-y-2.5">
                  <h4 className="text-xs font-bold text-rose-900 uppercase">
                    Rechazar y Pedir Corrección
                  </h4>
                  <select
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    {REJECTION_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <div>
                    <label className="block text-[11px] text-rose-800 font-medium mb-0.5">
                      Fecha límite para corregir:
                    </label>
                    <input
                      type="date"
                      value={correctionDeadline}
                      onChange={(e) => setCorrectionDeadline(e.target.value)}
                      className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    />
                  </div>

                  <button
                    onClick={handleReject}
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Rechazar y Enviar Motivo</span>
                  </button>
                </div>
              </div>

              {activeReq.finalWhatsappMessage && (
                <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-xs whitespace-pre-line">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold block mb-1">
                    Último mensaje enviado al paciente:
                  </span>
                  {activeReq.finalWhatsappMessage}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PESTAÑA 3: CUPOS Y VENTANILLA
// ============================================================================

function QuotasAndWalkInTab({
  specialties,
  quotas,
  setQuotas,
  getQuotaStats,
  onRemoveService,
  notify,
}) {
  const [specId, setSpecId] = useState(specialties[0]?.id || '');
  const [dateVal, setDateVal] = useState('');
  const [totalSlots, setTotalSlots] = useState(20);

  useEffect(() => {
    if (specialties.length > 0 && !specialties.some((s) => s.id === specId)) {
      setSpecId(specialties[0].id);
    }
  }, [specialties, specId]);

  const handleCreateQuota = (e) => {
    e.preventDefault();
    if (!specId || !dateVal) return;
    const label = new Date(`${dateVal}T00:00:00`).toLocaleDateString('es-CO', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
    });
    const newQ = {
      id: `Q-${Date.now()}`,
      specialtyId: specId,
      date: dateVal,
      dayLabel: label.charAt(0).toUpperCase() + label.slice(1),
      total: Math.max(1, Number(totalSlots) || 1),
      walkInTaken: 0,
    };
    setQuotas((prev) => [...prev, newQ]);
    setDateVal('');
    notify('Fecha y cupos agregados a la agenda.');
  };

  const adjustWalkIn = (quotaId, delta) => {
    setQuotas((prev) =>
      prev.map((q) => {
        if (q.id !== quotaId) return q;
        const nextWalkIn = Math.max(0, Math.min(q.total, q.walkInTaken + delta));
        return { ...q, walkInTaken: nextWalkIn };
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 mb-1">
          Abrir Fecha de Atención y Cupos
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Programa las fechas en que atiende cada servicio prestado y controla los cupos compartidos
          con ventanilla.
        </p>

        {specialties.length === 0 ? (
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
            Primero agrega al menos un servicio en la pestaña <strong>Reglas y Nube</strong>.
          </div>
        ) : (
          <form onSubmit={handleCreateQuota} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={specId}
              onChange={(e) => setSpecId(e.target.value)}
              className="sm:col-span-5 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
            >
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateVal}
              onChange={(e) => setDateVal(e.target.value)}
              required
              className="sm:col-span-4 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
            />
            <input
              type="number"
              min="1"
              max="200"
              value={totalSlots}
              onChange={(e) => setTotalSlots(e.target.value)}
              placeholder="Total cupos"
              className="sm:col-span-2 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
            />
            <button
              type="submit"
              className="sm:col-span-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2.5 rounded-xl flex items-center justify-center"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {quotas.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
            No hay fechas abiertas todavía.
          </div>
        ) : (
          quotas.map((q) => {
            const spec = specialties.find((s) => s.id === q.specialtyId);
            const stats = getQuotaStats(q);
            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                      {spec?.name || 'Servicio'}
                    </span>
                    <button
                      onClick={() => setQuotas((prev) => prev.filter((item) => item.id !== q.id))}
                      className="text-slate-400 hover:text-rose-600 p-1"
                      title="Eliminar fecha"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm mt-2">
                    {q.dayLabel} ({q.date})
                  </h3>

                  <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="text-slate-400 block text-[10px]">Ventanilla</span>
                      <span className="font-bold text-slate-800">{stats.walkIn}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="text-slate-400 block text-[10px]">Bot WA</span>
                      <span className="font-bold text-slate-800">{stats.waActive}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-emerald-700 block text-[10px]">Libres</span>
                      <span className="font-bold text-emerald-800">{stats.free}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    onClick={() => adjustWalkIn(q.id, -1)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1"
                  >
                    <Minus className="w-3 h-3" />
                    <span>Liberar 1</span>
                  </button>
                  <button
                    onClick={() => adjustWalkIn(q.id, 1)}
                    disabled={stats.free === 0}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>1 Cupo Ventanilla</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {specialties.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-2">
            Servicios Actualmente Prestados ({specialties.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {specialties.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs"
              >
                <span className="font-semibold text-slate-800">{s.name}</span>
                <button
                  onClick={() => onRemoveService(s.id)}
                  className="text-rose-500 hover:text-rose-700"
                  title="Eliminar servicio no prestado"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PESTAÑA 4: REGLAS, NUBE Y WHATSAPP REAL
// ============================================================================

function RulesAndConfigTab({
  ipsConfig,
  setIpsConfig,
  cloudConfig,
  setCloudConfig,
  onPullCloud,
  onPushCloud,
  onCredsUpdated,
  specialties,
  setSpecialties,
  quotas,
  setQuotas,
  onRemoveService,
  onApplyLaunchPreset,
  epsList,
  setEpsList,
  exemptRules,
  setExemptRules,
  ultrasoundRules,
  setUltrasoundRules,
  usedAuths,
  setUsedAuths,
  notify,
}) {
  const [remissionName, setRemissionName] = useState(ipsConfig.remissionName || '');
  const [nit, setNit] = useState(ipsConfig.nit || '');

  const [syncUrl, setSyncUrl] = useState(cloudConfig.syncUrl || '');
  const [whatsappWebhookUrl, setWhatsappWebhookUrl] = useState(
    cloudConfig.whatsappWebhookUrl || ''
  );
  const [autoSync, setAutoSync] = useState(Boolean(cloudConfig.autoSync));

  const initialCreds = getSupabaseCredentials();
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(initialCreds.url || '');
  const [supabaseAnonKeyInput, setSupabaseAnonKeyInput] = useState(initialCreds.anonKey || '');

  const [newSpecName, setNewSpecName] = useState('');
  const [newSpecIdType, setNewSpecIdType] = useState('general');
  const [newSpecMode, setNewSpecMode] = useState('arrival');
  const [newSpecDate, setNewSpecDate] = useState('');
  const [dateInputsBySpec, setDateInputsBySpec] = useState({});

  const [newEpsName, setNewEpsName] = useState('');
  const [exEps, setExEps] = useState(epsList[0] || '');
  const [exSpec, setExSpec] = useState(specialties[0]?.id || '');
  const [exNote, setExNote] = useState('');

  const [minW, setMinW] = useState('');
  const [maxW, setMaxW] = useState('');
  const [ecoName, setEcoName] = useState('');
  const [ecoCups, setEcoCups] = useState('');

  const [usedCodesInput, setUsedCodesInput] = useState('');

  useEffect(() => {
    setRemissionName(ipsConfig.remissionName || '');
    setNit(ipsConfig.nit || '');
  }, [ipsConfig]);

  useEffect(() => {
    setSyncUrl(cloudConfig.syncUrl || '');
    setWhatsappWebhookUrl(cloudConfig.whatsappWebhookUrl || '');
    setAutoSync(Boolean(cloudConfig.autoSync));
  }, [cloudConfig]);

  useEffect(() => {
    if (specialties.length > 0 && !specialties.some((s) => s.id === exSpec)) {
      setExSpec(specialties[0].id);
    }
  }, [specialties, exSpec]);

  const handleSaveSupabaseCreds = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        'mv_supabase_creds_v1',
        JSON.stringify({
          url: supabaseUrlInput.trim(),
          anonKey: supabaseAnonKeyInput.trim(),
        })
      );
      if (onCredsUpdated) onCredsUpdated();
      notify('Credenciales de Supabase guardadas y sincronizando.');
    } catch {
      notify('No se pudieron guardar las credenciales.', 'error');
    }
  };

  const handleSaveCloud = (e) => {
    e.preventDefault();
    setCloudConfig({
      syncUrl: syncUrl.trim(),
      whatsappWebhookUrl: whatsappWebhookUrl.trim(),
      autoSync,
    });
    notify('Configuración de nube y webhook de WhatsApp guardada.');
  };

  const handleSaveIps = (e) => {
    e.preventDefault();
    setIpsConfig({ remissionName: remissionName.trim(), nit: nit.trim() });
    notify('Datos de la IPS guardados.');
  };

  const handleAddSpecialty = (e) => {
    e.preventDefault();
    if (!newSpecName.trim()) return;
    const id =
      newSpecIdType === 'gineco' && !specialties.some((s) => s.id === 'gineco')
        ? 'gineco'
        : `spec-${Date.now()}`;

    setSpecialties((prev) => [
      ...prev,
      {
        id,
        name: newSpecName.trim(),
        frequency: '1 día al mes',
        mode: newSpecMode,
      },
    ]);

    if (newSpecDate) {
      const label = new Date(`${newSpecDate}T00:00:00`).toLocaleDateString('es-CO', {
        weekday: 'long',
        day: '2-digit',
        month: 'short',
      });
      setQuotas((prev) => [
        ...prev,
        {
          id: `Q-${Date.now()}`,
          specialtyId: id,
          date: newSpecDate,
          dayLabel: label.charAt(0).toUpperCase() + label.slice(1),
          total: 20,
          walkInTaken: 0,
        },
      ]);
    }

    setNewSpecName('');
    setNewSpecDate('');
    notify('Servicio agregado al sistema.');
  };

  const handleAddServiceDate = (specId) => {
    const d = dateInputsBySpec[specId];
    if (!d) return;
    const label = new Date(`${d}T00:00:00`).toLocaleDateString('es-CO', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
    });
    setQuotas((prev) => [
      ...prev,
      {
        id: `Q-${Date.now()}`,
        specialtyId: specId,
        date: d,
        dayLabel: label.charAt(0).toUpperCase() + label.slice(1),
        total: 20,
        walkInTaken: 0,
      },
    ]);
    setDateInputsBySpec((prev) => ({ ...prev, [specId]: '' }));
    notify('Fecha agregada al servicio.');
  };

  const handleDeleteServiceDate = (quotaId) => {
    setQuotas((prev) => prev.filter((q) => q.id !== quotaId));
    notify('Fecha eliminada del servicio.');
  };

  const handleAddEps = (e) => {
    e.preventDefault();
    const clean = newEpsName.trim();
    if (!clean || epsList.includes(clean)) return;
    setEpsList((prev) => [...prev, clean]);
    setNewEpsName('');
    notify(`EPS "${clean}" agregada.`);
  };

  const handleAddExempt = (e) => {
    e.preventDefault();
    if (!exEps || !exSpec) return;
    setExemptRules((prev) => [
      ...prev,
      {
        id: `ex-${Date.now()}`,
        eps: exEps,
        specialtyId: exSpec,
        note: exNote.trim() || 'Solo requiere orden médica',
      },
    ]);
    setExNote('');
    notify('Regla de exención agregada.');
  };

  const handleAddUltrasound = (e) => {
    e.preventDefault();
    if (!minW || !maxW || !ecoName.trim()) return;
    setUltrasoundRules((prev) => [
      ...prev,
      {
        id: `eco-${Date.now()}`,
        minWeek: Number(minW),
        maxWeek: Number(maxW),
        name: ecoName.trim(),
        cups: ecoCups.trim() || 'N/A',
        indication: `Aplica entre semana ${minW} y ${maxW} de gestación.`,
      },
    ]);
    setMinW('');
    setMaxW('');
    setEcoName('');
    setEcoCups('');
    notify('Regla de ecografía guardada.');
  };

  const handleAddUsedCodes = (e) => {
    e.preventDefault();
    const parts = usedCodesInput
      .split(/[\n,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (parts.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    setUsedAuths((prev) => [
      ...parts.map((code) => ({ code, patient: 'Cargado manualmente', date: today, service: '' })),
      ...prev,
    ]);
    setUsedCodesInput('');
    notify(`${parts.length} código(s) agregado(s) al control de duplicados.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-sky-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cloud className="w-5 h-5 text-sky-600" />
              <span>Conexión en la Nube (Supabase / Webhook) y WhatsApp</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Para que en otro dispositivo o navegador no salga en cero, pega aquí tu Project URL y
              Anon Key de Supabase (o ponlos en DEFAULT_SUPABASE_URL y DEFAULT_SUPABASE_ANON_KEY en
              App.jsx y súbelo a GitHub).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onPullCloud}
              className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-3 py-2 rounded-xl border border-slate-300"
            >
              Traer de la Nube
            </button>
            <button
              type="button"
              onClick={onPushCloud}
              className="text-xs bg-sky-600 hover:bg-sky-700 text-white font-semibold px-3 py-2 rounded-xl"
            >
              Subir Estado Ahora
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveSupabaseCreds} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="url"
            value={supabaseUrlInput}
            onChange={(e) => setSupabaseUrlInput(e.target.value)}
            placeholder="Supabase Project URL (https://xxxx.supabase.co)"
            className="md:col-span-5 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
          />
          <input
            type="text"
            value={supabaseAnonKeyInput}
            onChange={(e) => setSupabaseAnonKeyInput(e.target.value)}
            placeholder="Supabase anon / public key"
            className="md:col-span-5 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
          />
          <button
            type="submit"
            className="md:col-span-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold py-2.5 rounded-xl"
          >
            Guardar Supabase
          </button>
        </form>

        <form
          onSubmit={handleSaveCloud}
          className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100"
        >
          <input
            type="url"
            value={syncUrl}
            onChange={(e) => setSyncUrl(e.target.value)}
            placeholder="URL API / Webhook de sincronización en la nube (https://...)"
            className="md:col-span-5 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
          />
          <input
            type="url"
            value={whatsappWebhookUrl}
            onChange={(e) => setWhatsappWebhookUrl(e.target.value)}
            placeholder="URL Webhook envío WhatsApp al aprobar/rechazar (https://...)"
            className="md:col-span-5 text-xs border border-slate-300 rounded-xl px-3 py-2.5 bg-slate-50"
          />
          <button
            type="submit"
            className="md:col-span-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 rounded-xl"
          >
            Guardar Nube
          </button>
          <label className="md:col-span-12 flex items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={autoSync}
              onChange={(e) => setAutoSync(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Enviar automáticamente nuevas solicitudes a la URL de sincronización en la nube</span>
          </label>
        </form>
      </div>

      <div className="bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">
            Puesta en marcha operativa
          </span>
          <h3 className="text-sm font-bold text-slate-900">
            ¿Quieres cargar una estructura base lista para operar hoy y luego ajustarla a tu IPS?
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Activa servicios mensuales, fechas de atención, reglas de exención y ecografías
            obstétricas en un clic.
          </p>
        </div>
        <button
          type="button"
          onClick={onApplyLaunchPreset}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition shrink-0"
        >
          Cargar Base de Arranque
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 mb-1">
          1. Nombre Exacto de Remisión de Nuestro Centro (IPS)
        </h2>
        <p className="text-xs text-slate-500 mb-3">
          Escribe el nombre exacto con el que deben venir remitidas las autorizaciones hacia su IPS.
        </p>
        <form onSubmit={handleSaveIps} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={remissionName}
            onChange={(e) => setRemissionName(e.target.value)}
            placeholder="Nombre exacto de la IPS / Centro de Salud"
            className="sm:col-span-7 text-xs border border-slate-300 rounded-xl px-3.5 py-2.5 bg-slate-50"
          />
          <input
            type="text"
            value={nit}
            onChange={(e) => setNit(e.target.value)}
            placeholder="NIT (opcional)"
            className="sm:col-span-3 text-xs border border-slate-300 rounded-xl px-3.5 py-2.5 bg-slate-50"
          />
          <button
            type="submit"
            className="sm:col-span-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2.5 rounded-xl"
          >
            Guardar IPS
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 mb-1">
            2. Servicios Prestados y Fechas de Atención (1 día al mes)
          </h2>
          <p className="text-xs text-slate-500">
            Solo los servicios agregados aquí aparecen en el menú de WhatsApp. Elimina cualquier
            servicio que no se preste.
          </p>
        </div>

        <form
          onSubmit={handleAddSpecialty}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200"
        >
          <input
            type="text"
            value={newSpecName}
            onChange={(e) => setNewSpecName(e.target.value)}
            placeholder="Nombre del servicio (ej. Ginecología, Medicina General)"
            className="sm:col-span-4 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <select
            value={newSpecIdType}
            onChange={(e) => setNewSpecIdType(e.target.value)}
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white"
          >
            <option value="general">Servicio general</option>
            <option value="gineco">Ginecología (Gestantes)</option>
          </select>
          <select
            value={newSpecMode}
            onChange={(e) => setNewSpecMode(e.target.value)}
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white"
          >
            <option value="arrival">Orden de llegada</option>
            <option value="scheduled">Con hora asignada</option>
          </select>
          <input
            type="date"
            value={newSpecDate}
            onChange={(e) => setNewSpecDate(e.target.value)}
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2 rounded-lg"
          >
            + Agregar Servicio
          </button>
        </form>

        <div className="space-y-3">
          {specialties.length === 0 ? (
            <div className="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-xl">
              No hay servicios agregados todavía.
            </div>
          ) : (
            specialties.map((s) => {
              const serviceDates = quotas.filter((q) => q.specialtyId === s.id);
              return (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-slate-900">{s.name}</span>
                      <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">
                        {s.frequency}
                      </span>
                    </div>
                    <button
                      onClick={() => onRemoveService(s.id)}
                      className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {serviceDates.map((sd) => (
                      <span
                        key={sd.id}
                        className="inline-flex items-center gap-1.5 text-xs bg-white border border-slate-300 px-2.5 py-1 rounded-lg font-medium"
                      >
                        <span>
                          {sd.dayLabel} ({sd.date})
                        </span>
                        <button
                          onClick={() => handleDeleteServiceDate(sd.id)}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          ×
                        </button>
                      </span>
                    ))}

                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={dateInputsBySpec[s.id] || ''}
                        onChange={(e) =>
                          setDateInputsBySpec((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddServiceDate(s.id)}
                        className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-2.5 py-1 rounded-lg"
                      >
                        + Fecha
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 mb-1">
            3. EPS Configuradas y EPS Exentas de Autorización (Solo Orden Médica)
          </h2>
          <p className="text-xs text-slate-500">
            Añade EPS a tu lista o marca combinaciones EPS + Servicio que solo requieran orden
            médica.
          </p>
        </div>

        <form onSubmit={handleAddEps} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newEpsName}
            onChange={(e) => setNewEpsName(e.target.value)}
            placeholder="Nueva EPS (ej. Sanitas)"
            className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-slate-50"
          />
          <button
            type="submit"
            className="text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3.5 py-2 rounded-lg"
          >
            + Añadir EPS
          </button>
          <div className="flex flex-wrap gap-1.5 ml-2">
            {epsList.map((e) => (
              <span
                key={e}
                className="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full font-medium"
              >
                {e}
              </span>
            ))}
          </div>
        </form>

        <form
          onSubmit={handleAddExempt}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-emerald-50/60 p-3 rounded-xl border border-emerald-200"
        >
          <select
            value={exEps}
            onChange={(e) => setExEps(e.target.value)}
            className="sm:col-span-3 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            {epsList.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <select
            value={exSpec}
            onChange={(e) => setExSpec(e.target.value)}
            className="sm:col-span-4 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            {specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={exNote}
            onChange={(e) => setExNote(e.target.value)}
            placeholder="Nota (ej. Gestantes solo orden médica)"
            className="sm:col-span-3 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2 rounded-lg"
          >
            + Eximir
          </button>
        </form>

        <div className="space-y-2">
          {exemptRules.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            >
              <div>
                <strong className="text-slate-900">{r.eps}</strong> •{' '}
                <span className="text-blue-700 font-semibold">
                  {specialties.find((s) => s.id === r.specialtyId)?.name}
                </span>{' '}
                — <span className="text-emerald-700">{r.note}</span>
              </div>
              <button
                onClick={() => setExemptRules((prev) => prev.filter((item) => item.id !== r.id))}
                className="text-rose-500 hover:text-rose-700 p-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
          <Baby className="w-5 h-5 text-teal-600" />
          <span>4. Ecografías según Semanas de Gestación (Realizadas por Ginecólogo)</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Configura los rangos de semanas de gestación para guiar cuándo el ginecólogo realiza y
          factura ecografía.
        </p>

        <form
          onSubmit={handleAddUltrasound}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-teal-50/60 p-3 rounded-xl border border-teal-200 mb-4"
        >
          <input
            type="number"
            min="1"
            max="42"
            value={minW}
            onChange={(e) => setMinW(e.target.value)}
            placeholder="Sem. desde"
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <input
            type="number"
            min="1"
            max="42"
            value={maxW}
            onChange={(e) => setMaxW(e.target.value)}
            placeholder="Sem. hasta"
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <input
            type="text"
            value={ecoName}
            onChange={(e) => setEcoName(e.target.value)}
            placeholder="Nombre de la ecografía"
            className="sm:col-span-4 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <input
            type="text"
            value={ecoCups}
            onChange={(e) => setEcoCups(e.target.value)}
            placeholder="CUPS"
            className="sm:col-span-2 text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold py-2 rounded-lg"
          >
            + Guardar
          </button>
        </form>

        <div className="space-y-2">
          {ultrasoundRules.map((eco) => (
            <div
              key={eco.id}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            >
              <div>
                <span className="font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded mr-2">
                  Sem {eco.minWeek}–{eco.maxWeek}
                </span>
                <strong className="text-slate-900">{eco.name}</strong>{' '}
                <span className="font-mono text-slate-500">(CUPS {eco.cups})</span>
                <p className="text-slate-500 mt-1">{eco.indication}</p>
              </div>
              <button
                onClick={() =>
                  setUltrasoundRules((prev) => prev.filter((item) => item.id !== eco.id))
                }
                className="text-rose-500 hover:text-rose-700 p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
          <ShieldAlert className="w-5 h-5 text-rose-600" />
          <span>5. Autorizaciones Ya Usadas / Facturadas</span>
        </h2>
        <p className="text-xs text-slate-500 mb-3">
          Pega o agrega códigos ya utilizados o facturados para detectar duplicados automáticamente.
        </p>

        <form onSubmit={handleAddUsedCodes} className="flex flex-col sm:flex-row gap-2 mb-4">
          <input
            type="text"
            value={usedCodesInput}
            onChange={(e) => setUsedCodesInput(e.target.value)}
            placeholder="Pega códigos separados por coma o salto de línea (ej. AUT-2026-1001, AUT-2026-1002)"
            className="flex-1 text-xs border border-slate-300 rounded-xl px-3.5 py-2 bg-slate-50"
          />
          <button
            type="submit"
            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-xl"
          >
            Agregar Códigos
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {usedAuths.map((u, i) => (
            <span
              key={`${u.code}-${i}`}
              className="text-xs bg-rose-50 border border-rose-200 text-rose-900 px-3 py-1.5 rounded-xl font-mono font-semibold"
            >
              {u.code}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
