// Vigia · landing: idioma, tablero de la portada, versión publicada y compartir. Sin dependencias.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const URL_SITE = 'https://vigiaos.vercel.app/';

  // ------------------------------------------------------------------ textos
  // El español está escrito en el HTML; aquí van los demás idiomas. Las claves b* son del tablero.
  const ES_EXTRA = {
    title: 'Vigia',
    desc: 'Vigia optimiza Windows para jugar: libera RAM, apaga lo que arranca con Windows, ajusta el sistema y crea una ISO limpia. Guarda una copia antes de cada cambio. Gratis y sin cuentas.',
    shareOk: 'Enlace copiado. Pégalo donde quieras.',
    shareText: 'Vigia: optimiza el PC para jugar y guarda copia de todo. Gratis y sin cuentas.',
    bRam: 'Memoria', bRamA: '52 % en uso', bRamB: '16 % en uso',
    bStart: 'Inicio de Windows', bStartA: '9 programas', bStartB: 'solo Vigia',
    bTw: 'Ajustes de Windows', bTwA: 'como vienen', bTwB: 'para jugar',
    bUs: 'Vigia en reposo', bUsV: '0,1 % CPU', bCopy: 'copia guardada',
    pfCpOk: 'Copiada', cpOk: 'Copiado',
  };
  const T = {
    en: {
      title: 'Vigia',
      desc: 'Vigia tunes Windows for gaming: frees RAM, turns off what starts with Windows, adjusts the system and builds a clean ISO. It saves a backup before every change. Free, no account.',
      skip: 'Skip to content', navAria: 'Sections', navWhat: 'What it does', navCopies: 'Backups', navSupport: 'Support', langLabel: 'Language',
      heroH: 'Real optimization. Measurable performance.',
      heroLead: 'Vigia frees RAM, turns off what starts with Windows and tunes the system for gaming. Before it touches anything it saves how things were, and you undo it in one click.',
      navInstall: 'Install', cmdK: 'Paste this in a terminal and press Enter', cmdHow: 'Right-click Start and pick “Terminal”.', cmdSee: 'See the script', dlAlt: 'Or download the installer', cpOk: 'Copied', sfCmd: 'This warning belongs to the direct download. With the command above it doesn’t usually appear, because Windows only shows it for files a browser downloaded. The command downloads that same installer from GitHub, checks its fingerprint and opens it. You don’t need an administrator terminal: the installer asks for permission itself, and if you say no, nothing changes.', dlMeta: 'Windows 10 and 11 · 64-bit', 
      t1: 'Free, not for sale', t2: 'No account, no ads', t3: 'Your files never leave',
      whatH: 'What it changes on your PC', whatP: 'Every part explains what it changes in plain words. Anything risky comes off and flagged.',
      m1h: 'Simple mode', m1p: 'Answer a few questions (do you game? use a printer? Xbox?) and Vigia does the rest.',
      m2h: 'Memory', m2p: 'Frees RAM on its own when it hits 60% and sets the Windows timer to 0.5 ms while it’s open. In one test it gave back 11.2 GB.', m2r: '52% → 16%',
      m3h: 'Windows startup', m3p: 'Turn off everything that starts with Windows in one click.',
      m4h: 'Games', m4p: 'Windows settings for gaming and a Fortnite profile. It only edits config files and never touches anti-cheat.',
      m5h: 'Monitor', m5p: 'Temperature, load and clock using the same counters as Task Manager, plus which program is using too much.',
      m6h: 'Windows ISO', m6p: 'Builds a clean ISO from the official one: local account, no ads, no TPM check, no automatic BitLocker. Then writes it to a USB drive.',
      m7h: 'BIOS', m7p: 'Reads your motherboard and tells you what to enable, like EXPO or Resizable BAR. It never writes to the BIOS.',
      m8h: 'Apps and storage', m8p: 'Removes the Windows apps you don\u2019t need and clears old temp files. Anything in use is left alone.',
      shotsH: 'Vigia screenshots',
      shot1Alt: 'Vigia Simple mode screen: yes or no questions about gaming, printing, Xbox and search.', shot1: 'Simple mode: you answer, Vigia does the rest.',
      shot2Alt: 'Vigia Monitor screen: CPU, GPU and memory with temperature, load and clock, and a one-minute graph.', shot2: 'Monitor: what Task Manager measures, plus temperatures.',
      copiesH: 'Every change leaves a backup',
      c1h: 'Saves how it was', c1p: 'Registry, services, Windows startup or resolution. If it can\u2019t save the backup, it changes nothing.',
      c2h: 'Changes only what you ticked', c2p: 'Medium and high risk settings are tested first in a virtual machine with a clean Windows.',
      c3h: 'Undo in one click', c3p: 'From Backups or from the icon by the clock. \u201cBack to how it was\u201d restores everything.',
      costH: 'Minimized, it\u2019s barely there', costP: 'An optimizer shouldn\u2019t be the thing eating your performance. Minimized, it stops reading sensors and drawing, and gives its memory back to Windows.',
      benchCap: 'Vigia resource use', benchCpu: 'CPU (one core)', benchOpen: 'Open', benchMin: 'Minimized', bOpenCpu: '6.7%', bMinCpu: '0.1%',
      pfVtB: 'The installer no longer uses PowerShell or hidden command windows: it creates the Desktop and Start menu shortcuts with the Windows function made for that.', ssLbl: 'See how to open it, step by step', navSafe: 'Safety', t4: '0 of 71 antivirus engines flag it', sfH: 'Windows may show a blue warning', sfP: 'Windows shows it for programs it doesn’t know yet. Vigia doesn’t have a paid publisher certificate yet, so the warning appears. It doesn’t say there’s a virus: it says Windows doesn’t know who publishes it. Below you can check that the file is the one we published and that it’s clean.', ssT: 'Windows protected your PC', ssP: 'Microsoft Defender SmartScreen prevented an unrecognised app from starting. Running this app might put your PC at risk.', ssMore: 'More info', ssNo: 'Don’t run', ssApp: 'App:', ssPub: 'Publisher:', ssUnk: 'Unknown publisher', ssRun: 'Run anyway', sf1: 'Click <b>“More info”</b>, the link below the text.', sf2: 'Check that it says <b>Vigia-Setup.exe</b> and click <b>“Run anyway”</b>.', pfH: 'How to know it’s clean', pfVtK: 'VirusTotal scan', pfVtP: 'of 71 antivirus engines flag it as dangerous. Those that checked it include Microsoft Defender, Kaspersky, ESET and Bitdefender.', pfVtNew: 'This version’s installer is new: see its VirusTotal scan.', pfVtA: 'See the full report', pfVtD: 'Scanned on 1 November 2026', pfHK: 'Installer fingerprint (SHA-256)', pfCp: 'Copy', pfCpOk: 'Copied', pfHP: 'It’s the same one GitHub shows next to the file. To see your download’s, open PowerShell and paste:', pfHE: 'If both match, you have exactly the file we published.', pfSK: 'And inside', pfS1: 'Before installing, it checks that the package carries Vigia’s digital signature (separate from the Windows certificate). If someone changed it, it won’t install it.', pfS2: 'Every version is published on GitHub with its notes and the list of hashes (SHA256SUMS.txt).', pfS3: 'It doesn’t turn off Defender or SmartScreen, and it doesn’t ask you to.',
      supH: 'Actually free', supP: 'No email, no sign-up, and no paid version keeping the good parts. If Vigia helped you, here\u2019s how to help back:',
      a5h: 'Donate with PayPal', a5p: 'By card or PayPal account.', a2h: 'Share', a2p: 'Send the link to a friend.',
      a3h: 'Tell us what\u2019s broken', a3p: 'Open a report on GitHub.', a4h: 'Tell us what could be better', a4p: 'Ideas go on GitHub too.',
      endH: 'Try it on your PC', smartH: 'If Windows warns you',
      smart: 'The installer isn\u2019t publisher-signed yet, so Windows may show \u201cWindows protected your PC\u201d. Click \u201cMore info\u201d, then \u201cRun anyway\u201d. The installer checks Vigia\u2019s signature before installing it.',
      fRel: 'All versions', fLic: 'GPL-3.0 license', fPriv: 'Privacy', fLegal: 'Legal notice',
      fTag: 'Really optimize your PC. Nothing behind your back.', fOpen: ', with the code in plain sight',
      fcProd: 'Program', fInst: 'Install', fLast: 'Latest version', fWhat: 'What it changes on your PC',
      fcLearn: 'Learn more', fSafe: 'Is it safe?', fBack: 'Backups',
      fcComm: 'People', fBug: 'Report a bug', fIdea: 'Ask for something', fDon: 'Support the project',
      shareOk: 'Link copied. Paste it anywhere.', shareText: 'Vigia: tunes your PC for gaming and backs up everything. Free, no account.',
      bRam: 'Memory', bRamA: '52% in use', bRamB: '16% in use', bStart: 'Windows startup', bStartA: '9 programs', bStartB: 'only Vigia',
      bTw: 'Windows settings', bTwA: 'out of the box', bTwB: 'for gaming', bUs: 'Vigia idle', bUsV: '0.1% CPU', bCopy: 'backup saved',
    },
    pt: {
      title: 'Vigia',
      desc: 'O Vigia otimiza o Windows para jogar: libera RAM, desliga o que inicia com o Windows, ajusta o sistema e cria uma ISO limpa. Salva uma cópia antes de cada mudança. Grátis e sem conta.',
      skip: 'Pular para o conteúdo', navAria: 'Seções', navWhat: 'O que faz', navCopies: 'Cópias', navSupport: 'Apoie', langLabel: 'Idioma',
      heroH: 'Otimização real. Desempenho que se mede.',
      heroLead: 'O Vigia libera a RAM, desliga o que inicia com o Windows e ajusta o sistema para jogar. Antes de mexer em algo, salva como estava, e você desfaz com um clique.',
      navInstall: 'Instalar', cmdK: 'Cole isto em um terminal e pressione Enter', cmdHow: 'Botão direito em Iniciar e escolha “Terminal”.', cmdSee: 'Ver o script', dlAlt: 'Ou baixe o instalador', cpOk: 'Copiado', sfCmd: 'Esse aviso é do download direto. Com o comando acima ele não costuma aparecer, porque o Windows só o mostra com arquivos baixados por um navegador. O comando baixa esse mesmo instalador do GitHub, confere a impressão digital e o abre. Não precisa de um terminal de administrador: o instalador pede a permissão sozinho e, se você disser não, nada muda.', dlMeta: 'Windows 10 e 11 · 64 bits', 
      t1: 'Grátis, não se vende', t2: 'Sem conta nem anúncios', t3: 'Seus arquivos não saem',
      whatH: 'O que ele mexe no seu PC', whatP: 'Cada parte explica o que muda em palavras simples. O que é arriscado vem desligado e marcado.',
      m1h: 'Modo simples', m1p: 'Você responde umas perguntas (joga? usa impressora? Xbox?) e o Vigia faz o resto.',
      m2h: 'Memória', m2p: 'Libera a RAM sozinho ao chegar a 60 % e põe o relógio do Windows em 0,5 ms enquanto está aberto. Num teste devolveu 11,2 GB.', m2r: '52 % → 16 %',
      m3h: 'Inicialização do Windows', m3p: 'Desliga com um clique tudo o que inicia com o Windows.',
      m4h: 'Jogos', m4p: 'Ajustes do Windows para jogar e perfil para Fortnite. Só edita arquivos de configuração; nunca mexe no anti-cheat.',
      m5h: 'Monitor', m5p: 'Temperatura, carga e clock com os mesmos contadores do Gerenciador de Tarefas, e qual programa gasta demais.',
      m6h: 'ISO do Windows', m6p: 'Cria uma ISO limpa a partir da oficial: conta local, sem anúncios, sem TPM nem BitLocker automático. E grava num pendrive.',
      m7h: 'BIOS', m7p: 'Lê sua placa-mãe e diz o que ativar, como EXPO ou Resizable BAR. Nunca grava na BIOS.',
      m8h: 'Apps e armazenamento', m8p: 'Remove os apps do Windows que sobram e limpa temporários antigos. O que está em uso não é tocado.',
      shotsH: 'Capturas do Vigia',
      shot1Alt: 'Tela Modo simples do Vigia: perguntas de sim ou não sobre jogos, impressora, Xbox e pesquisa.', shot1: 'Modo simples: você responde, o Vigia faz o resto.',
      shot2Alt: 'Tela Monitor do Vigia: CPU, GPU e memória com temperatura, carga e clock, e o gráfico do último minuto.', shot2: 'Monitor: o mesmo que o Gerenciador de Tarefas mede, mais as temperaturas.',
      copiesH: 'Cada mudança deixa sua cópia',
      c1h: 'Salva como estava', c1p: 'Registro, serviços, inicialização ou resolução. Se não consegue salvar a cópia, não muda nada.',
      c2h: 'Muda só o que você marcou', c2p: 'Ajustes de risco médio ou alto são testados antes numa máquina virtual com Windows limpo.',
      c3h: 'Desfaz com um clique', c3p: 'Em Cópias ou no ícone ao lado do relógio. «Voltar como estava» devolve tudo.',
      costH: 'Minimizado, quase não existe', costP: 'Um otimizador não deveria ser o que tira seu desempenho. Minimizado, para de ler sensores e de desenhar, e devolve a memória ao Windows.',
      benchCap: 'Consumo do Vigia', benchCpu: 'CPU (um núcleo)', benchOpen: 'Aberto', benchMin: 'Minimizado', bOpenCpu: '6,7 %', bMinCpu: '0,1 %',
      pfVtB: 'O instalador já não usa PowerShell nem janelas de comandos ocultas: cria os atalhos da Área de Trabalho e do menu Iniciar com a função do Windows feita para isso.', ssLbl: 'Ver como abrir, passo a passo', navSafe: 'Segurança', t4: '0 de 71 antivírus o detectam', sfH: 'O Windows pode mostrar um aviso azul', sfP: 'O Windows mostra esse aviso com programas que ainda não conhece. O Vigia ainda não tem um certificado de editor pago, por isso o aviso aparece. Ele não diz que há vírus: diz que o Windows não conhece quem o publica. Abaixo você pode conferir que o arquivo é o que publicamos e que está limpo.', ssT: 'O Windows protegeu o computador', ssP: 'O Microsoft Defender SmartScreen impediu a inicialização de um aplicativo não reconhecido. A execução desse aplicativo pode colocar seu computador em risco.', ssMore: 'Mais informações', ssNo: 'Não executar', ssApp: 'Aplicativo:', ssPub: 'Editor:', ssUnk: 'Editor desconhecido', ssRun: 'Executar assim mesmo', sf1: 'Clique em <b>“Mais informações”</b>, o link que aparece abaixo do texto.', sf2: 'Confira que diz <b>Vigia-Setup.exe</b> e clique em <b>“Executar assim mesmo”</b>.', pfH: 'Como saber que está limpo', pfVtK: 'Análise do VirusTotal', pfVtP: 'de 71 antivírus o marcam como perigoso. Entre os que o analisaram estão Microsoft Defender, Kaspersky, ESET e Bitdefender.', pfVtNew: 'O instalador desta versão é novo: veja a análise dele no VirusTotal.', pfVtA: 'Ver o relatório completo', pfVtD: 'Analisado em 1 de novembro de 2026', pfHK: 'Impressão digital do instalador (SHA-256)', pfCp: 'Copiar', pfCpOk: 'Copiado', pfHP: 'É a mesma que o GitHub mostra junto ao arquivo. Para ver a do seu download, abra o PowerShell e cole:', pfHE: 'Se as duas forem iguais, você tem exatamente o arquivo que publicamos.', pfSK: 'E por dentro', pfS1: 'Antes de instalar, ele confere se o pacote tem a assinatura digital do Vigia (é diferente do certificado do Windows). Se alguém o alterou, não instala.', pfS2: 'Cada versão é publicada no GitHub com suas notas e a lista de hashes (SHA256SUMS.txt).', pfS3: 'Não desliga o Defender nem o SmartScreen, e não pede para você fazer isso.',
      supH: 'Grátis de verdade', supP: 'Não pede e-mail nem cadastro, e não há versão paga guardando o melhor. Se o Vigia te ajudou, dá para ajudar assim:',
      a5h: 'Doar pelo PayPal', a5p: 'Com cartão ou conta PayPal.', a2h: 'Compartilhar', a2p: 'Mande o link para um amigo.',
      a3h: 'Conte o que falha', a3p: 'Abra um relato no GitHub.', a4h: 'Conte o que poderia melhorar', a4p: 'As ideias também vão no GitHub.',
      endH: 'Experimente no seu PC', smartH: 'Se o Windows avisar',
      smart: 'O instalador ainda não tem assinatura de editor, então o Windows pode mostrar «O Windows protegeu o computador». Clique em «Mais informações» e depois em «Executar assim mesmo». O instalador confere a assinatura do Vigia antes de instalar.',
      fRel: 'Todas as versões', fLic: 'Licença GPL-3.0', fPriv: 'Privacidade', fLegal: 'Aviso legal',
      fTag: 'Otimize o seu PC de verdade. Nada pelas suas costas.', fOpen: ', com o código à vista',
      fcProd: 'Programa', fInst: 'Instalar', fLast: 'Última versão', fWhat: 'O que muda no seu PC',
      fcLearn: 'Saber mais', fSafe: 'É seguro?', fBack: 'Cópias de segurança',
      fcComm: 'Gente', fBug: 'Contar um erro', fIdea: 'Pedir algo', fDon: 'Apoiar o projeto',
      shareOk: 'Link copiado. Cole onde quiser.', shareText: 'Vigia: otimiza o PC para jogar e guarda cópia de tudo. Grátis e sem conta.',
      bRam: 'Memória', bRamA: '52 % em uso', bRamB: '16 % em uso', bStart: 'Inicialização', bStartA: '9 programas', bStartB: 'só o Vigia',
      bTw: 'Ajustes do Windows', bTwA: 'como vêm', bTwB: 'para jogar', bUs: 'Vigia parado', bUsV: '0,1 % CPU', bCopy: 'cópia salva',
    },
    fr: {
      title: 'Vigia',
      desc: 'Vigia optimise Windows pour le jeu : libère la RAM, coupe ce qui démarre avec Windows, règle le système et crée une ISO propre. Une copie avant chaque changement. Gratuit, sans compte.',
      skip: 'Aller au contenu', navAria: 'Sections', navWhat: 'Ce qu\u2019il fait', navCopies: 'Copies', navSupport: 'Soutenir', langLabel: 'Langue',
      heroH: 'Une vraie optimisation. Des performances mesurables.',
      heroLead: 'Vigia libère la RAM, coupe ce qui démarre avec Windows et règle le système pour le jeu. Avant de toucher à quoi que ce soit, il garde l\u2019état d\u2019origine, et vous annulez en un clic.',
      navInstall: 'Installer', cmdK: 'Collez ceci dans un terminal et appuyez sur Entrée', cmdHow: 'Clic droit sur Démarrer, puis « Terminal ».', cmdSee: 'Voir le script', dlAlt: 'Ou téléchargez l’installateur', cpOk: 'Copié', sfCmd: 'Cet avertissement concerne le téléchargement direct. Avec la commande ci-dessus, il n’apparaît généralement pas, car Windows ne l’affiche que pour les fichiers téléchargés par un navigateur. La commande télécharge ce même installateur depuis GitHub, vérifie son empreinte et l’ouvre. Pas besoin d’un terminal administrateur : l’installateur demande l’autorisation lui-même et, si vous refusez, rien ne change.', dlMeta: 'Windows 10 et 11 · 64 bits', 
      t1: 'Gratuit, pas à vendre', t2: 'Sans compte ni pub', t3: 'Vos fichiers ne sortent pas',
      whatH: 'Ce qu\u2019il touche sur votre PC', whatP: 'Chaque partie explique ce qu\u2019elle change avec des mots simples. Ce qui est risqué est désactivé et signalé.',
      m1h: 'Mode simple', m1p: 'Vous répondez à quelques questions (vous jouez ? imprimante ? Xbox ?) et Vigia fait le reste.',
      m2h: 'Mémoire', m2p: 'Libère la RAM tout seul à 60 % et règle l\u2019horloge de Windows sur 0,5 ms tant qu\u2019il est ouvert. Lors d\u2019un test, il a rendu 11,2 Go.', m2r: '52 % → 16 %',
      m3h: 'Démarrage de Windows', m3p: 'Coupe en un clic tout ce qui démarre avec Windows.',
      m4h: 'Jeux', m4p: 'Réglages Windows pour le jeu et profil Fortnite. Il ne modifie que des fichiers de configuration, jamais l\u2019anti-triche.',
      m5h: 'Moniteur', m5p: 'Température, charge et fréquence avec les mêmes compteurs que le Gestionnaire des tâches, et le programme qui consomme trop.',
      m6h: 'ISO de Windows', m6p: 'Crée une ISO propre à partir de l\u2019officielle : compte local, sans pub, sans TPM ni BitLocker automatique. Puis l\u2019écrit sur une clé USB.',
      m7h: 'BIOS', m7p: 'Lit votre carte mère et vous dit quoi activer, comme EXPO ou Resizable BAR. Il n\u2019écrit jamais dans le BIOS.',
      m8h: 'Applis et stockage', m8p: 'Retire les applis Windows en trop et nettoie les vieux fichiers temporaires. Ce qui est utilisé n\u2019est pas touché.',
      shotsH: 'Captures de Vigia',
      shot1Alt: 'Écran Mode simple de Vigia : questions oui ou non sur le jeu, l\u2019imprimante, la Xbox et la recherche.', shot1: 'Mode simple : vous répondez, Vigia fait le reste.',
      shot2Alt: 'Écran Moniteur de Vigia : CPU, GPU et mémoire avec température, charge et fréquence, et le graphique de la dernière minute.', shot2: 'Moniteur : ce que mesure le Gestionnaire des tâches, plus les températures.',
      copiesH: 'Chaque changement laisse sa copie',
      c1h: 'Garde l\u2019état d\u2019origine', c1p: 'Registre, services, démarrage ou résolution. S\u2019il ne peut pas enregistrer la copie, il ne change rien.',
      c2h: 'Change seulement ce que vous cochez', c2p: 'Les réglages à risque moyen ou élevé sont d\u2019abord testés dans une machine virtuelle avec un Windows propre.',
      c3h: 'Annulez en un clic', c3p: 'Depuis Copies ou l\u2019icône près de l\u2019horloge. « Revenir comme avant » remet tout.',
      costH: 'Réduit, il se fait oublier', costP: 'Un optimiseur ne devrait pas être ce qui vous coûte des performances. Réduit, il arrête de lire les capteurs et de dessiner, et rend sa mémoire à Windows.',
      benchCap: 'Consommation de Vigia', benchCpu: 'CPU (un cœur)', benchOpen: 'Ouvert', benchMin: 'Réduit', bOpenCpu: '6,7 %', bMinCpu: '0,1 %',
      pfVtB: 'L’installateur n’utilise plus PowerShell ni de fenêtres de commandes masquées : il crée les raccourcis du Bureau et du menu Démarrer avec la fonction de Windows prévue pour ça.', ssLbl: 'Voir comment l’ouvrir, étape par étape', navSafe: 'Sécurité', t4: '0 antivirus sur 71 le détecte', sfH: 'Windows peut afficher un avertissement bleu', sfP: 'Windows l’affiche pour les programmes qu’il ne connaît pas encore. Vigia n’a pas encore de certificat d’éditeur payant, donc l’avertissement apparaît. Il ne dit pas qu’il y a un virus : il dit que Windows ne connaît pas son éditeur. Ci-dessous, vous pouvez vérifier que le fichier est bien celui que nous avons publié et qu’il est sain.', ssT: 'Windows a protégé votre ordinateur', ssP: 'Microsoft Defender SmartScreen a empêché le démarrage d’une application non reconnue. L’exécution de cette application peut présenter un risque pour votre ordinateur.', ssMore: 'Informations complémentaires', ssNo: 'Ne pas exécuter', ssApp: 'Application :', ssPub: 'Éditeur :', ssUnk: 'Éditeur inconnu', ssRun: 'Exécuter quand même', sf1: 'Cliquez sur <b>« Informations complémentaires »</b>, le lien sous le texte.', sf2: 'Vérifiez qu’il indique <b>Vigia-Setup.exe</b> et cliquez sur <b>« Exécuter quand même »</b>.', pfH: 'Comment savoir qu’il est sain', pfVtK: 'Analyse VirusTotal', pfVtP: 'antivirus sur 71 le signalent comme dangereux. Parmi ceux qui l’ont analysé : Microsoft Defender, Kaspersky, ESET et Bitdefender.', pfVtNew: 'L’installateur de cette version est nouveau : consultez son analyse sur VirusTotal.', pfVtA: 'Voir le rapport complet', pfVtD: 'Analysé le 1er novembre 2026', pfHK: 'Empreinte de l’installateur (SHA-256)', pfCp: 'Copier', pfCpOk: 'Copiée', pfHP: 'C’est celle que GitHub affiche à côté du fichier. Pour voir celle de votre téléchargement, ouvrez PowerShell et collez :', pfHE: 'Si les deux correspondent, vous avez exactement le fichier que nous avons publié.', pfSK: 'Et à l’intérieur', pfS1: 'Avant d’installer, il vérifie que le paquet porte la signature numérique de Vigia (distincte du certificat Windows). Si quelqu’un l’a modifié, il ne l’installe pas.', pfS2: 'Chaque version est publiée sur GitHub avec ses notes et la liste des empreintes (SHA256SUMS.txt).', pfS3: 'Il ne désactive ni Defender ni SmartScreen, et ne vous demande pas de le faire.',
      supH: 'Vraiment gratuit', supP: 'Pas d\u2019e-mail, pas d\u2019inscription, et pas de version payante qui garde le meilleur. Si Vigia vous a servi, voici comment aider :',
      a5h: 'Faire un don via PayPal', a5p: 'Par carte ou compte PayPal.', a2h: 'Partager', a2p: 'Envoyez le lien à un ami.',
      a3h: 'Dites-nous ce qui ne marche pas', a3p: 'Ouvrez un rapport sur GitHub.', a4h: 'Dites-nous ce qui pourrait être mieux', a4p: 'Les idées vont aussi sur GitHub.',
      endH: 'Essayez-le sur votre PC', smartH: 'Si Windows vous avertit',
      smart: 'L\u2019installateur n\u2019a pas encore de signature d\u2019éditeur, Windows peut donc afficher « Windows a protégé votre ordinateur ». Cliquez sur « Informations complémentaires » puis « Exécuter quand même ». L\u2019installateur vérifie la signature de Vigia avant de l\u2019installer.',
      fRel: 'Toutes les versions', fLic: 'Licence GPL-3.0', fPriv: 'Confidentialité', fLegal: 'Mentions légales',
      fTag: 'Optimisez vraiment votre PC. Rien dans votre dos.', fOpen: ', avec le code à la vue de tous',
      fcProd: 'Programme', fInst: 'Installer', fLast: 'Dernière version', fWhat: 'Ce qu’il change sur votre PC',
      fcLearn: 'En savoir plus', fSafe: 'Est-ce sûr ?', fBack: 'Sauvegardes',
      fcComm: 'Les gens', fBug: 'Signaler un bug', fIdea: 'Demander quelque chose', fDon: 'Soutenir le projet',
      shareOk: 'Lien copié. Collez-le où vous voulez.', shareText: 'Vigia : optimise le PC pour le jeu et garde une copie de tout. Gratuit, sans compte.',
      bRam: 'Mémoire', bRamA: '52 % utilisée', bRamB: '16 % utilisée', bStart: 'Démarrage', bStartA: '9 programmes', bStartB: 'Vigia seul',
      bTw: 'Réglages Windows', bTwA: 'd\u2019origine', bTwB: 'pour jouer', bUs: 'Vigia au repos', bUsV: '0,1 % CPU', bCopy: 'copie gardée',
    },
    de: {
      title: 'Vigia',
      desc: 'Vigia optimiert Windows fürs Spielen: gibt RAM frei, schaltet Autostart-Programme ab, passt das System an und erstellt eine saubere ISO. Vor jeder Änderung wird gesichert. Kostenlos, ohne Konto.',
      skip: 'Zum Inhalt', navAria: 'Abschnitte', navWhat: 'Was es macht', navCopies: 'Sicherungen', navSupport: 'Unterstützen', langLabel: 'Sprache',
      heroH: 'Echte Optimierung. Messbare Leistung.',
      heroLead: 'Vigia gibt RAM frei, schaltet ab, was mit Windows startet, und stellt das System aufs Spielen ein. Bevor es etwas ändert, sichert es den alten Zustand, und du machst es mit einem Klick rückgängig.',
      navInstall: 'Installieren', cmdK: 'Dies in ein Terminal einfügen und Enter drücken', cmdHow: 'Rechtsklick auf Start, dann „Terminal“.', cmdSee: 'Skript ansehen', dlAlt: 'Oder den Installer herunterladen', cpOk: 'Kopiert', sfCmd: 'Diese Warnung gehört zum direkten Download. Mit dem Befehl oben erscheint sie in der Regel nicht, weil Windows sie nur bei Dateien zeigt, die ein Browser heruntergeladen hat. Der Befehl lädt denselben Installer von GitHub, prüft seinen Fingerabdruck und öffnet ihn. Kein Administrator-Terminal nötig: der Installer fragt die Erlaubnis selbst, und wenn du ablehnst, ändert sich nichts.', dlMeta: 'Windows 10 und 11 · 64 Bit', 
      t1: 'Kostenlos, nicht verkäuflich', t2: 'Ohne Konto, ohne Werbung', t3: 'Deine Dateien bleiben hier',
      whatH: 'Was es an deinem PC ändert', whatP: 'Jeder Bereich erklärt in einfachen Worten, was er ändert. Riskantes ist aus und markiert.',
      m1h: 'Einfacher Modus', m1p: 'Du beantwortest ein paar Fragen (spielst du? Drucker? Xbox?) und Vigia erledigt den Rest.',
      m2h: 'Arbeitsspeicher', m2p: 'Gibt RAM von selbst frei, sobald 60 % erreicht sind, und stellt den Windows-Timer auf 0,5 ms, solange es offen ist. In einem Test kamen 11,2 GB zurück.', m2r: '52 % → 16 %',
      m3h: 'Windows-Autostart', m3p: 'Schaltet mit einem Klick alles ab, was mit Windows startet.',
      m4h: 'Spiele', m4p: 'Windows-Einstellungen fürs Spielen und ein Fortnite-Profil. Es ändert nur Konfigurationsdateien, nie den Anti-Cheat.',
      m5h: 'Monitor', m5p: 'Temperatur, Last und Takt mit denselben Zählern wie der Task-Manager, und welches Programm zu viel verbraucht.',
      m6h: 'Windows-ISO', m6p: 'Erstellt aus der offiziellen eine saubere ISO: lokales Konto, ohne Werbung, ohne TPM-Prüfung und ohne automatisches BitLocker. Und schreibt sie auf einen USB-Stick.',
      m7h: 'BIOS', m7p: 'Liest dein Mainboard aus und sagt dir, was du aktivieren solltest, etwa EXPO oder Resizable BAR. Es schreibt nie ins BIOS.',
      m8h: 'Apps und Speicher', m8p: 'Entfernt überflüssige Windows-Apps und löscht alte temporäre Dateien. Was gerade benutzt wird, bleibt.',
      shotsH: 'Screenshots von Vigia',
      shot1Alt: 'Vigia-Bildschirm Einfacher Modus: Ja-Nein-Fragen zu Spielen, Drucker, Xbox und Suche.', shot1: 'Einfacher Modus: Du antwortest, Vigia erledigt den Rest.',
      shot2Alt: 'Vigia-Bildschirm Monitor: CPU, GPU und Speicher mit Temperatur, Last und Takt, dazu ein Ein-Minuten-Diagramm.', shot2: 'Monitor: was der Task-Manager misst, plus Temperaturen.',
      copiesH: 'Jede Änderung hinterlässt eine Sicherung',
      c1h: 'Sichert den alten Zustand', c1p: 'Registry, Dienste, Autostart oder Auflösung. Klappt die Sicherung nicht, ändert es nichts.',
      c2h: 'Ändert nur, was du anhakst', c2p: 'Einstellungen mit mittlerem oder hohem Risiko werden vorher in einer virtuellen Maschine mit frischem Windows getestet.',
      c3h: 'Mit einem Klick zurück', c3p: 'Über Sicherungen oder das Symbol neben der Uhr. „Wie vorher“ stellt alles wieder her.',
      costH: 'Minimiert kaum vorhanden', costP: 'Ein Optimierer sollte nicht selbst die Leistung fressen. Minimiert liest es keine Sensoren mehr, zeichnet nichts und gibt seinen Speicher an Windows zurück.',
      benchCap: 'Verbrauch von Vigia', benchCpu: 'CPU (ein Kern)', benchOpen: 'Geöffnet', benchMin: 'Minimiert', bOpenCpu: '6,7 %', bMinCpu: '0,1 %',
      pfVtB: 'Der Installer nutzt kein PowerShell und keine versteckten Befehlsfenster mehr: Er legt die Verknüpfungen auf dem Desktop und im Startmenü mit der dafür gedachten Windows-Funktion an.', ssLbl: 'Schritt für Schritt zeigen, wie es aufgeht', navSafe: 'Sicherheit', t4: '0 von 71 Virenscannern schlagen an', sfH: 'Windows zeigt eventuell eine blaue Warnung', sfP: 'Windows zeigt sie bei Programmen, die es noch nicht kennt. Vigia hat noch kein kostenpflichtiges Herausgeberzertifikat, deshalb erscheint die Warnung. Sie sagt nicht, dass ein Virus drin ist, sondern dass Windows den Herausgeber nicht kennt. Unten kannst du prüfen, dass die Datei die von uns veröffentlichte ist und dass sie sauber ist.', ssT: 'Der Computer wurde durch Windows geschützt', ssP: 'Von Microsoft Defender SmartScreen wurde der Start einer unbekannten App verhindert. Die Ausführung dieser App stellt eventuell ein Risiko für den PC dar.', ssMore: 'Weitere Informationen', ssNo: 'Nicht ausführen', ssApp: 'App:', ssPub: 'Herausgeber:', ssUnk: 'Unbekannter Herausgeber', ssRun: 'Trotzdem ausführen', sf1: 'Klicke auf <b>„Weitere Informationen“</b>, den Link unter dem Text.', sf2: 'Prüfe, dass dort <b>Vigia-Setup.exe</b> steht, und klicke auf <b>„Trotzdem ausführen“</b>.', pfH: 'So siehst du, dass es sauber ist', pfVtK: 'Prüfung bei VirusTotal', pfVtP: 'von 71 Virenscannern stufen es als gefährlich ein. Geprüft haben es unter anderem Microsoft Defender, Kaspersky, ESET und Bitdefender.', pfVtNew: 'Der Installer dieser Version ist neu: Sieh dir seine Prüfung bei VirusTotal an.', pfVtA: 'Ganzen Bericht ansehen', pfVtD: 'Geprüft am 1. November 2026', pfHK: 'Fingerabdruck des Installers (SHA-256)', pfCp: 'Kopieren', pfCpOk: 'Kopiert', pfHP: 'Es ist derselbe, den GitHub neben der Datei zeigt. Für den deines Downloads öffne PowerShell und füge ein:', pfHE: 'Wenn beide gleich sind, hast du genau die Datei, die wir veröffentlicht haben.', pfSK: 'Und im Inneren', pfS1: 'Vor der Installation prüft es, ob das Paket die digitale Signatur von Vigia trägt (etwas anderes als das Windows-Zertifikat). Hat jemand es verändert, wird nichts installiert.', pfS2: 'Jede Version wird auf GitHub mit ihren Notizen und der Liste der Prüfsummen (SHA256SUMS.txt) veröffentlicht.', pfS3: 'Es schaltet weder Defender noch SmartScreen ab und bittet dich auch nicht darum.',
      supH: 'Wirklich kostenlos', supP: 'Keine E-Mail, keine Registrierung und keine Bezahlversion, die das Beste zurückhält. Wenn dir Vigia geholfen hat, kannst du so helfen:',
      a5h: 'Über PayPal spenden', a5p: 'Mit Karte oder PayPal-Konto.', a2h: 'Teilen', a2p: 'Schick den Link an einen Freund.',
      a3h: 'Sag uns, was nicht geht', a3p: 'Erstelle eine Meldung auf GitHub.', a4h: 'Sag uns, was besser sein könnte', a4p: 'Ideen kommen auch auf GitHub.',
      endH: 'Probier es auf deinem PC', smartH: 'Falls Windows warnt',
      smart: 'Das Installationsprogramm hat noch keine Herausgebersignatur, daher zeigt Windows eventuell „Der Computer wurde durch Windows geschützt“. Klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“. Das Installationsprogramm prüft die Signatur von Vigia vor der Installation.',
      fRel: 'Alle Versionen', fLic: 'GPL-3.0-Lizenz', fPriv: 'Datenschutz', fLegal: 'Rechtliches',
      fTag: 'Optimiere deinen PC wirklich. Nichts hinter deinem Rücken.', fOpen: ', mit offenem Quellcode',
      fcProd: 'Programm', fInst: 'Installieren', fLast: 'Neueste Version', fWhat: 'Was es an deinem PC ändert',
      fcLearn: 'Mehr erfahren', fSafe: 'Ist es sicher?', fBack: 'Sicherungen',
      fcComm: 'Leute', fBug: 'Fehler melden', fIdea: 'Etwas wünschen', fDon: 'Projekt unterstützen',
      shareOk: 'Link kopiert. Füg ihn ein, wo du willst.', shareText: 'Vigia: optimiert den PC fürs Spielen und sichert alles. Kostenlos, ohne Konto.',
      bRam: 'Speicher', bRamA: '52 % belegt', bRamB: '16 % belegt', bStart: 'Autostart', bStartA: '9 Programme', bStartB: 'nur Vigia',
      bTw: 'Windows-Einstellungen', bTwA: 'Werkszustand', bTwB: 'fürs Spielen', bUs: 'Vigia im Leerlauf', bUsV: '0,1 % CPU', bCopy: 'Sicherung gespeichert',
    },
  };
  const LANGS = ['es', 'en', 'pt', 'fr', 'de'];

  // el español se lee del propio HTML para poder volver a él
  const ES = { ...ES_EXTRA };
  $$('[data-i]').forEach((e) => { ES[e.dataset.i] ??= e.innerHTML; });
  $$('[data-i-alt]').forEach((e) => { ES[e.dataset.iAlt] ??= e.alt; });
  $$('[data-i-aria]').forEach((e) => { ES[e.dataset.iAria] ??= e.getAttribute('aria-label'); });

  function pickLang() {
    try { const s = localStorage.getItem('vigia-lang'); if (LANGS.includes(s)) return s; } catch { /* modo privado */ }
    for (const l of navigator.languages || [navigator.language || 'es']) {
      const p = String(l).slice(0, 2).toLowerCase();
      if (LANGS.includes(p)) return p;
    }
    return 'en';
  }
  let lang = pickLang();
  const t = (k) => (lang === 'es' ? ES : T[lang])[k] ?? ES[k] ?? '';

  function apply() {
    document.documentElement.lang = lang;
    $$('[data-i]').forEach((e) => { e.innerHTML = t(e.dataset.i); });
    $$('[data-i-alt]').forEach((e) => { e.alt = t(e.dataset.iAlt); });
    $$('img[data-shot]').forEach((e) => { const s = `img/${e.dataset.shot}-${lang}.webp`; if (!e.src.endsWith(s)) e.src = s; });   // capturas de la app en el idioma de la página
    $$('[data-i-aria]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.iAria)));
    document.title = t('title');
    $('meta[name="description"]').content = t('desc');
    $('#lang').value = lang;
    drawBoard();
    drawMeasured();
  }
  $('#lang').addEventListener('change', (e) => {
    lang = e.target.value;
    try { localStorage.setItem('vigia-lang', lang); } catch { /* sin almacenamiento */ }
    apply();
  });

  // ------------------------------------------------------------------ tablero isométrico
  // El PC visto desde arriba con el cubo de Vigia. Un bloque que se optimiza sube, se enciende en ámbar
  // y deja abajo su copia punteada; luego vuelve. Solo transform y opacidad: no cuesta nada al navegador.
  const NS = 'http://www.w3.org/2000/svg';
  const A = 44, U = 30, X0 = 400, Y0 = 172, LIFT = 52; // medio ancho de celda, alto por piso, origen, subida
  const P = (i, j) => [X0 + (i - j) * A, Y0 + (i + j) * A / 2];
  const r1 = (n) => Math.round(n * 10) / 10;
  const pts = (a) => a.map((p) => p.map(r1).join(',')).join(' ');
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  // Tablero 5×5. Los cuatro bloques con nombre están en las esquinas y su etiqueta sale hacia afuera,
  // así ninguna línea cruza otro bloque. [i, j, pisos, etiqueta, retraso]
  const BLOCKS = [
    [0, 0, 3, 'us'], [0, 4, 2, 'ram', 0], [4, 0, 1, 'start', 3.6], [4, 4, 2, 'tw', 7.2],
    [1, 0, 1], [2, 0, 2], [0, 1, 2], [1, 1, 1], [3, 1, 2], [2, 2, 2], [0, 2, 1], [4, 2, 1],
    [1, 3, 1], [3, 3, 1], [2, 4, 1], [4, 3, 2], [3, 4, 1],
  ];
  const LABELS = {
    us:    { side: 'up', name: 'bUs', v: 'bUsV' },
    ram:   { side: 'left', name: 'bRam', a: 'bRamA', b: 'bRamB' },
    start: { side: 'right', name: 'bStart', a: 'bStartA', b: 'bStartB' },
    tw:    { side: 'down', name: 'bTw', a: 'bTwA', b: 'bTwB', copy: 'bCopy' },
  };

  function corners(i, j, h) {
    const [cx, cy] = P(i, j), H = h * U;
    return {
      T: [cx, cy - H], R: [cx + A, cy + A / 2 - H], B: [cx, cy + A - H], L: [cx - A, cy + A / 2 - H],
      gB: [cx, cy + A], gR: [cx + A, cy + A / 2], gL: [cx - A, cy + A / 2],
    };
  }
  const outline = (c) => `M${pts([c.T, c.R, c.B, c.L])}Z M${pts([c.L, c.gL, c.gB, c.gR, c.R])} M${pts([c.B, c.gB])}`;
  function cube(g, c) {
    el('polygon', { class: 'face-l', points: pts([c.L, c.B, c.gB, c.gL]) }, g);
    el('polygon', { class: 'face-r', points: pts([c.B, c.R, c.gR, c.gB]) }, g);
    el('polygon', { class: 'top-f', points: pts([c.T, c.R, c.B, c.L]) }, g);
    el('path', { class: 'edge', d: outline(c) }, g);
  }

  const board = $('#board');
  const small = matchMedia('(max-width: 600px)');
  function drawBoard() {
    if (!board) return;
    board.textContent = '';
    // en pantallas chicas solo los bloques, sin etiquetas (el texto de arriba ya lo cuenta)
    board.setAttribute('viewBox', small.matches ? '170 40 460 330' : '-20 0 840 500');
    const defs = el('defs', {}, board);
    const rg = el('radialGradient', { id: 'pool' }, defs);
    el('stop', { offset: '0', 'stop-color': '#e9b45a', 'stop-opacity': '.34' }, rg);
    el('stop', { offset: '1', 'stop-color': '#e9b45a', 'stop-opacity': '0' }, rg);
    const fade = el('radialGradient', { id: 'fade', gradientUnits: 'userSpaceOnUse', cx: X0, cy: Y0 + 110, r: 430 }, defs);
    el('stop', { offset: '0', 'stop-color': '#fff' }, fade);
    el('stop', { offset: '.55', 'stop-color': '#fff', 'stop-opacity': '.7' }, fade);
    el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }, fade);
    const mk = el('mask', { id: 'gridmask', maskUnits: 'userSpaceOnUse', x: -600, y: -400, width: 2000, height: 1300 }, defs);
    el('rect', { x: -600, y: -400, width: 2000, height: 1300, fill: 'url(#fade)' }, mk);

    // retícula del suelo, alineada con las celdas
    const grid = el('g', { class: 'grid', mask: 'url(#gridmask)' }, board);
    const N = 12;
    for (let k = -N; k <= N + 1; k++) {
      const a1 = P(k, -N), a2 = P(k, N + 1), b1 = P(-N, k), b2 = P(N + 1, k);
      el('line', { x1: r1(a1[0] - A), y1: r1(a1[1] + A / 2), x2: r1(a2[0] - A), y2: r1(a2[1] + A / 2) }, grid);
      el('line', { x1: r1(b1[0] + A), y1: r1(b1[1] + A / 2), x2: r1(b2[0] + A), y2: r1(b2[1] + A / 2) }, grid);
    }

    const labels = el('g', { class: 'labels' });
    [...BLOCKS].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]).forEach(([i, j, h, tag, delay]) => {
      const anim = tag && tag !== 'us';
      const style = anim ? `--l:${LIFT};--delay:${delay}s` : '';
      const c = corners(i, j, h);
      if (anim) {
        const gg = el('g', { style, class: 'on-g' }, board);
        el('ellipse', { class: 'pool', cx: c.gB[0], cy: c.gB[1] - A / 2, rx: A * 1.6, ry: A * .8 }, gg);
        el('path', { class: 'ghost', d: outline(c) }, gg);
      }
      cube(el('g', { class: (anim ? 'blk on' : '') + (tag === 'us' ? ' us' : ''), style }, board), c);
      if (!tag) return;

      const L = LABELS[tag];
      const lg = el('g', { class: anim ? 'blk lbl on' : 'lbl', style }, labels);
      let from, to, tx, ty, anchor, step = 21;
      if (L.side === 'left') { from = c.L; to = [from[0] - 26, from[1]]; tx = to[0] - 8; ty = to[1] - 5; anchor = 'end'; }
      if (L.side === 'right') { from = c.R; to = [from[0] + 26, from[1]]; tx = to[0] + 8; ty = to[1] - 5; anchor = 'start'; }
      if (L.side === 'up') { from = c.T; to = [from[0], from[1] - 30]; tx = to[0]; ty = to[1] - 30; anchor = 'middle'; }
      if (L.side === 'down') { from = c.gB; to = [from[0], from[1] + 26]; tx = to[0]; ty = to[1] + 19; anchor = 'middle'; }
      el('path', { class: 'lead', d: `M${pts([from, to])}` }, lg);
      el('circle', { class: 'dot', cx: r1(from[0]), cy: r1(from[1]), r: 2.6 }, lg);
      const txt = (cls, y, key) => { el('text', { class: cls, x: r1(tx), y: r1(y), 'text-anchor': anchor }, lg).textContent = t(key); };
      txt('ln', ty, L.name);
      if (L.v) txt('lv now', ty + step, L.v);
      else { txt('lv before m', ty + step, L.a); txt('lv after m', ty + step, L.b); }
      if (L.copy) txt('lc after m', ty + step * 2 - 2, L.copy);
    });
    if (!small.matches) board.appendChild(labels);
  }
  small.addEventListener?.('change', drawBoard);

  // pausa la animación cuando la portada no se ve (pestaña oculta o al bajar)
  if (board && 'IntersectionObserver' in window) {
    let seen = true;
    const sync = () => board.classList.toggle('still', !seen || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(board);
    document.addEventListener('visibilitychange', sync);
  }

  // ------------------------------------------------------------------ medido, no prometido
  // Lee bench.json (al lado de esta página). Solo mediciones reales hechas con Vigia; si no hay, lo dice.
  // La referencia (ref: true) va abajo y sin porcentaje; las demás se comparan con ella.
  const M = {"es": {"mH": "Medido, no prometido", "mTabs": "Qué comparar", "mLat": "Latencia", "mP": "Vigia mide antes y después en tu propio PC: los FPS de una partida y cuánto tardan los drivers en microsegundos. Aquí solo publicamos mediciones hechas con Vigia en un equipo real, con su versión, fecha y duración.", "mAvg": "FPS medios", "m1": "1 % bajos", "m01": "0,1 % bajos", "mTAvg": "Media total", "mTMax": "Máximo total", "mFx": [["FPS medios:", "los FPS en los que pasas la mayor parte de la partida."], ["1 % bajos:", "la media del 1 % de fotogramas más lentos. Más alto suele ser más fluido y con menos bajones cuando hay mucha acción."], ["0,1 % bajos:", "lo mismo con el 0,1 % más lento. Más alto es menos tirones fuertes."]], "mLx": [["", "Es el tiempo que los drivers ocupan el procesador en cada DPC e interrupción, en microsegundos (µs), no en milisegundos."], ["Media total más baja:", "menos retraso de drivers y el juego responde antes."], ["Máximo total más bajo:", "menos picos bruscos cuando el PC tiene carga."]], "mEmpty": "Todavía no hay mediciones publicadas.", "mEmptyHow": "Las pondremos aquí cuando estén hechas con Vigia en un PC real. Mientras tanto, mídelo en el tuyo: Juegos › Antes y después.", "mRef": "Referencia", "mSrc": "Medido con Vigia {v} en {pc} · {s} s por medición. Cambia de un PC a otro y según lo que esté abierto."}, "en": {"mH": "Measured, not promised", "mTabs": "What to compare", "mLat": "Latency", "mP": "Vigia measures before and after on your own PC: the FPS of a match and how long drivers take, in microseconds. We only publish measurements taken with Vigia on a real machine, with its version, date and duration.", "mAvg": "Average FPS", "m1": "1% lows", "m01": "0.1% lows", "mTAvg": "Total avg", "mTMax": "Total max", "mFx": [["Average FPS:", "the frame rate you spend most of the match at."], ["1% lows:", "the average of the slowest 1% of frames. Higher usually means smoother play and fewer dips when fights get busy."], ["0.1% lows:", "the same for the slowest 0.1%. Higher means fewer hard stutters."]], "mLx": [["", "It is the time drivers keep the processor busy in each DPC and interrupt, in microseconds (µs), not milliseconds."], ["Lower total avg:", "less driver delay, so the game responds sooner."], ["Lower total max:", "fewer sharp spikes when the PC is under load."]], "mEmpty": "No measurements published yet.", "mEmptyHow": "They will go here once they are taken with Vigia on a real PC. Meanwhile, measure yours: Games › Before and after.", "mRef": "Baseline", "mSrc": "Measured with Vigia {v} on {pc} · {s} s per run. Results vary between PCs and with what is open."}, "pt": {"mH": "Medido, não prometido", "mTabs": "O que comparar", "mLat": "Latência", "mP": "O Vigia mede antes e depois no seu próprio PC: os FPS de uma partida e quanto os drivers demoram, em microssegundos. Aqui só publicamos medições feitas com o Vigia num computador real, com versão, data e duração.", "mAvg": "FPS médios", "m1": "1 % mais baixos", "m01": "0,1 % mais baixos", "mTAvg": "Média total", "mTMax": "Máximo total", "mFx": [["FPS médios:", "os FPS em que você passa a maior parte da partida."], ["1 % mais baixos:", "a média do 1 % de quadros mais lentos. Mais alto costuma ser mais fluido e com menos quedas quando a ação aperta."], ["0,1 % mais baixos:", "o mesmo com o 0,1 % mais lento. Mais alto é menos travadas fortes."]], "mLx": [["", "É o tempo que os drivers ocupam o processador em cada DPC e interrupção, em microssegundos (µs), não em milissegundos."], ["Média total mais baixa:", "menos atraso dos drivers e o jogo responde antes."], ["Máximo total mais baixo:", "menos picos bruscos quando o PC está com carga."]], "mEmpty": "Ainda não há medições publicadas.", "mEmptyHow": "Vamos colocá-las aqui quando forem feitas com o Vigia num PC real. Enquanto isso, meça no seu: Jogos › Antes e depois.", "mRef": "Referência", "mSrc": "Medido com o Vigia {v} em {pc} · {s} s por medição. Muda de um PC para outro e conforme o que estiver aberto."}, "fr": {"mH": "Mesuré, pas promis", "mTabs": "Que comparer", "mLat": "Latence", "mP": "Vigia mesure avant et après sur votre propre PC : les FPS d’une partie et le temps que prennent les pilotes, en microsecondes. Nous ne publions ici que des mesures faites avec Vigia sur une vraie machine, avec version, date et durée.", "mAvg": "FPS moyens", "m1": "1 % les plus bas", "m01": "0,1 % les plus bas", "mTAvg": "Moyenne totale", "mTMax": "Maximum total", "mFx": [["FPS moyens :", "les FPS auxquels vous passez l’essentiel de la partie."], ["1 % les plus bas :", "la moyenne du 1 % d’images les plus lentes. Plus haut, c’est en général plus fluide, avec moins de chutes quand ça chauffe."], ["0,1 % les plus bas :", "pareil pour le 0,1 % le plus lent. Plus haut, c’est moins de gros saccades."]], "mLx": [["", "C’est le temps pendant lequel les pilotes occupent le processeur à chaque DPC et interruption, en microsecondes (µs), pas en millisecondes."], ["Moyenne totale plus basse :", "moins de retard des pilotes, le jeu répond plus vite."], ["Maximum total plus bas :", "moins de pics brusques quand le PC est chargé."]], "mEmpty": "Aucune mesure publiée pour l’instant.", "mEmptyHow": "Elles arriveront ici une fois faites avec Vigia sur un vrai PC. En attendant, mesurez le vôtre : Jeux › Avant et après.", "mRef": "Référence", "mSrc": "Mesuré avec Vigia {v} sur {pc} · {s} s par mesure. Varie d’un PC à l’autre et selon ce qui est ouvert."}, "de": {"mH": "Gemessen, nicht versprochen", "mTabs": "Was vergleichen", "mLat": "Latenz", "mP": "Vigia misst vorher und nachher auf deinem eigenen PC: die FPS einer Runde und wie lange Treiber brauchen, in Mikrosekunden. Hier veröffentlichen wir nur Messungen, die mit Vigia auf einem echten Rechner gemacht wurden, mit Version, Datum und Dauer.", "mAvg": "Durchschnitts-FPS", "m1": "1 % Tiefs", "m01": "0,1 % Tiefs", "mTAvg": "Gesamt Ø", "mTMax": "Gesamt max.", "mFx": [["Durchschnitts-FPS:", "die Bildrate, bei der du die meiste Zeit der Runde bist."], ["1 % Tiefs:", "der Schnitt der langsamsten 1 % der Bilder. Höher heißt meist flüssiger und weniger Einbrüche, wenn viel los ist."], ["0,1 % Tiefs:", "dasselbe für die langsamsten 0,1 %. Höher heißt weniger harte Ruckler."]], "mLx": [["", "Das ist die Zeit, in der Treiber den Prozessor bei jedem DPC und Interrupt belegen, in Mikrosekunden (µs), nicht Millisekunden."], ["Niedrigeres Gesamt Ø:", "weniger Treiberverzögerung, das Spiel reagiert früher."], ["Niedrigeres Gesamt max.:", "weniger harte Spitzen unter Last."]], "mEmpty": "Noch keine Messungen veröffentlicht.", "mEmptyHow": "Sie kommen hierher, sobald sie mit Vigia auf einem echten PC gemacht sind. Bis dahin miss deinen eigenen: Spiele › Vorher und nachher.", "mRef": "Referenz", "mSrc": "Gemessen mit Vigia {v} auf {pc} · {s} s pro Messung. Ändert sich von PC zu PC und je nachdem, was offen ist."}};
  const tm = (k) => (M[lang] || M.es)[k] ?? M.es[k];
  for (const l of ['en', 'pt', 'fr', 'de']) for (const k of ['mH', 'mP', 'mTabs', 'mLat']) T[l][k] = M[l][k];   // los textos fijos del HTML
  let measTab = 'fps', measData = null;
  const H = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const loc = () => ({ es: 'es-ES', en: 'en-US', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE' }[lang]);
  const num = (n, d) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
  const day = (s) => new Date(s).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' });
  function drawMeasured() {
    const box = $('#meas-chart'); if (!box) return;
    $$('#measured .seg button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === measTab));
    const fps = measTab === 'fps';
    const keys = fps ? ['mAvg', 'm1', 'm01'] : ['mTAvg', 'mTMax'];
    $('#meas-legend').replaceChildren(...keys.map((k, i) => { const li = H('li'); li.append(H('i', `mk${i}`), document.createTextNode(tm(k))); return li; }));
    $('#meas-explain').replaceChildren(...tm(fps ? 'mFx' : 'mLx').map(([b, x]) => { const p = H('p'); if (b) p.append(H('b', null, b), document.createTextNode(' ')); p.append(document.createTextNode(x)); return p; }));
    const runs = ((measData && measData[fps ? 'fps' : 'latency']) || []).filter((r) => r && r.at && r.version);
    const ref = runs.find((r) => r.ref) || runs[0];
    $('#meas-src').textContent = '';
    if (!ref) { const p = H('p', 'meas-empty', tm('mEmpty')); p.append(H('span', null, tm('mEmptyHow'))); box.replaceChildren(p); return; }
    const vals = (r) => (fps ? [r.avg, r.low1, r.low01] : [r.avgUs, r.maxUs]).map((v) => (typeof v === 'number' && v > 0 ? v : null));
    const groups = [...runs.filter((r) => r !== ref).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 3), ref];
    const max = Math.max(...groups.flatMap(vals).filter((v) => v != null));
    const rv = vals(ref);
    box.replaceChildren(...groups.map((r) => {
      const g = H('div', 'meas-group'), lab = H('div', 'meas-glabel');
      const name = [r.label, r.game, day(r.at)].filter(Boolean).join(' · ');
      if (r === ref) lab.append(H('b', null, tm('mRef')), document.createTextNode(` · ${name}`)); else lab.textContent = name;
      g.append(lab);
      vals(r).forEach((v, i) => {
        if (v == null) return;
        const row = H('div', 'meas-row'), tr = H('div', 'meas-track'), f = H('div', `meas-fill mk${i}`);
        f.style.width = `${Math.max(0.5, (v / max) * 100)}%`; tr.append(f);
        const val = H('span', 'meas-val', fps ? `${num(v, 1)} FPS` : `${num(v, v >= 100 ? 1 : 3)} µs`);
        if (r !== ref && rv[i]) {
          const pct = Math.round((v / rv[i] - 1) * 100), good = fps ? pct > 0 : pct < 0;
          val.append(document.createTextNode(' '), H('span', pct === 0 ? '' : good ? 'better' : 'worse', `(${pct > 0 ? '+' : pct < 0 ? '\u2212' : '\u00b1'}${Math.abs(pct)} %)`));
        }
        row.append(tr, val); g.append(row);
      });
      return g;
    }));
    $('#meas-src').textContent = tm('mSrc').replace('{v}', ref.version).replace('{pc}', ref.pc || '?').replace('{s}', ref.seconds || '?');
  }
  $$('#measured .seg button').forEach((b) => b.addEventListener('click', () => { measTab = b.dataset.tab; drawMeasured(); }));
  fetch('bench.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => { measData = j; drawMeasured(); }).catch(() => drawMeasured());

  // ------------------------------------------------------------------ cabecera, versión y compartir
  const top = $('.top');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // la versión publicada más reciente; si GitHub no responde, queda la escrita
  const SETUP_SHA = '8df877c8039580ed8f2f91d456bf4e0ffe0d8e884988d874e3522e0f855e8f8e';   // Vigia-Setup.exe 0.21.5 analizado en VirusTotal el 2026-11-01: 0 de 71
  fetch('https://api.github.com/repos/JcperezDev/vigia/releases/latest')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j) return;
      if (/^v\d+\.\d+\.\d+$/.test(j.tag_name)) $$('[data-ver]').forEach((e) => { e.textContent = j.tag_name; });
      // La huella sale de GitHub (el «digest» del archivo publicado). Si el instalador ya no es el que analizamos,
      // se cambia la huella y el enlace de VirusTotal, y se esconde el «0/71»: esa cifra solo vale para ese archivo.
      const a = (j.assets || []).find((x) => x.name === 'Vigia-Setup.exe');
      const m = a && /^sha256:([0-9a-f]{64})$/.exec(a.digest || '');
      if (m && m[1] !== SETUP_SHA) {
        $$('#setup-hash span').forEach((e, i) => { e.textContent = m[1].slice(i * 32, i * 32 + 32); });
        $('#vt-link').href = 'https://www.virustotal.com/gui/file/' + m[1];
        document.documentElement.classList.add('vt-stale');
      }
    })
    .catch(() => {});

  $$('.cp').forEach((b) => b.addEventListener('click', async () => {
    const txt = $('#' + b.dataset.copy).textContent;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch { /* sin permiso: se copia con la selección */ }
    if (!ok) {
      const r = document.createRange(); r.selectNodeContents($('#' + b.dataset.copy)); getSelection().removeAllRanges(); getSelection().addRange(r);
      try { ok = document.execCommand('copy'); } catch { /* queda seleccionado para copiar a mano */ }
      if (!ok) return;
    }
    b.textContent = t(b.dataset.ok || 'pfCpOk'); b.classList.add('ok');   // «Copiada» la huella, «Copiado» el comando
    setTimeout(() => { b.textContent = t('pfCp'); b.classList.remove('ok'); }, 2200);
  }));

  $('#share').addEventListener('click', async () => {
    const msg = $('#share-msg'), li = $('#share').parentElement;
    if (navigator.share) {
      try { await navigator.share({ title: 'Vigia', text: t('shareText'), url: URL_SITE }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(URL_SITE); msg.textContent = t('shareOk'); li.classList.add('ok'); }
    catch { msg.textContent = URL_SITE; }
    setTimeout(() => { msg.textContent = t('a2p'); li.classList.remove('ok'); }, 4000);
  });

  // Aviso al descargar: unos segundos, en el idioma de la página. Los nombres de los botones son los que Windows enseña en ese idioma.
  const DL = {
    es: ['Descarga iniciada', 'Si Windows muestra un aviso azul, pulsa «Más información» y luego «Ejecutar de todas formas». Pasa con las apps nuevas que aún no conoce.', 'Cerrar', 'Cómo comprobar que está limpio'],
    en: ['Download started', 'If Windows shows a blue warning, click “More info” and then “Run anyway”. It happens with new apps it doesn’t know yet.', 'Close', 'How to check it’s clean'],
    pt: ['Download iniciado', 'Se o Windows mostrar um aviso azul, clique em “Mais informações” e depois em “Executar assim mesmo”. Acontece com apps novos que ele ainda não conhece.', 'Fechar', 'Como conferir que está limpo'],
    fr: ['Téléchargement lancé', 'Si Windows affiche un avertissement bleu, cliquez sur « Informations complémentaires » puis sur « Exécuter quand même ». Ça arrive avec les nouvelles apps qu’il ne connaît pas encore.', 'Fermer', 'Comment vérifier qu’il est sain'],
    de: ['Download gestartet', 'Wenn Windows eine blaue Warnung zeigt, klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“. Das passiert bei neuen Apps, die Windows noch nicht kennt.', 'Schließen', 'So prüfst du, dass es sauber ist'],
  };
  let dlTimer = 0;
  const dlToast = () => {
    const [h, p, x, more] = DL[lang] || DL.es;
    let box = $('#dl-toast');
    if (!box) {
      box = document.createElement('div'); box.id = 'dl-toast'; box.className = 'dl-toast'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
      box.innerHTML = '<span class="dl-ico" aria-hidden="true">i</span><div><b></b><p></p><a class="dl-more" href="#seguro"></a></div><button type="button" class="dl-x">×</button><i class="dl-bar" aria-hidden="true"></i>';
      box.querySelector('.dl-x').addEventListener('click', () => { box.classList.remove('on'); clearTimeout(dlTimer); });
      document.body.append(box);
    }
    box.querySelector('.dl-more').onclick = () => { $('#ss-pasos').open = true; };
    box.querySelector('b').textContent = h; box.querySelector('p').textContent = p; box.querySelector('.dl-more').textContent = more;
    box.querySelector('.dl-x').setAttribute('aria-label', x);
    box.classList.remove('on'); void box.offsetWidth; box.classList.add('on');   // reinicia la barra si se pulsa otra vez
    clearTimeout(dlTimer); dlTimer = setTimeout(() => box.classList.remove('on'), 9000);
  };
  document.addEventListener('click', (e) => { if (e.target.closest('a[href$="/Vigia-Setup.exe"]')) dlToast(); });

  apply();
  document.documentElement.classList.add('ready');
})();
