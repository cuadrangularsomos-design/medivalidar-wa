const SUPABASE_URL = 'PEGA_AQUI_TU_PROJECT_URL';
const SUPABASE_ANON_KEY = 'PEGA_AQUI_TU_ANON_KEY';

function headers() {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

export async function loadStateFromSupabase() {
  if (!SUPABASE_URL.startsWith('http') || SUPABASE_ANON_KEY.startsWith('PEGA_AQUI')) {
    return null;
  }
  const url = `${SUPABASE_URL}/rest/v1/medivalidar_state?id=eq.main&select=data`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) throw new Error('Error leyendo de Supabase');
  const rows = await res.json();
  return rows?.[0]?.data || null;
}

export async function saveStateToSupabase(data) {
  if (!SUPABASE_URL.startsWith('http') || SUPABASE_ANON_KEY.startsWith('PEGA_AQUI')) {
    return false;
  }
  const url = `${SUPABASE_URL}/rest/v1/medivalidar_state?id=eq.main`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: headers(),
    body: JSON.stringify({
      data,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error('Error guardando en Supabase');
  return true;
}
