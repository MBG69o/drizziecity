const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

module.exports = ({ contatoPrivacidade, limites }) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Privacidade do atendimento · Drizzie City</title>
<style>body{font:17px/1.65 system-ui,sans-serif;max-width:42rem;margin:0 auto;padding:2.5rem 1.25rem;background:#0d0b12;color:#e6e1ee}h1,h2{line-height:1.25;color:#fff}h2{margin-top:2rem;font-size:1.2rem}a{color:#c9a4ff}</style></head><body>
<h1>Privacidade do atendimento</h1>
<p>Esta página explica como o assistente virtual do Drizzie City Roleplay trata as mensagens recebidas pelo site, WhatsApp, Instagram, Messenger e Discord.</p>
<h2>O que é guardado</h2>
<p>O texto das mensagens, o nome público do perfil e o identificador da conta ou telefone no canal usado. Senhas, documentos e números de cartão nunca são pedidos; quando reconhecidos no texto, são ocultados antes de serem guardados.</p>
<h2>Para que é usado</h2>
<p>Somente para responder ao seu atendimento. Não enviamos propaganda nem vendemos dados.</p>
<h2>Quem processa</h2>
<p>As mensagens são processadas pela Anthropic, fornecedora da inteligência artificial que redige as respostas, que pode mantê-las por tempo limitado segundo as próprias políticas. Quando um caso é encaminhado, a equipe do Drizzie City o recebe em um canal privado do Discord. O canal que você usa também trata as mensagens segundo as políticas dele.</p>
<h2>Por quanto tempo</h2>
<p>As conversas são apagadas do nosso sistema após ${limites.diasHistorico} dias. Se você pedir para não receber respostas, guardamos apenas o identificador necessário para respeitar o pedido.</p>
<h2 id="exclusao">Como apagar seus dados</h2>
<p>Envie <strong>apagar meus dados</strong> na própria conversa: a exclusão no nosso sistema é imediata. Para apagar também casos encaminhados à equipe, ou exercer outros direitos previstos na LGPD, fale com: ${escapar(contatoPrivacidade || 'a equipe, pelo Discord oficial')}.</p>
</body></html>`;
