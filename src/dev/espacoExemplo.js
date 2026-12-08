// Somente em desenvolvimento: espaço de exemplo para tirar fotos reais da página de espaço
// (/espaco/exemplo) usadas na página Seja anfitrião. Não existe no banco.
export const espacoExemplo = {
  id: 'exemplo',
  host_id: '00000000-0000-4000-8000-000000000001',
  name: 'Chácara com quiosques e piscina',
  type: 'chacara',
  city: 'Maceió',
  state: 'AL',
  neighborhood: 'Ipioca',
  max_capacity: 40,
  price_per_day: 450,
  images: ['/espacos/chacara-quiosques.jpg', '/espacos/piscina-cascata.jpg', '/espacos/chacara-parquinho.jpg'],
  description: 'Chácara com piscina, dois quiosques com churrasqueira, parquinho para as crianças e muito verde. Ideal para aniversários e confraternizações.',
  amenities: ['Piscina', 'Churrasqueira', 'Banheiro', 'Área coberta', 'Estacionamento', 'Wi-Fi', 'Som ambiente'],
  rules: 'Entrada às 8h e saída às 18h.\nProibido som alto depois das 17h.\nTraga suas toalhas.',
  available_days: [0, 5, 6],
}
export const anfitriaoExemplo = { name: 'Maria', created_at: '2026-11-01T12:00:00Z' }
