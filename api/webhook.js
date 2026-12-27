import { createClient } from '@supabase/supabase-js';
import { assinaturaValida, idPagamentoValido, taxaRecebida } from './_lib/webhookPagamento.js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    // O MP manda o id do pagamento na query (?data.id=..., que é o assinado) e no corpo (data.id).
    const paymentId = req.query['data.id'] || req.body?.data?.id || req.query.id;
    const topic = req.body?.type || req.query.type || req.query.topic;
    const bookingId = req.query.booking;
    const requestedStage = req.query.stage;

    if (!paymentId || (topic && topic !== 'payment')) {
      return res.status(200).json({ success: true, ignored: true });
    }
    if (!bookingId) {
      // Notificação antiga sem ?booking= — não temos como saber o token certo. Ignora com 200.
      return res.status(200).json({ success: true, ignored: true });
    }
    if (!idPagamentoValido(paymentId)) return res.status(400).json({ error: 'Pagamento inválido' });
    // Sem o segredo não dá para saber quem está avisando. Recusa, e o Mercado Pago tenta de novo depois.
    if (!process.env.MP_WEBHOOK_SECRET) {
      console.error('MP_WEBHOOK_SECRET ausente: aviso de pagamento recusado');
      return res.status(503).json({ error: 'Recebimento de pagamentos sem configuração' });
    }
    if (!assinaturaValida({ secret: process.env.MP_WEBHOOK_SECRET, headers: req.headers, paymentId })) {
      return res.status(401).json({ error: 'Assinatura inválida' });
    }

    // 1. Busca a reserva pra descobrir o anfitrião (e o token dele).
    const { data: booking } = await supabase
      .from('bookings')
      .select('id, host_id, status, total_amount, first_payment_amount, balance_amount, payment_plan')
      .eq('id', bookingId)
      .single();

    if (!booking) return res.status(200).json({ success: true, ignored: true });

    const { data: creds } = await supabase
      .from('mp_credentials')
      .select('mp_access_token')
      .eq('host_id', booking.host_id)
      .single();

    // O pagamento foi criado com o token do ANFITRIÃO, então a consulta
    // precisa usar o token dele (o da plataforma retornaria 404).
    const token = creds?.mp_access_token || process.env.MP_ACCESS_TOKEN;
    if (!token) return res.status(503).json({ error: 'Credenciais indisponíveis' });

    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!mpRes.ok) {
      console.error('Falha ao consultar pagamento no MP:', mpRes.status);
      return res.status(503).json({ error: 'Consulta indisponível' });
    }
    const payment = await mpRes.json();

    // 2. Validações de integridade: o pagamento é MESMO desta reserva e etapa?
    if (payment.external_reference !== booking.id) {
      console.error('external_reference não bate com a reserva', paymentId, bookingId);
      return res.status(200).json({ success: true, ignored: true });
    }

    const stage = payment.metadata?.payment_stage || requestedStage || (booking.payment_plan === 'full' ? 'full' : null);
    if (!['deposit', 'balance', 'full'].includes(stage)) return res.status(400).json({ error: 'Etapa de pagamento inválida' });
    const expected = stage === 'balance' ? Number(booking.balance_amount) : Number(booking.first_payment_amount);
    const paid = Number(payment.transaction_amount || 0);
    if (Math.abs(paid - expected) > 0.01 || payment.currency_id !== 'BRL') return res.status(400).json({ error: 'Valor ou moeda divergente' });
    const fees = payment.fee_details || [];
    const refunded = Number(payment.transaction_amount_refunded || 0);
    const terminal = ['refunded', 'charged_back'].includes(payment.status);
    const { error: ledgerError } = await supabase.rpc('record_installment_payment', { p_payment: {
      payment_id: String(paymentId), booking_id: booking.id, status: payment.status,
      payment_stage: stage, preference_id: payment.order?.id ? String(payment.order.id) : null,
      amount: paid, refunded_amount: refunded,
      platform_fee: taxaRecebida(payment),
      provider_fee: fees.filter(f => f.type !== 'application_fee').reduce((sum, f) => sum + Number(f.amount || 0), 0),
      host_net: terminal ? 0 : payment.transaction_details?.net_received_amount ?? null,
      payment_created_at: payment.date_created,
      provider_updated_at: payment.date_last_updated || payment.date_created,
    } });
    if (ledgerError) throw ledgerError;

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Erro ao processar webhook:', error);
    res.status(500).json({ error: 'Erro ao processar webhook' });
  }
}
