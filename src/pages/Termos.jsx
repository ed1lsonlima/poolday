import { Link } from 'react-router-dom'
import LegalLayout from '../components/common/LegalLayout'

export default function Termos() {
  return (
    <LegalLayout title="Termos de Uso" updated="dezembro de 2026">
      <p>Bem-vindo ao PoolDay. Estes Termos de Uso regulam o acesso e a utilização da plataforma, que conecta pessoas que desejam alugar piscinas, chácaras e espaços de lazer ("Hóspedes") a pessoas que oferecem esses espaços ("Anfitriões"). Ao criar uma conta ou usar o PoolDay, você concorda com estes termos.</p>

      <h2>1. O que é o PoolDay</h2>
      <p>O PoolDay é um marketplace: nós disponibilizamos a tecnologia para que Anfitriões anunciem seus espaços e Hóspedes façam reservas por diária. Não somos proprietários, locadores nem operadores dos espaços anunciados — a relação de locação é sempre entre Hóspede e Anfitrião.</p>

      <h2>2. Cadastro e conta</h2>
      <p>Para usar o PoolDay é preciso ter no mínimo 18 anos e fornecer informações verdadeiras no cadastro. Você é responsável por manter a confidencialidade da sua senha e por toda atividade realizada na sua conta.</p>

      <h2>3. Reservas e pagamento</h2>
      <p>As reservas são pagas dentro da plataforma através do Mercado Pago, sempre pelo valor total, no momento da reserva. Nas 3 primeiras reservas promocionais de cada Anfitrião, a taxa do Anfitrião é de 0% sobre a diária anunciada. A partir da 4ª, o PoolDay desconta 7% da diária anunciada do Anfitrião. Em todas as reservas, o Hóspede paga a diária anunciada mais uma taxa de serviço de 8% sobre ela. O valor total, com a taxa, aparece antes do pagamento. Tarifas de processamento do Mercado Pago podem ser deduzidas separadamente. O Hóspede só deve efetuar pagamentos pelos canais oficiais da plataforma.</p>
      <p>O Anfitrião escolhe se aceita reserva de mais de um dia, até quantos dias seguidos e se o Hóspede pode dormir no espaço. Nesse caso, o valor é a diária anunciada multiplicada pelo número de dias, mais a taxa de serviço, e a reserva de vários dias conta como uma única reserva na promoção do Anfitrião. Quando não é permitido dormir, o Hóspede usa o espaço somente no horário do anúncio, sai ao fim de cada dia e volta no dia seguinte. Quando é permitido, a entrada é no horário de início do primeiro dia e a saída no horário final do último. A página do espaço e o resumo antes do pagamento mostram qual é o caso. Mudanças feitas pelo Anfitrião no anúncio não alteram reservas já feitas.</p>

      <h2>4. Responsabilidades do Anfitrião</h2>
      <p>O Anfitrião é responsável por garantir que as informações do anúncio (fotos, vídeo, preço, capacidade, comodidades e regras) sejam precisas, que o espaço esteja em condições seguras de uso, e por cumprir a reserva confirmada.</p>

      <h2>5. Responsabilidades do Hóspede</h2>
      <p>O Hóspede se compromete a respeitar as regras da casa informadas pelo Anfitrião, a capacidade máxima do espaço e o horário/data reservados, além de zelar pela conservação do local durante o uso.</p>

      <h2>6. Cancelamentos</h2>
      <p>Reservas pagas não podem ser canceladas e o valor pago não é devolvido. Os detalhes estão na Política de Cancelamento, que é parte integrante destes Termos.</p>

      <h2>7. Conduta proibida</h2>
      <p>É proibido usar o PoolDay para fins ilegais, publicar anúncios falsos ou enganosos, contornar o pagamento pela plataforma, compartilhar contatos ou links para negociar a locação por fora, ou assediar outros usuários. Violações podem ser analisadas pela equipe e resultar em aviso, restrição ou suspensão da conta, conforme a gravidade e após revisão.</p>

      <h2>7.1. Conversas da reserva</h2>
      <p>O chat entre Hóspede e Anfitrião é liberado após a confirmação do pagamento e o aceite individual do aviso apresentado antes da primeira mensagem. As conversas ficam associadas à reserva e podem ser consultadas pela equipe PoolDay para suporte, análise de denúncias e prevenção de negociações por fora da plataforma. Uma reserva cancelada mantém seu histórico disponível para consulta, mas não permite novas mensagens entre as partes.</p>

      <h2>7.2. Programa de Indicação</h2>
      <p>O PoolDay mantém um programa de indicação de anfitriões, com pagamento por Pix quando o espaço indicado é cadastrado completo e aprovado. As condições, o valor, as vagas e o que não vale estão no <Link to="/indique/regras">regulamento do programa</Link>, que faz parte destes Termos.</p>

      <h2>8. Limitação de responsabilidade</h2>
      <p>O PoolDay atua como intermediário tecnológico e não se responsabiliza por danos, acidentes ou prejuízos decorrentes do uso do espaço alugado, sem prejuízo das obrigações contratuais entre Hóspede e Anfitrião.</p>

      <h2>9. Alterações</h2>
      <p>Podemos atualizar estes Termos periodicamente. Alterações relevantes serão comunicadas pela plataforma ou por e-mail.</p>

      <h2>10. Contato</h2>
      <p>Dúvidas sobre estes Termos podem ser enviadas pelos canais de suporte disponíveis no site.</p>
    </LegalLayout>
  )
}

