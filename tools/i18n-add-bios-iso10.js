// BIOS («Iniciar», «Escaneando hardware…», la pregunta) e ISO de Windows 10 / cuenta local con nombre. Uso: node tools/i18n-add-bios-iso10.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Versión de Windows": [
  "Windows version",
  "Versão do Windows",
  "Version de Windows",
  "Windows-Version"
 ],
 "Windows 10 ya no recibe parches de seguridad de Microsoft. Úsalo solo si el PC no puede con Windows 11.": [
  "Windows 10 no longer gets security patches from Microsoft. Use it only if the PC can't run Windows 11.",
  "O Windows 10 não recebe mais correções de segurança da Microsoft. Use só se o PC não roda o Windows 11.",
  "Windows 10 ne reçoit plus de correctifs de sécurité de Microsoft. Utilisez-le seulement si le PC ne peut pas faire tourner Windows 11.",
  "Windows 10 bekommt keine Sicherheitsupdates von Microsoft mehr. Nur verwenden, wenn der PC Windows 11 nicht schafft."
 ],
 "Windows {0} oficial": [
  "Official Windows {0}",
  "Windows {0} oficial",
  "Windows {0} officiel",
  "Offizielles Windows {0}"
 ],
 "Windows {0} sin relleno": [
  "Windows {0} without the extras",
  "Windows {0} sem tralha",
  "Windows {0} sans superflu",
  "Windows {0} ohne Ballast"
 ],
 "Sin soporte de Microsoft": [
  "No Microsoft support",
  "Sem suporte da Microsoft",
  "Sans support Microsoft",
  "Kein Microsoft-Support"
 ],
 "No pide cuenta de Microsoft al instalar.": [
  "No Microsoft account asked during setup.",
  "Não pede conta Microsoft na instalação.",
  "Aucun compte Microsoft demandé à l'installation.",
  "Bei der Installation wird kein Microsoft-Konto verlangt."
 ],
 "Tu nombre": [
  "Your name",
  "Seu nome",
  "Votre nom",
  "Dein Name"
 ],
 "Nombre de la cuenta": [
  "Account name",
  "Nome da conta",
  "Nom du compte",
  "Kontoname"
 ],
 "Si lo dejas vacío, Windows te lo pide al instalar.": [
  "Leave it empty and Windows asks for it during setup.",
  "Se deixar vazio, o Windows pede na instalação.",
  "Si vous le laissez vide, Windows le demande à l'installation.",
  "Leer lassen, dann fragt Windows bei der Installation danach."
 ],
 "Se crea sin contraseña; pónsela luego en Configuración › Cuentas.": [
  "It's created with no password; set one later in Settings › Accounts.",
  "É criada sem senha; coloque uma depois em Configurações › Contas.",
  "Il est créé sans mot de passe ; ajoutez-en un ensuite dans Paramètres › Comptes.",
  "Es wird ohne Kennwort angelegt; leg später eins fest unter Einstellungen › Konten."
 ],
 "Hasta 20 letras.": [
  "Up to 20 characters.",
  "Até 20 caracteres.",
  "20 caractères maximum.",
  "Höchstens 20 Zeichen."
 ],
 "Sin comillas ni / \\ [ ] : ; | = , + * ? < > @ %.": [
  "No quotes or / \\ [ ] : ; | = , + * ? < > @ %.",
  "Sem aspas nem / \\ [ ] : ; | = , + * ? < > @ %.",
  "Sans guillemets ni / \\ [ ] : ; | = , + * ? < > @ %.",
  "Ohne Anführungszeichen und / \\ [ ] : ; | = , + * ? < > @ %."
 ],
 "No puede ser solo puntos ni terminar en punto.": [
  "It can't be only dots or end with a dot.",
  "Não pode ser só pontos nem terminar em ponto.",
  "Il ne peut pas être fait que de points ni finir par un point.",
  "Darf nicht nur aus Punkten bestehen oder auf einen Punkt enden."
 ],
 "«{0}» lo usa Windows; elige otro.": [
  "Windows uses “{0}”; pick another.",
  "O Windows usa «{0}»; escolha outro.",
  "Windows utilise « {0} » ; choisissez-en un autre.",
  "„{0}“ verwendet Windows; wähle einen anderen."
 ],
 "Bajando Windows {0} de Microsoft": [
  "Downloading Windows {0} from Microsoft",
  "Baixando o Windows {0} da Microsoft",
  "Téléchargement de Windows {0} depuis Microsoft",
  "Windows {0} wird von Microsoft geladen"
 ],
 "Bajando Windows {0} de Microsoft · {1} %": [
  "Downloading Windows {0} from Microsoft · {1} %",
  "Baixando o Windows {0} da Microsoft · {1} %",
  "Téléchargement de Windows {0} depuis Microsoft · {1} %",
  "Windows {0} wird von Microsoft geladen · {1} %"
 ],
 "El nombre de la cuenta puede tener hasta 20 letras.": [
  "The account name can have up to 20 characters.",
  "O nome da conta pode ter até 20 caracteres.",
  "Le nom du compte peut avoir 20 caractères maximum.",
  "Der Kontoname darf höchstens 20 Zeichen haben."
 ],
 "El nombre de la cuenta no puede llevar comillas ni / \\ [ ] : ; | = , + * ? < > @ %.": [
  "The account name can't contain quotes or / \\ [ ] : ; | = , + * ? < > @ %.",
  "O nome da conta não pode ter aspas nem / \\ [ ] : ; | = , + * ? < > @ %.",
  "Le nom du compte ne peut pas contenir de guillemets ni / \\ [ ] : ; | = , + * ? < > @ %.",
  "Der Kontoname darf keine Anführungszeichen und kein / \\ [ ] : ; | = , + * ? < > @ % enthalten."
 ],
 "El nombre de la cuenta no puede ser solo puntos ni terminar en punto.": [
  "The account name can't be only dots or end with a dot.",
  "O nome da conta não pode ser só pontos nem terminar em ponto.",
  "Le nom du compte ne peut pas être fait que de points ni finir par un point.",
  "Der Kontoname darf nicht nur aus Punkten bestehen oder auf einen Punkt enden."
 ],
 "El nombre de la cuenta tiene caracteres raros.": [
  "The account name has odd characters.",
  "O nome da conta tem caracteres estranhos.",
  "Le nom du compte contient des caractères bizarres.",
  "Der Kontoname enthält seltsame Zeichen."
 ],
 "«{0}» lo usa Windows; elige otro nombre.": [
  "Windows uses “{0}”; pick another name.",
  "O Windows usa «{0}»; escolha outro nome.",
  "Windows utilise « {0} » ; choisissez un autre nom.",
  "„{0}“ verwendet Windows; wähle einen anderen Namen."
 ],
 "Revisar la BIOS": [
  "Check the BIOS",
  "Revisar a BIOS",
  "Vérifier le BIOS",
  "BIOS prüfen"
 ],
 "Vigia lee la placa y la configuración de arranque y te dice qué conviene cambiar y dónde está cada opción. Solo mira: la BIOS la cambias tú.": [
  "Vigia reads the motherboard and boot settings and tells you what's worth changing and where each option is. It only looks: you change the BIOS yourself.",
  "O Vigia lê a placa e a configuração de inicialização e diz o que vale a pena mudar e onde fica cada opção. Só olha: a BIOS quem muda é você.",
  "Vigia lit la carte mère et la configuration de démarrage, et vous dit ce qu'il vaut mieux changer et où se trouve chaque option. Il ne fait que regarder : le BIOS, c'est vous qui le modifiez.",
  "Vigia liest Mainboard und Starteinstellungen und sagt dir, was sich zu ändern lohnt und wo jede Option ist. Es schaut nur: das BIOS änderst du selbst."
 ],
 "Iniciar": [
  "Start",
  "Iniciar",
  "Démarrer",
  "Starten"
 ],
 "¿Quieres configurar la BIOS?": [
  "Want to set up the BIOS?",
  "Quer configurar a BIOS?",
  "Voulez-vous configurer le BIOS ?",
  "Möchtest du das BIOS einstellen?"
 ],
 "Escaneando hardware…": [
  "Scanning hardware…",
  "Escaneando o hardware…",
  "Analyse du matériel…",
  "Hardware wird gescannt…"
 ],
 "Hay 1 cosa que se cambia en la BIOS; abajo tienes dónde está.": [
  "There's 1 thing to change in the BIOS; below you'll see where it is.",
  "Há 1 coisa para mudar na BIOS; abaixo você vê onde fica.",
  "Il y a 1 chose à changer dans le BIOS ; vous verrez en dessous où elle se trouve.",
  "Im BIOS ist 1 Sache zu ändern; unten siehst du, wo sie ist."
 ],
 "Hay {0} cosas que se cambian en la BIOS; abajo tienes cada una y dónde está.": [
  "There are {0} things to change in the BIOS; below you'll see each one and where it is.",
  "Há {0} coisas para mudar na BIOS; abaixo você vê cada uma e onde fica.",
  "Il y a {0} choses à changer dans le BIOS ; vous verrez en dessous chacune et où elle se trouve.",
  "Im BIOS sind {0} Dinge zu ändern; unten siehst du jedes und wo es ist."
 ],
 "Vigia no escribe en la BIOS: reinicia el PC directo a ella y ahí lo cambias tú.": [
  "Vigia doesn't write to the BIOS: it restarts the PC straight into it and you change it there.",
  "O Vigia não escreve na BIOS: reinicia o PC direto nela e você muda lá.",
  "Vigia n'écrit pas dans le BIOS : il redémarre le PC directement dedans et vous le modifiez là.",
  "Vigia schreibt nicht ins BIOS: Es startet den PC direkt ins BIOS neu und du änderst es dort."
 ],
 "Entra a la BIOS al encender el PC (suele ser Supr o F2) y cámbialo ahí.": [
  "Enter the BIOS when the PC starts (usually Del or F2) and change it there.",
  "Entre na BIOS ao ligar o PC (geralmente Del ou F2) e mude lá.",
  "Entrez dans le BIOS au démarrage du PC (souvent Suppr ou F2) et modifiez-le là.",
  "Geh beim Einschalten ins BIOS (meist Entf oder F2) und ändere es dort."
 ],
 "Ahora no": [
  "Not now",
  "Agora não",
  "Pas maintenant",
  "Nicht jetzt"
 ],
 "Sí, reiniciar y entrar": [
  "Yes, restart and go in",
  "Sim, reiniciar e entrar",
  "Oui, redémarrer et entrer",
  "Ja, neu starten und hinein"
 ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(f, 'utf8'); const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; n++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: ${n} textos puestos`);
});
