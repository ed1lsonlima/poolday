import { createClient } from '@supabase/supabase-js'
import { requireUser } from './_lib/auth.js'
import { CHAT_NOTICE_VERSION, bookingChatWritable, externalContactReason, fragmentedContactReason, mayBeContactFragment } from '../src/lib/chatSafety.js'
import { shouldNotifyChatRecipient } from '../src/lib/chatNotifications.js'

const db = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function sendError(res, status, error) { return res.status(status).json({ error }) }

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('Vary', 'Authorization')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (!['GET', 'POST'].includes(req.method)) return sendError(res, 405, 'Método não permitido.')
  const user = await requireUser(req, res, db)
  if (!user) return
  const bookingId = req.method === 'GET' ? req.query?.bookingId : req.body?.bookingId
  if (!uuid.test(bookingId || '')) return sendError(res, 400, 'Reserva inválida.')
  try {
    const { data: booking, error: bookingError } = await db.from('bookings')
      .select('id,client_id,host_id,status,payment_state,paid_amount,cancelled_at,host_presence,date,end_date,property_id')
      .eq('id', bookingId).maybeSingle()
    if (bookingError) throw bookingError
    if (!booking || ![booking.client_id, booking.host_id].includes(user.id)) return sendError(res, 403, 'Esta conversa não pertence à sua reserva.')
    const role = user.id === booking.client_id ? 'client' : 'host'
    const partnerId = role === 'client' ? booking.host_id : booking.client_id
    const { data: accepted, error: acceptanceError } = await db.from('booking_chat_acceptances')
      .select('notice_version,accepted_at').eq('booking_id', bookingId).eq('user_id', user.id).maybeSingle()
    if (acceptanceError) throw acceptanceError
    const hasAccepted = accepted?.notice_version === CHAT_NOTICE_VERSION
    const canWrite = bookingChatWritable(booking)

    if (req.method === 'GET') {
      if (!hasAccepted) return res.status(200).json({ role, accepted: false, canWrite, bookingDate: booking.date, bookingEndDate: booking.end_date, messages: [], noticeVersion: CHAT_NOTICE_VERSION })
      const before = req.query?.before
      if (before && Number.isNaN(Date.parse(before))) return sendError(res, 400, 'Página inválida.')
      let query = db.from('messages').select('id,sender_id,content,created_at,edited_at,deleted_at,read,reply_to_id')
        .eq('booking_id', bookingId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50)
      if (before) query = query.lt('created_at', before)
      const { data: messages, error } = await query
      if (error) throw error
      const replyIds = [...new Set((messages || []).map(message => message.reply_to_id).filter(Boolean))]
      let replies = []
      if (replyIds.length) {
        const { data, error: replyError } = await db.from('messages')
          .select('id,sender_id,content,deleted_at').eq('booking_id', bookingId).in('id', replyIds)
        if (replyError) throw replyError
        replies = data || []
      }
      const replyById = new Map(replies.map(reply => [reply.id, reply]))
      if (messages?.some(message => message.sender_id === partnerId && !message.read)) {
        await db.from('messages').update({ read: true }).eq('booking_id', bookingId).eq('receiver_id', user.id).eq('read', false)
      }
      await db.from('notifications').update({ read_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('booking_id', bookingId).in('kind', ['chat', 'chat_urgent']).is('read_at', null)
      return res.status(200).json({ role, accepted: true, canWrite, bookingDate: booking.date, bookingEndDate: booking.end_date,
        messages: (messages || []).reverse().map(message => ({ ...message, reply: replyById.get(message.reply_to_id) || null })),
        hasMore: messages?.length === 50, noticeVersion: CHAT_NOTICE_VERSION })
    }

    const action = req.body?.action
    if (action === 'accept') {
      if (!canWrite) return sendError(res, 403, 'O chat abre somente após o pagamento confirmado de uma reserva ativa.')
      if (req.body?.noticeVersion !== CHAT_NOTICE_VERSION) return sendError(res, 409, 'Leia a versão atual do aviso antes de continuar.')
      const { error } = await db.from('booking_chat_acceptances').upsert({ booking_id: bookingId, user_id: user.id, role, notice_version: CHAT_NOTICE_VERSION, accepted_at: new Date().toISOString() }, { onConflict: 'booking_id,user_id' })
      if (error) throw error
      return res.status(200).json({ accepted: true })
    }
    if (!hasAccepted) return sendError(res, 403, 'Leia e aceite o aviso antes de usar o chat.')
    if (action === 'report') {
      const reason = String(req.body?.reason || '').trim()
      if (reason.length < 8 || reason.length > 500) return sendError(res, 400, 'Descreva o problema em 8 a 500 caracteres.')
      const { error } = await db.from('booking_chat_reports').insert({ booking_id: bookingId, reporter_id: user.id, reason })
      if (error) throw error
      await db.from('admin_events').insert({ kind: 'chat_report', severity: 'review', title: 'Conversa denunciada', detail: reason.slice(0, 200), entity_id: bookingId })
      return res.status(200).json({ reported: true })
    }
    if (action === 'edit' || action === 'delete') {
      const messageId = req.body?.messageId
      if (!uuid.test(messageId || '')) return sendError(res, 400, 'Mensagem inválida.')
      const { data: original, error: messageError } = await db.from('messages')
        .select('id,sender_id,content,created_at,deleted_at').eq('id', messageId)
        .eq('booking_id', bookingId).eq('sender_id', user.id).maybeSingle()
      if (messageError) throw messageError
      if (!original || original.deleted_at) return sendError(res, 404, 'Mensagem não encontrada.')
      if (action === 'edit' && !canWrite) return sendError(res, 403, 'Esta conversa está disponível apenas para consulta.')
      const content = action === 'edit' ? String(req.body?.content || '').trim() : 'Mensagem excluída'
      if (action === 'edit' && (!content || content.length > 1000)) return sendError(res, 400, 'Escreva uma mensagem de até 1000 caracteres.')
      if (action === 'edit' && content === original.content) return res.status(200).json({ unchanged: true })
      let blockedReason = action === 'edit' ? externalContactReason(content) : null
      if (!blockedReason && action === 'edit' && mayBeContactFragment(content)) {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        const { data: recent, error: recentError } = await db.from('messages').select('content')
          .eq('booking_id', bookingId).eq('sender_id', user.id).neq('id', messageId)
          .is('deleted_at', null).gte('created_at', since).order('created_at', { ascending: false }).limit(20)
        if (recentError) throw recentError
        blockedReason = fragmentedContactReason(content, (recent || []).map(message => message.content))
      }
      if (blockedReason) {
        await db.from('booking_chat_moderation_events').insert({ booking_id: bookingId, sender_id: user.id, kind: blockedReason, content })
        await db.from('admin_events').insert({ kind: 'chat_contact', severity: 'review', title: 'Possível contato externo em edição', detail: `Motivo: ${blockedReason}`, entity_id: bookingId })
        return sendError(res, 422, 'A mensagem parece conter contato externo. Retire telefone, rede social, link ou convite para negociar por fora.')
      }
      const changedAt = new Date().toISOString()
      const { error: auditError } = await db.from('booking_chat_message_audit').insert({ booking_id: bookingId, message_id: messageId, actor_id: user.id, action, old_content: original.content, new_content: action === 'edit' ? content : null })
      if (auditError) throw auditError
      const { data: changed, error: changeError } = await db.from('messages').update(action === 'edit'
        ? { content, edited_at: changedAt }
        : { content, deleted_at: changedAt })
        .eq('id', messageId).eq('booking_id', bookingId).eq('sender_id', user.id)
        .eq('content', original.content).is('deleted_at', null)
        .select('id,sender_id,content,created_at,edited_at,deleted_at,read').maybeSingle()
      if (changeError) throw changeError
      if (!changed) return sendError(res, 409, 'A mensagem mudou. Atualize a conversa e tente novamente.')
      return res.status(200).json({ message: changed })
    }
    if (action !== 'send') return sendError(res, 400, 'Ação inválida.')
    if (!canWrite) return sendError(res, 403, 'Esta conversa está disponível apenas para consulta.')
    const content = String(req.body?.content || '').trim()
    if (!content || content.length > 1000) return sendError(res, 400, 'Escreva uma mensagem de até 1000 caracteres.')
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
    const urgent = req.body?.urgent === true && booking.date <= today && today <= booking.end_date
    let blockedReason = externalContactReason(content)
    if (!blockedReason && mayBeContactFragment(content)) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      const { data: recent, error: recentError } = await db.from('messages').select('content')
        .eq('booking_id', bookingId).eq('sender_id', user.id).is('deleted_at', null).gte('created_at', since)
        .order('created_at', { ascending: false }).limit(20)
      if (recentError) throw recentError
      blockedReason = fragmentedContactReason(content, (recent || []).map(message => message.content))
    }
    if (blockedReason) {
      await db.from('booking_chat_moderation_events').insert({ booking_id: bookingId, sender_id: user.id, kind: blockedReason, content })
      await db.from('admin_events').insert({ kind: 'chat_contact', severity: 'review', title: 'Possível contato externo no chat', detail: `Motivo: ${blockedReason}`, entity_id: bookingId })
      return sendError(res, 422, 'A mensagem parece conter contato externo. Retire telefone, rede social, link ou convite para negociar por fora.')
    }
    const minuteAgo = new Date(Date.now() - 60000).toISOString()
    const { count, error: limitError } = await db.from('messages').select('id', { count: 'exact', head: true })
      .eq('booking_id', bookingId).eq('sender_id', user.id).gte('created_at', minuteAgo)
    if (limitError) throw limitError
    if (count >= 10) return sendError(res, 429, 'Aguarde um minuto antes de enviar mais mensagens.')
    const replyToId = req.body?.replyToId || null
    if (replyToId) {
      if (!uuid.test(replyToId)) return sendError(res, 400, 'Mensagem original inválida.')
      const { data: parent, error: parentError } = await db.from('messages').select('id,deleted_at')
        .eq('id', replyToId).eq('booking_id', bookingId).maybeSingle()
      if (parentError) throw parentError
      if (!parent || parent.deleted_at) return sendError(res, 400, 'A mensagem original não está mais disponível.')
    }
    const { data: message, error } = await db.from('messages').insert({ booking_id: bookingId, sender_id: user.id, receiver_id: partnerId, content, reply_to_id: replyToId }).select('id,sender_id,content,created_at,edited_at,deleted_at,read,reply_to_id').single()
    if (error) throw error
    if (shouldNotifyChatRecipient(user.id, partnerId)) await db.from('notifications').insert({ event_key: `chat:${message.id}`, user_id: partnerId, booking_id: bookingId, kind: urgent ? 'chat_urgent' : 'chat', title: urgent ? 'Ajuda urgente na reserva de hoje' : 'Nova mensagem sobre sua reserva', message: 'Abra a conversa no PoolDay para responder.', action_url: `/reserva/${bookingId}/chat` })
    return res.status(200).json({ message })
  } catch (error) {
    console.error('Booking chat:', error.code || error.message)
    return sendError(res, 500, 'Não foi possível atualizar a conversa. Tente novamente.')
  }
}

