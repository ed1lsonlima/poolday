import { createClient } from '@supabase/supabase-js';
import { requireUser } from './_lib/auth.js';

const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  try {
    const user = await requireUser(req, res, supabase);
    if (!user) return;

    const { propertyId, date, endDate = date, overnight = false, expectedTotal } = req.body || {};
    if (typeof propertyId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propertyId) || !validDate(date) || !validDate(endDate) || endDate < date || typeof overnight !== 'boolean' || !Number.isFinite(Number(expectedTotal)) || Number(expectedTotal) <= 0) {
      return res.status(400).json({ error: 'Espaço e data são obrigatórios.' });
    }

    const { data: profile, error: profileError } = await supabase.from('profiles').select('suspended').eq('id', user.id).single();
    if (profileError) throw profileError;
    if (profile.suspended) return res.status(403).json({ error: 'Sua conta está em análise. Entre em contato com o suporte.' });

    // Pré-lançamento: enquanto as reservas de clientes estiverem fechadas, só a administração reserva (para testes).
    const [{ data: abertos, error: abertosError }, { data: adm }] = await Promise.all([
      supabase.rpc('clientes_abertos'),
      supabase.from('admin_members').select('user_id').eq('user_id', user.id).maybeSingle(),
    ]);
    if (abertosError && !['42883', 'PGRST202'].includes(abertosError.code)) throw abertosError;
    if (abertos === false && !adm) return res.status(403).json({ error: 'clientes_fechados', message: 'As reservas ainda não foram abertas. Deixe seu WhatsApp na página inicial para ser avisado.' });

    // O banco confere dias, permissões e preço. Daqui só vai o que o cliente viu na tela, para comparar.
    const { data, error } = await supabase.rpc('create_booking_hold_v3', {
      p_property_id: propertyId,
      p_client_id: user.id,
      p_start: date,
      p_end: endDate,
      p_overnight: overnight,
      p_expected_total: Number(expectedTotal),
    });

    if (error) {
      const message = error.message || '';
      if (message.includes('DATA_INDISPONIVEL')) return res.status(409).json({ error: 'data_indisponivel', message: endDate > date ? 'Um desses dias não está mais livre. Escolha outras datas.' : 'Essa data acabou de ser reservada. Escolha outra.' });
      if (message.includes('LIMITE_TENTATIVAS')) return res.status(429).json({ error: 'limite_tentativas', message: 'Você já segurou vários dias 3 vezes hoje sem pagar. Tente de novo amanhã ou fale com o suporte.' });
      if (message.includes('RECEPCAO_DIFERENTE')) return res.status(409).json({ error: 'recepcao_diferente', message: 'A forma de receber o cliente muda nesses dias. Reserve os dias separadamente.' });
      if (['LIMITE_DE_DIAS', 'CONDICOES_ALTERADAS', 'PERIODO_INVALIDO'].some(code => message.includes(code))) return res.status(409).json({ error: 'condicoes_alteradas', message: 'As condições deste espaço mudaram. Atualize a página e escolha as datas de novo.' });
      if (message.includes('PRECO_ALTERADO')) return res.status(409).json({ error: 'preco_alterado', message: 'O preço mudou. Confira o novo total antes de reservar.' });
      if (message.includes('LIMITE_DATAS_PRESAS')) return res.status(429).json({ error: 'limite_datas_presas', message: 'Você já tem 2 reservas aguardando pagamento. Conclua ou cancele uma delas em Minhas Reservas.' });
      if (message.includes('VERIFICACAO_PENDENTE')) return res.status(409).json({ error: 'espaco_indisponivel', message: 'Este espaço não está recebendo novas reservas no momento.' });
      if (message.includes('ESPACO_INDISPONIVEL')) return res.status(400).json({ error: 'espaco_indisponivel', message: 'Este espaço não está disponível.' });
      throw error;
    }

    const booking = Array.isArray(data) ? data[0] : data;
    if (!booking?.booking_id) throw new Error('EMPTY_BOOKING');
    const { data: details, error: detailsError } = await supabase.from('bookings')
      .select('payment_plan,first_payment_amount,balance_amount,balance_due_at,total_amount,guest_service_fee,promotion_applied')
      .eq('id', booking.booking_id).single();
    if (detailsError) throw detailsError;
    return res.status(200).json({
      bookingId: booking.booking_id,
      holdExpiresAt: booking.hold_expires_at,
      paymentPlan: details.payment_plan,
      dueNow: details.first_payment_amount,
      remaining: details.balance_amount,
      balanceDueAt: details.balance_due_at,
      totalAmount: details.total_amount,
      guestServiceFee: details.guest_service_fee,
      promotionApplied: details.promotion_applied,
    });
  } catch (error) {
    console.error('Erro ao criar reserva temporária:', error.code || error.message);
    return res.status(500).json({ error: 'Erro ao iniciar a reserva.' });
  }
}

