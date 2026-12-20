## [1.13.1] — 2026-12-20

### Fotos de perfil
- As fotos do TikTok voltam a aparecer nos overlays: agora vêm da própria mensagem da live.
- Os Super Chats do YouTube também mostram a foto.

### Conexão e conta
- Se o Windows não tiver um navegador padrão, o login abre no Edge.
- Vincular o Twitch ou o Kick novamente agora renova a conexão; antes não fazia nada.
- Em Configurações há um novo painel **Telemetria**: mostra o estado e seu ID de instalação e permite recuperar a credencial com um código de suporte.

### Correções
- Corrigido um fechamento inesperado ao desconectar o YouTube.
- Corrigido o erro ao arrastar a pré-visualização de um overlay.
- Corrigidos erros ao ler algumas mensagens do TikTok.
- Se o serviço de voz não responder, o app espera menos e passa para a próxima mensagem.
- A busca de atualizações não falha mais quando o GitHub não responde: usa a última lista obtida.
- O relatório de bug inclui seus canais vinculados, mesmo sem estar conectado.
- O cartão do overlay de seguidor informa quais plataformas enviam o alerta.

### Voz
- O volume da voz agora chega a 200%: o botão **Aumentar volume** abre a faixa de 101 a 200% (acima de 100% pode distorcer).

### Sugerir ideias
- O formulário de sugestões já não pede o seu Discord nem o seu email.
- Só é obrigatório explicar a ideia, com pelo menos 40 caracteres; «Que problema quer resolver?» passou a ser opcional.
- Se a ideia for muito curta, um aviso próprio sob o campo (no seu idioma) substitui o do navegador.

### Editor de canvas e overlays
- As camadas se movem com as setas do teclado (de 10 em 10 com Shift) e se alinham com guias ao arrastar.
- Nova categoria **Metas**, com a meta de seguidores (somente TikTok).
- **Testar** agora mostra os alertas no canvas, não só o som.
- Os designs .epik são selecionados pelo tamanho do que desenham.
- Os atalhos de teclado para trocar de cena respondem com mais confiabilidade.
- Ao fechar o app, o overlay aberto no OBS não fica mais vazio nem em uma página de erro.
- Ocultar, remover ou reordenar uma camada não recarrega mais as outras no OBS.
- Exportar uma cena inclui seus GIFs e sons, e uma cena importada já tem link para o OBS.
- Correções ao desfazer, redefinir, excluir e mover camadas, e ao fechar o editor.

## [1.13.0] — 2026-12-15

### Winter Season
- Nova temporada de inverno, ativa de 1.º de dezembro a 15 de janeiro: botão na barra de título, anúncio de boas-vindas e janela própria do evento.
- **Pass de missões**: 9 missões que dão moedas: seguir o TikLiveTTS no TikTok, se inscrever no YouTube, entrar no Discord, transmitir por 4 e 8 horas, usar 3 skins diferentes, fazer multistream, ler 100 mensagens do chat com o TTS e tocar 15 músicas pedidas pelo chat.
- Seguir no TikTok é verificado de verdade numa janela dentro do app, mesmo que você ainda não nos seguisse. YouTube e Discord abrem no seu navegador e contam ao apertar o botão.
- **Lucky Drop**, **Mystery Ball** e **Shop** com a coleção de gengibre: Globo de neve, Árvore de luzes, Chat de gengibre e Fita de gengibre.
- **Coin Bank**: compre moedas com a Polar. Seu saldo e suas compras ficam ligados à sua conta.

### Ajustes dos overlays
- Os ajustes de cada overlay agora ficam em 5 acordeões: Geral, Aparência, Animações, Posição e Avançado.
- Novo modo **Básico / Avançado** em todos os overlays.
- O **editor de canvas** unificado agora está disponível para todos.

### Ajustes de voz
- Reorganizados em 5 abas: Voz, Avisos e frases, Filtros, Atalhos e Doações.
- Novo design dos **Filtros de idioma**.

### Loja, chat e planos
- **Navegador** como plugin da loja, que você pode adicionar à barra lateral, e botão Navegador nas ações rápidas do chat ao vivo.
- Modal de assinaturas e banner Pro do chat redesenhados.

### Conexão e conta
- TikTok: se você digitar um nome de exibição em vez do @usuário, o app recusa e avisa; um canal sem live é informado como tal; ele tenta de novo sozinho se a primeira conexão cair.
- Kick: a vinculação agora pede a permissão de leitura do canal que faltava.
- Chega de logouts fantasma, e agora há um limite de tentativas ao iniciar sessão.
- O tutorial inicial começa depois de entrar ou criar a conta.
- Se uma atualização for interrompida, o app recria sozinho os atalhos que faltavam.

### Um único link do OBS para todas as suas cenas
- **Copiar link para o OBS** agora permite escolher entre **«Todas as minhas cenas em uma fonte»** (recomendado), que mostra a cena ativa e troca com um atalho de teclado sem mexer no OBS, e **«Só esta cena»**.
- Atribua um atalho de teclado a cada cena com o botão direito sobre ela. Na primeira vez que copiar o link aparece um guia passo a passo, e você pode revê-lo em **«Ver tutorial»**.
- Os atalhos salvos ficam prontos sempre que você abre o app, sem entrar no editor, e aceitam várias teclas modificadoras (por exemplo **Ctrl+Shift+1**).

### Transições entre cenas
- Novo acordeão **«Transições de cenas»** no editor, com 56 transições: deslizar, zoom, giros, cortinas, 34 do estilo OBS (Relógio, Aquarela, Zigue-zague…), **esmaecer para cor** e **stinger** com imagem ou vídeo.
- Ajuste a duração, a cor e **inverter animação**, e veja a **pré-visualização** em um cartão flutuante ao lado do acordeão.
- O stinger é escolhido na sua biblioteca **Media** (ou enviado ali mesmo) ou com a URL de um vídeo.

### Cenas e editor
- Cada cena guarda o seu próprio design. Exporte cenas para um arquivo (ou um por cena) e importe-as em outra conta.
- Um overlay colocado sobre uma foto ou vídeo em tela cheia agora pode ser selecionado e movido, e arrastar não trava mais.
- **Cobrir tela** ajusta um GIF ou uma imagem a toda a tela, e o tamanho total não tem mais limite.
- **Overlay de teclado e mouse** personalizável: adicione ou remova teclas (até 20), mude a largura, use presets (WASD, MOBA, FPS…) ou salve os seus, e coloque o mouse à esquerda.

### Correções
- A janela de pagamento da Polar se fecha sozinha ao terminar.
- O Lucky Drop mostra o wallpaper ganho.
- A página de confirmação do Google não promete mais fechar sozinha.
- O alerta de **compartilhar** do TikTok agora mostra a foto de perfil.
- Os atalhos com **Shift + número** (Shift+1) agora podem ser atribuídos, e uma troca de atalho rejeitada não deixa mais a cena sem atalho.
- Foram corrigidos textos que apareciam com «?» em vários idiomas.

### Videos de YouTube
- [Ver vídeo das novidades](https://youtu.be/ghTy9olrfiw)

## [1.12.0] — 2026-10-21

### Login e cadastro
- Tela de acesso redesenhada, com imagem de fundo e textos novos.
- **Entrar**: entre com o Google em um clique ou escolha **«E-mail»** para usar e-mail e senha no mesmo cartão.
- **Criar conta**: o cadastro é só com o Google e pede um **nickname único**, seu nome de criador, que ninguém mais pode usar.

### Janela «Minha conta»
- Ao clicar no seu e-mail ou em **Minha conta** no menu da conta, abre-se uma janela própria com menu lateral, em vez de trocar de tela.
- **Perfil**: troque sua foto e seu banner, edite seu nickname com um clique, vincule o Google, saia ou exclua sua conta em um só lugar.
- **Faturamento**: seu plano com a data de renovação, sua forma de pagamento, o histórico de faturas com download em PDF e a opção de cancelar o plano, tudo em uma só tela.
- **Acessibilidade**: tamanho do texto (Normal, Médio, Grande, Muito grande), reduzir movimento nos overlays, TTS com voz lenta e alto contraste. As mudanças são aplicadas na hora.
- **Ajuda** abre direto o nosso Discord.
- A janela se adapta ao tamanho do app, cresce ao maximizar e não cobre os botões da janela.

### Mudanças
- Os ajustes de acessibilidade saem das Configurações avançadas e passam para **Minha conta → Acessibilidade**.

## [1.11.2] — 2026-10-09

### Moderação do chat
- Novo motor **Rust Chat Guard**, ligado de fábrica em modo observação (não bloqueia nada, só registra o que teria filtrado).
- Novo bloco **«Moderação do chat»** em Ajustes: nível, idiomas, palavras permitidas, palavras bloqueadas e estado do motor.
- Os idiomas do filtro **seguem o idioma da voz** do TTS automaticamente.
- Popup de **mensagens bloqueadas** a partir do badge da fila (bloqueadas, palavras e fila TTS).
- Gestão de palavras bloqueadas unificada e **salva por conta** (migra sozinha do formato anterior).
- O filtro respeita os veredictos do guard e as ações de moderação são salvas na hora.
- Novo filtro de **texto sem sentido** (teclas aleatórias como «asdfghjkl;»): se alguém manda várias seguidas, a mensagem aparece no chat mas não é lida. Vem ativo de fábrica e você pode mudar para «Só avisar» ou «Desligado» em Ajustes > «Moderação do chat». Nunca silencia a pessoa: isso é você quem decide. Mensagens com palavras reais, risadas (`jajaja`, `wkwkwk`, `ㅋㅋㅋ`), emotes ou links não são marcadas.
- No popup de mensagens bloqueadas, as de texto sem sentido têm um botão **«Silenciar usuário»** caso você queira cortar o spammer.
- **Importar palavras bloqueadas** de um arquivo `.json`, com um assistente de 3 passos: «Formato» (exemplo pronto para copiar), «Importar» (arraste ou escolha o arquivo) e «Confirmar» (quantas são novas e uma prévia). As palavras se somam à sua lista atual, não a substituem.

### Overlays do OBS
- Novo **overlay de espectadores do TikTok** com personalização, prévia e botão de teste.
- Chat, Top Likers e **Top Doadores** com ajustes completos em «Personalizar»; avatares, cargos (moderador/inscrito) e anel com bolha da plataforma no avatar.
- **Prévia com dados de exemplo** sem precisar estar conectado (chat com as 4 plataformas, alertas fixos).
- Alertas de Follow/Share simplificados e cor de destaque no Top Likers. O fundo personalizado foi removido.

### Canais
- **TikTok com sessão persistente por conta**: login/logout dentro de «Adicionar canal», aviso de sessão expirada e tutorial que explica o login.
- Reconexão muito mais estável: se recupera quando a sala muda, vigia com sinal duplo para não reconectar lives tranquilas e tenta de novo Twitch e YouTube após silêncios.
- As tentativas de conexão dos canais são mantidas entre tentativas.
- Inicialização mais rápida (o cliente do TikTok só carrega quando é usado).

### Conta e planos
- Botão **Excluir conta** no perfil, com senha e confirmação digitando a palavra.
- Seletor **mensal / anual** e troca de intervalo pela conta; o popup de planos e o checkout abrem no mensal.
- Banner de upgrade para Pro abaixo da barra «Lê» (só no plano Free), banner rotativo no chat e modal de código de desconto.
- Modais de **doações** e de **cancelamento do Pro** redesenhados; vídeos demo das funções Pro; **Clips** passa a ser função Pro com sua demo.
- O botão de melhorar plano abre a comparação de planos; o popup não aparece mais ao iniciar.
- Paywall do painel móvel e painel móvel com badge Pro e menu de conta.

### Legal e privacidade
- **Termos e Política de Privacidade v2.1** (com tradução para o inglês).
- O instalador pede para aceitá-los em cada instalação e atualização; sem aceitar, não inicia telemetria, analítica nem relatório de erros.
- Os termos são informados no cadastro.

### Interface
- **Voz e áudio** redesenhado em 3 cartões, adaptável à largura da janela.
- **Atalhos de teclado em abas**: TTS e chat, Música e Geral.
- Ícones SVG no lugar de símbolos em Ajustes, feedback ao clicar e Canais com estilos unificados.
- Efeitos de evento e aviso de conexão falhada.
- Novidades com vídeo do YouTube incorporado.
- Conexão do agente **MCP** simplificada (snippets mais claros).
- Agora você pode fechar a janela sem desligar o app. Se ativar **Minimizar para a bandeja ao fechar** em Ajustes, ao clicar no X o TikLiveTTS se esconde na bandeja do sistema (perto do relógio) e continua lendo o chat. Para fechar de vez, clique com o botão direito no ícone dele e escolha **Sair**. Vem desativado, então o X continua fechando o app como antes até você ativar.
- Nova opção **Abrir ao iniciar o Windows**: o TikLiveTTS abre sozinho ao ligar o PC, assim já está pronto quando você começa sua live.

### Correções
- Badge da fila com texto claro e redesenhado ao carregar o idioma.
- O banner do Pro volta a aparecer a cada abertura.
- Textos corrompidos (mojibake) corrigidos nos 10 idiomas e chaves novas traduzidas.
- O tutorial de canais apontava para um elemento oculto; o login do TikTok não sumia ao entrar.
- Os chips de plataforma do overlay de chat mostravam errado o estado marcado.
- Barra lateral padrão em instalação nova (chat, overlays, clips, moderação).
- O Soundpad valida melhor a lista recebida; mensagem de chat simulada com id único.
- TTS: o áudio que trava é cortado e o tamanho do texto é limitado.
- `--user-data-dir` é respeitado quando indicado explicitamente.
- Vários ajustes de ícones, modais e estados na interface.
- Importar palavras bloqueadas não aceita mais arquivos com formato inválido: um JSON quebrado ou que não seja uma lista de palavras é rejeitado com um aviso claro, em vez de dar um erro genérico ou encher a lista de lixo.
- Avisos de voz do TikLiveTTS mais inteligentes: o primeiro toca aos 15 minutos e os seguintes no máximo a cada 25 minutos, e só quando há gente na sua live. Se a live estiver vazia, eles esperam chegar público em vez de tocar mesmo assim. Antes podiam se repetir muito seguido ou demorar demais para tocar. Com o plano Pro eles não tocam.
- A voz não lê mais os números longos dos nicks: `pablito434435433453` é lido como «pablito», e as contas sem nome próprio (`user14423423…`, `usuario14423423…`) são lidas como «usuário», no idioma do app. Vale para o chat e para os avisos de entradas, follows, presentes, likes e shares. Nomes com poucos números (`lu15`, `pablo2024`) são lidos como antes, e na tela, no OBS e nos rankings o nick continua aparecendo completo.
- Bot de música: pedir uma música com um link do YouTube (`!p https://youtu.be/...`) volta a tocar essa música. Antes o link se perdia e o bot buscava a palavra «link», então tocava outra música. No chat e na voz o link continua aparecendo como «link».
- Bot de música: o motor do YouTube agora recebe as correções no mesmo dia em que saem, em vez de esperar semanas pela próxima versão estável, então os pedidos param de falhar muito antes quando o YouTube muda algo. Se uma atualização do motor ficava pela metade porque havia música tocando, ela termina de ser aplicada sozinha ao abrir o app de novo.
- Kick: o chat volta a conectar. A Kick mudou o sistema que usa no chat ao vivo e o app não conseguia mais lê-lo: a conexão falhava. Agora ele usa o sistema novo da Kick, continua sem pedir conta nem login, e a conexão se mantém sozinha durante toda a live.

### Videos de YouTube
- [Ver vídeo de novidades](https://www.youtube.com/watch?v=TNSqxGlOCyE)
