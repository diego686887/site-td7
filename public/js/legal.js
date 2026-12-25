import { h } from './ui.js';
import { customize } from './consent.js';
import { state } from './api.js';
const doc = (title, sections, ...extra) => h('article', { class: 'legal' }, h('h1', {}, title),
  h('p', { class: 'muted small' }, 'Texto informativo, sem revisão jurídica. Não é certificação de conformidade com a LGPD.'),
  sections.map(([t, ...ps]) => [h('h2', {}, t), ps.map((p) => h('p', {}, p))]), extra);
const contact = () => h('p', {}, h('a', { href: state.invite, rel: 'noreferrer' }, 'Fale com a liderança no Discord oficial'));

export const LEGAL = {
  '/privacidade': () => doc('Política de Privacidade', [
    ['Dados coletados', 'Do Discord: ID, nome de usuário, apelido no servidor, avatar e cargos. A autorização pede apenas o escopo "identify". Sua senha nunca passa por este site.',
      'Do uso: registros de ações administrativas, tentativas de acesso negadas, materiais e comunicados com o nome de quem escreveu. O endereço IP é usado em memória para limitar abusos e não é gravado no banco.'],
    ['Finalidade', 'Confirmar que você é da TD7, aplicar permissões, mostrar a hierarquia e manter a prestação de contas das ações administrativas.'],
    ['Armazenamento e retenção', 'Sessões duram até 8 horas. Históricos financeiro, de rebaixamentos e de auditoria são mantidos enquanto o sistema existir. Cargos e avatares são consultados no Discord e ficam só em cache temporário.'],
    ['Compartilhamento', 'Membros autenticados veem nomes, avatares e cargos. Ações administrativas são enviadas ao canal de logs do servidor no Discord. Não vendemos dados.'],
    ['Seus direitos', 'Você pode pedir confirmação, acesso, correção, informação sobre compartilhamento e exclusão dos seus dados, além de retirar o consentimento.'],
    ['Solicitação de exclusão e contato', 'Peça à liderança pelo Discord oficial. Registros necessários à prestação de contas podem ser mantidos ou anonimizados conforme avaliação do pedido.'],
  ], contact()),
  '/termos': () => doc('Termos de Uso', [
    ['Quem pode usar', 'A área interna é restrita a quem está no servidor oficial e tem um cargo reconhecido da TROPA DO 7.'],
    ['Uso correto', 'Não compartilhe sua sessão, não tente acessar áreas sem permissão e não publique conteúdo ofensivo ou ilegal. Siga as regras do Discord e do Roblox.'],
    ['Ações registradas', 'Rebaixamentos, alterações financeiras, materiais e configurações ficam registrados com o nome do responsável.'],
    ['Acesso', 'O acesso acompanha seus cargos no Discord e pode ser removido a qualquer momento.'],
    ['Natureza do projeto', 'Comunidade de jogadores do Rio 2. Sem vínculo oficial com Roblox ou Discord. Bounty e dinheiro exibidos são valores do jogo.'],
  ], contact()),
  '/cookies': () => doc('Política de Cookies', [
    ['Essenciais', 'td7_session mantém o login por até 8 horas. td7_state protege o login contra falsificação e expira em 10 minutos. Ambos são inacessíveis a scripts.'],
    ['Opcionais', 'Com permissão, o navegador guarda em armazenamento local os cargos que você deixou abertos (td7_ui). Sua escolha de consentimento fica em td7_consent.'],
    ['O que não usamos', 'Não há cookies de publicidade, análise ou rastreamento de terceiros. As imagens de avatar são carregadas dos servidores do Discord.'],
  ]),
  '/preferencias-cookies': () => doc('Preferências de Cookies', [['Sua escolha', 'Você pode mudar a decisão quando quiser.']],
    h('button', { class: 'primary', onclick: customize }, 'Alterar preferências')),
};
