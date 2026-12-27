import LegalLayout from '../components/common/LegalLayout'

export default function Privacidade() {
  return (
    <LegalLayout title="Política de Privacidade" updated="novembro de 2026">
      <p>Esta Política explica como o PoolDay coleta, usa e protege as informações de Hóspedes e Anfitriões.</p>

      <h2>1. Dados que coletamos</h2>
      <p>Coletamos os dados fornecidos no cadastro (nome, e-mail, telefone, cidade), dados dos anúncios cadastrados pelos Anfitriões (fotos, vídeo, localização, preços), e dados de uso da plataforma (reservas, avaliações, mensagens trocadas entre usuários). Registramos também o aceite do aviso do chat, denúncias e tentativas de envio de contatos externos.</p>

      <h2>2. Como usamos seus dados</h2>
      <p>Usamos os dados para viabilizar reservas, processar pagamentos via Mercado Pago, exibir anúncios e perfis públicos, enviar comunicações sobre suas reservas, prestar suporte, analisar denúncias e identificar possíveis tentativas de negociar locações fora da plataforma. A equipe autorizada pode consultar as conversas para essas finalidades. Cada consulta administrativa fica registrada.</p>

      <h2>3. Compartilhamento de dados</h2>
      <p>Após a confirmação do pagamento, Hóspede e Anfitrião podem conversar pelo chat da reserva. O número de telefone e o e-mail cadastrados não são exibidos à outra pessoa pelo chat ou pelo perfil. O endereço completo e as instruções de chegada são liberados ao Hóspede após o pagamento confirmado. Dados de pagamento são processados diretamente pelo Mercado Pago e não ficam armazenados em nossos servidores.</p>

      <h2>4. Armazenamento e segurança</h2>
      <p>Os dados são armazenados em infraestrutura do Supabase, com controle de acesso por usuário. O histórico do chat fica associado à reserva e pode ser consultado pela equipe autorizada do PoolDay para suporte e segurança. Adotamos medidas técnicas razoáveis para proteger as informações contra acesso não autorizado.</p>

      <h2>5. Seus direitos</h2>
      <p>Você pode solicitar a atualização ou exclusão dos seus dados pessoais a qualquer momento, entrando em contato pelos canais de suporte da plataforma, nos termos da Lei Geral de Proteção de Dados (LGPD).</p>

      <h2>6. Cookies</h2>
      <p>Utilizamos cookies e ferramentas de medição de publicidade, incluindo Google Ads e TikTok Pixel, para entender visitas e avaliar campanhas. O TikTok Pixel pode receber informações técnicas do navegador e eventos como envio do formulário de interesse e criação de conta de anfitrião. Nos eventos que configuramos, não enviamos os campos preenchidos no formulário, senhas, mensagens ou dados de pagamento. Você pode gerenciar cookies nas configurações do navegador.</p>

      <h2>7. Contagem de visitas</h2>
      <p>Para entender como o site é usado, o PoolDay conta as páginas visitadas. Guardamos um número aleatório criado no seu navegador, a página aberta, o site de onde você veio (como Instagram ou Google), o tipo de aparelho e a cidade aproximada informada pelo nosso provedor de hospedagem. Não guardamos seu endereço IP. Se você estiver logado, a visita fica ligada à sua conta, e só a administração do PoolDay vê essas informações. Se o seu navegador pedir para não ser rastreado, as visitas não são contadas.</p>

      <h2>8. Verificação de anfitriões</h2>
      <p>Para verificar o Anfitrião e o espaço, pedimos o CPF, um vídeo curto da piscina e a chave Pix. O vídeo fica em uma pasta privada, e esses dados não aparecem para clientes nem em nenhuma página pública e só podem ser abertos pela administração do PoolDay, com registro de cada acesso. Eles são usados apenas para confirmar o espaço e o responsável e prevenir fraudes. O vídeo opcional do anúncio é diferente: ele é público, como as fotos, depois da aprovação. O Anfitrião pode pedir a exclusão do vídeo de verificação pelos canais de suporte; podemos manter o registro de que a verificação foi feita.</p>
      <h2>9. Lista de espera</h2>
      <p>Enquanto as reservas não estão abertas, quem deixa nome, WhatsApp e cidade na lista de espera recebe apenas o aviso de abertura do PoolDay. Você pode pedir para sair da lista pelos canais de suporte.</p>

      <h2>10. Alterações nesta política</h2>
      <p>Esta política pode ser atualizada periodicamente. A versão mais recente estará sempre disponível nesta página.</p>
    </LegalLayout>
  )
}

