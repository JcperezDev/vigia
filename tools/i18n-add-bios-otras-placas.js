'use strict';
// BIOS en otras placas, Secure Boot/TPM según los juegos del PC y microcódigo de Intel (0.21.20). Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-bios-otras-placas.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const same = s => [s, s, s, s];
const T = {
  "BIOS: Secure Boot y TPM ya no dan por hecho que juegas a Valorant. VigiaPC mira los juegos de tu PC y nombra solo los que los piden (Valorant, League of Legends, Battlefield 6 y Call of Duty); si no tienes ninguno, que estén apagados deja de salir como aviso. También dice cómo se apagan en tu placa y qué pierdes, y si BitLocker está cifrando el disco te dice que no apagues el TPM.": [
    "BIOS: Secure Boot and TPM no longer assume you play Valorant. VigiaPC looks at the games on your PC and names only the ones that require them (Valorant, League of Legends, Battlefield 6 and Call of Duty); if you have none, having them off is no longer shown as a warning. It also says how to turn them off on your motherboard and what you lose, and if BitLocker is encrypting the disk it tells you not to turn off the TPM.",
    "BIOS: Secure Boot e TPM não presumem mais que você joga Valorant. O VigiaPC olha os jogos do seu PC e cita só os que os exigem (Valorant, League of Legends, Battlefield 6 e Call of Duty); se você não tiver nenhum, estarem desligados deixa de aparecer como aviso. Também diz como desligá-los na sua placa e o que você perde, e se o BitLocker estiver criptografando o disco avisa para não desligar o TPM.",
    "BIOS : Secure Boot et le TPM ne supposent plus que vous jouez à Valorant. VigiaPC regarde les jeux de votre PC et ne cite que ceux qui les exigent (Valorant, League of Legends, Battlefield 6 et Call of Duty) ; si vous n’en avez aucun, le fait qu’ils soient désactivés n’apparaît plus comme un avertissement. Il indique aussi comment les désactiver sur votre carte mère et ce que vous perdez, et si BitLocker chiffre le disque il vous dit de ne pas désactiver le TPM.",
    "BIOS: Secure Boot und TPM gehen nicht mehr davon aus, dass du Valorant spielst. VigiaPC schaut sich die Spiele auf deinem PC an und nennt nur die, die sie verlangen (Valorant, League of Legends, Battlefield 6 und Call of Duty); hast du keins davon, erscheint „aus“ nicht mehr als Warnung. Es sagt auch, wie du sie auf deinem Mainboard ausschaltest und was du verlierst, und wenn BitLocker das Laufwerk verschlüsselt, rät es, das TPM nicht auszuschalten."
  ],
  "BIOS: «Dejarla al máximo» trae la ruta de Memory Context Restore en placas ASUS, Gigabyte y ASRock, y los ajustes de memoria propios de cada marca como opcionales (Latency Killer y High-Efficiency Mode en MSI, Low Latency y High Bandwidth en Gigabyte, EXPO Tweaked en ASUS). Son solo guía: VigiaPC no los cambia y cada uno dice su riesgo.": [
    "BIOS: “Max it out” now has the Memory Context Restore path for ASUS, Gigabyte and ASRock motherboards, and each brand’s own memory settings as optional items (Latency Killer and High-Efficiency Mode on MSI, Low Latency and High Bandwidth on Gigabyte, EXPO Tweaked on ASUS). They are guidance only: VigiaPC does not change them and each one states its risk.",
    "BIOS: “Deixar no máximo” traz o caminho do Memory Context Restore em placas ASUS, Gigabyte e ASRock, e os ajustes de memória próprios de cada marca como opcionais (Latency Killer e High-Efficiency Mode na MSI, Low Latency e High Bandwidth na Gigabyte, EXPO Tweaked na ASUS). São só um guia: o VigiaPC não os altera e cada um diz o seu risco.",
    "BIOS : « Tout au maximum » donne le chemin de Memory Context Restore sur les cartes mères ASUS, Gigabyte et ASRock, et les réglages mémoire propres à chaque marque en option (Latency Killer et High-Efficiency Mode chez MSI, Low Latency et High Bandwidth chez Gigabyte, EXPO Tweaked chez ASUS). Ce n’est qu’un guide : VigiaPC ne les modifie pas et chacun indique son risque.",
    "BIOS: „Aufs Maximum“ zeigt den Pfad zu Memory Context Restore auf ASUS-, Gigabyte- und ASRock-Mainboards und die eigenen Speichereinstellungen jeder Marke als optionale Punkte (Latency Killer und High-Efficiency Mode bei MSI, Low Latency und High Bandwidth bei Gigabyte, EXPO Tweaked bei ASUS). Das ist nur eine Anleitung: VigiaPC ändert sie nicht, und jeder Punkt nennt sein Risiko."
  ],
  "BIOS: en los Intel Core de 13.ª y 14.ª generación, VigiaPC avisa si tu BIOS todavía carga un microcódigo anterior al 0x12B, el que arregló los fallos de estabilidad.": [
    "BIOS: on 13th and 14th generation Intel Core processors, VigiaPC warns if your BIOS still loads a microcode older than 0x12B, the one that fixed the stability failures.",
    "BIOS: nos Intel Core de 13.ª e 14.ª geração, o VigiaPC avisa se a sua BIOS ainda carrega um microcódigo anterior ao 0x12B, o que corrigiu as falhas de estabilidade.",
    "BIOS : sur les Intel Core de 13e et 14e génération, VigiaPC prévient si votre BIOS charge encore un microcode antérieur au 0x12B, celui qui a corrigé les problèmes de stabilité.",
    "BIOS: Bei Intel Core der 13. und 14. Generation warnt VigiaPC, wenn dein BIOS noch einen Microcode vor 0x12B lädt – den, der die Stabilitätsfehler behoben hat."
  ],
  "Activado (versión {0}). Lo piden Windows 11 y, en este PC, {1}.": [
    "On (version {0}). Windows 11 requires it and, on this PC, so does: {1}.",
    "Ativado (versão {0}). O Windows 11 exige e, neste PC, também: {1}.",
    "Activé (version {0}). Windows 11 l’exige et, sur ce PC, aussi : {1}.",
    "An (Version {0}). Windows 11 verlangt es und auf diesem PC auch: {1}."
  ],
  "Activado. En este PC lo necesita: {0}.": [
    "On. On this PC it is needed by: {0}.",
    "Ativado. Neste PC é exigido por: {0}.",
    "Activé. Sur ce PC, il est exigé par : {0}.",
    "An. Auf diesem PC braucht es: {0}."
  ],
  "Activado. Lo piden Windows 11 y, en este PC, {0}.": [
    "On. Windows 11 requires it and, on this PC, so does: {0}.",
    "Ativado. O Windows 11 exige e, neste PC, também: {0}.",
    "Activé. Windows 11 l’exige et, sur ce PC, aussi : {0}.",
    "An. Windows 11 verlangt es und auf diesem PC auch: {0}."
  ],
  "Apagado. Sin él no hay Windows 11 oficial ni abre: {0}.": [
    "Off. Without it there is no official Windows 11 and these won’t open: {0}.",
    "Desligado. Sem ele não há Windows 11 oficial nem abre: {0}.",
    "Désactivé. Sans lui, pas de Windows 11 officiel et ceci ne s’ouvre pas : {0}.",
    "Aus. Ohne es gibt es kein offizielles Windows 11 und das hier startet nicht: {0}."
  ],
  "Apagado. Windows 11 lo pide para instalarse y actualizarse. Ninguno de los juegos que VigiaPC encontró en este PC lo necesita.": [
    "Off. Windows 11 requires it to install and update. None of the games VigiaPC found on this PC needs it.",
    "Desligado. O Windows 11 exige para instalar e atualizar. Nenhum dos jogos que o VigiaPC encontrou neste PC precisa dele.",
    "Désactivé. Windows 11 l’exige pour s’installer et se mettre à jour. Aucun des jeux que VigiaPC a trouvés sur ce PC n’en a besoin.",
    "Aus. Windows 11 verlangt es für Installation und Updates. Keines der Spiele, die VigiaPC auf diesem PC gefunden hat, braucht es."
  ],
  "Apagarlo no da FPS y Windows 11 lo pide. Si aun así lo vas a apagar, es este mismo ajuste de la BIOS puesto al revés; antes comprueba que BitLocker no esté cifrando el disco: {0}": [
    "Turning it off gives no FPS and Windows 11 requires it. If you are going to turn it off anyway, it is this same BIOS setting the other way round; first check that BitLocker is not encrypting the disk: {0}",
    "Desligá-lo não dá FPS e o Windows 11 exige. Se mesmo assim for desligar, é este mesmo ajuste da BIOS ao contrário; antes confira que o BitLocker não está criptografando o disco: {0}",
    "Le désactiver ne donne pas de FPS et Windows 11 l’exige. Si vous le désactivez quand même, c’est ce même réglage du BIOS dans l’autre sens ; vérifiez d’abord que BitLocker ne chiffre pas le disque : {0}",
    "Ausschalten bringt keine FPS, und Windows 11 verlangt es. Wenn du es trotzdem ausschaltest, ist es dieselbe BIOS-Einstellung, nur umgekehrt; prüf vorher, dass BitLocker das Laufwerk nicht verschlüsselt: {0}"
  ],
  "Apagarlo no da FPS. Si lo necesitas apagado para arrancar otro sistema, es este mismo ajuste de la BIOS puesto al revés: {0}": [
    "Turning it off gives no FPS. If you need it off to boot another system, it is this same BIOS setting the other way round: {0}",
    "Desligá-lo não dá FPS. Se precisar dele desligado para iniciar outro sistema, é este mesmo ajuste da BIOS ao contrário: {0}",
    "Le désactiver ne donne pas de FPS. Si vous en avez besoin désactivé pour démarrer un autre système, c’est ce même réglage du BIOS dans l’autre sens : {0}",
    "Ausschalten bringt keine FPS. Wenn du es aus brauchst, um ein anderes System zu starten, ist es dieselbe BIOS-Einstellung, nur umgekehrt: {0}"
  ],
  "Aprieta los tiempos de la RAM más allá de su perfil. Puede bajar la latencia de la memoria o dejar la RAM inestable: después pasa una prueba de memoria larga y, si falla, déjalo como estaba.": [
    "It tightens the RAM timings beyond its profile. It can lower memory latency or leave the RAM unstable: afterwards run a long memory test and, if it fails, put it back as it was.",
    "Aperta os tempos da RAM além do perfil. Pode baixar a latência da memória ou deixar a RAM instável: depois rode um teste de memória longo e, se falhar, deixe como estava.",
    "Il resserre les timings de la RAM au-delà de son profil. Cela peut réduire la latence mémoire ou rendre la RAM instable : lancez ensuite un long test mémoire et, s’il échoue, remettez comme avant.",
    "Zieht die RAM-Timings über das Profil hinaus an. Das kann die Speicherlatenz senken oder den RAM instabil machen: Lass danach einen langen Speichertest laufen und stell es zurück, wenn er fehlschlägt."
  ],
  "Desactivado. Ninguno de los juegos que VigiaPC encontró en este PC lo pide. Lo exigen Valorant, League of Legends, Battlefield 6 y Call of Duty.": [
    "Off. None of the games VigiaPC found on this PC requires it. Valorant, League of Legends, Battlefield 6 and Call of Duty do.",
    "Desativado. Nenhum dos jogos que o VigiaPC encontrou neste PC o exige. Valorant, League of Legends, Battlefield 6 e Call of Duty exigem.",
    "Désactivé. Aucun des jeux que VigiaPC a trouvés sur ce PC ne l’exige. Valorant, League of Legends, Battlefield 6 et Call of Duty l’exigent.",
    "Aus. Keines der Spiele, die VigiaPC auf diesem PC gefunden hat, verlangt es. Valorant, League of Legends, Battlefield 6 und Call of Duty verlangen es."
  ],
  "Desactivado. Sin él no abre: {0}.": [
    "Off. Without it these won’t open: {0}.",
    "Desativado. Sem ele não abre: {0}.",
    "Désactivé. Sans lui, ceci ne s’ouvre pas : {0}.",
    "Aus. Ohne es startet das hier nicht: {0}."
  ],
  "F2 al encender, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → «Memory Context Restore»: Enabled. Guarda con F10.": [
    "F2 at power-on, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → “Memory Context Restore”: Enabled. Save with F10.",
    "F2 ao ligar, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → “Memory Context Restore”: Enabled. Salve com F10.",
    "F2 à l’allumage, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → « Memory Context Restore » : Enabled. Enregistrez avec F10.",
    "F2 beim Einschalten, Advanced → AMD CBS → UMC Common Options → DDR Options → DDR Memory Features → „Memory Context Restore“: Enabled. Mit F10 speichern."
  ],
  "Low Latency y High Bandwidth": [
    "Low Latency and High Bandwidth",
    "Low Latency e High Bandwidth",
    "Low Latency et High Bandwidth",
    "Low Latency und High Bandwidth"
  ],
  "Microcódigo de Intel": [
    "Intel microcode",
    "Microcódigo da Intel",
    "Microcode Intel",
    "Intel-Microcode"
  ],
  "No lo apagues: este disco está cifrado con BitLocker y su llave está en el TPM. Sin la clave de recuperación te quedas sin tus datos.": [
    "Don’t turn it off: this disk is encrypted with BitLocker and its key is in the TPM. Without the recovery key you lose your data.",
    "Não desligue: este disco está criptografado com BitLocker e a chave dele está no TPM. Sem a chave de recuperação você fica sem os seus dados.",
    "Ne le désactivez pas : ce disque est chiffré avec BitLocker et sa clé se trouve dans le TPM. Sans la clé de récupération, vous perdez vos données.",
    "Schalt es nicht aus: Dieses Laufwerk ist mit BitLocker verschlüsselt und sein Schlüssel liegt im TPM. Ohne den Wiederherstellungsschlüssel sind deine Daten weg."
  ],
  "No lo apagues: no da FPS y sin él no abre {0}. Por si algún día lo necesitas, es este mismo ajuste de la BIOS puesto al revés; antes comprueba que BitLocker no esté cifrando el disco: {1}": [
    "Don’t turn it off: it gives no FPS and without it these won’t open: {0}. In case you ever need to, it is this same BIOS setting the other way round; first check that BitLocker is not encrypting the disk: {1}",
    "Não desligue: não dá FPS e sem ele não abre: {0}. Se um dia precisar, é este mesmo ajuste da BIOS ao contrário; antes confira que o BitLocker não está criptografando o disco: {1}",
    "Ne le désactivez pas : cela ne donne pas de FPS et sans lui ceci ne s’ouvre pas : {0}. Si un jour vous en avez besoin, c’est ce même réglage du BIOS dans l’autre sens ; vérifiez d’abord que BitLocker ne chiffre pas le disque : {1}",
    "Schalt es nicht aus: Es bringt keine FPS und ohne es startet das hier nicht: {0}. Falls du es doch einmal brauchst, ist es dieselbe BIOS-Einstellung, nur umgekehrt; prüf vorher, dass BitLocker das Laufwerk nicht verschlüsselt: {1}"
  ],
  "No lo apagues: no da FPS y sin él no abre {0}. Por si algún día lo necesitas, es este mismo ajuste de la BIOS puesto al revés: {1}": [
    "Don’t turn it off: it gives no FPS and without it these won’t open: {0}. In case you ever need to, it is this same BIOS setting the other way round: {1}",
    "Não desligue: não dá FPS e sem ele não abre: {0}. Se um dia precisar, é este mesmo ajuste da BIOS ao contrário: {1}",
    "Ne le désactivez pas : cela ne donne pas de FPS et sans lui ceci ne s’ouvre pas : {0}. Si un jour vous en avez besoin, c’est ce même réglage du BIOS dans l’autre sens : {1}",
    "Schalt es nicht aus: Es bringt keine FPS und ohne es startet das hier nicht: {0}. Falls du es doch einmal brauchst, ist es dieselbe BIOS-Einstellung, nur umgekehrt: {1}"
  ],
  "pulsa Supr al encender, Tweaker → XMP/EXPO Profile → el perfil 1. Guarda con F10.": [
    "press Del at power-on, Tweaker → XMP/EXPO Profile → profile 1. Save with F10.",
    "aperte Del ao ligar, Tweaker → XMP/EXPO Profile → o perfil 1. Salve com F10.",
    "appuie sur Suppr au démarrage, Tweaker → XMP/EXPO Profile → le profil 1. Enregistre avec F10.",
    "drück beim Einschalten Entf, Tweaker → XMP/EXPO Profile → Profil 1. Mit F10 speichern."
  ],
  "Según MSI baja la latencia de la memoria. La propia BIOS avisa de que puede restar rendimiento al procesador: mide antes y después.": [
    "According to MSI it lowers memory latency. The BIOS itself warns that it may reduce processor performance: measure before and after.",
    "Segundo a MSI, baixa a latência da memória. A própria BIOS avisa que pode tirar desempenho do processador: meça antes e depois.",
    "D’après MSI, il réduit la latence mémoire. Le BIOS lui-même prévient qu’il peut réduire les performances du processeur : mesurez avant et après.",
    "Laut MSI senkt es die Speicherlatenz. Das BIOS selbst warnt, dass es Prozessorleistung kosten kann: Miss vorher und nachher."
  ],
  "Supr al encender, F7, Ai Tweaker (o Extreme Tweaker) → Ai Overclock Tuner → «EXPO Tweaked». Guarda con F10.": [
    "Del at power-on, F7, Ai Tweaker (or Extreme Tweaker) → Ai Overclock Tuner → “EXPO Tweaked”. Save with F10.",
    "Del ao ligar, F7, Ai Tweaker (ou Extreme Tweaker) → Ai Overclock Tuner → “EXPO Tweaked”. Salve com F10.",
    "Suppr à l’allumage, F7, Ai Tweaker (ou Extreme Tweaker) → Ai Overclock Tuner → « EXPO Tweaked ». Enregistrez avec F10.",
    "Entf beim Einschalten, F7, Ai Tweaker (oder Extreme Tweaker) → Ai Overclock Tuner → „EXPO Tweaked“. Mit F10 speichern."
  ],
  "Supr al encender, F7, Ai Tweaker (o Extreme Tweaker) → DRAM Timing Control → «Memory Context Restore»: Enabled. Guarda con F10.": [
    "Del at power-on, F7, Ai Tweaker (or Extreme Tweaker) → DRAM Timing Control → “Memory Context Restore”: Enabled. Save with F10.",
    "Del ao ligar, F7, Ai Tweaker (ou Extreme Tweaker) → DRAM Timing Control → “Memory Context Restore”: Enabled. Salve com F10.",
    "Suppr à l’allumage, F7, Ai Tweaker (ou Extreme Tweaker) → DRAM Timing Control → « Memory Context Restore » : Enabled. Enregistrez avec F10.",
    "Entf beim Einschalten, F7, Ai Tweaker (oder Extreme Tweaker) → DRAM Timing Control → „Memory Context Restore“: Enabled. Mit F10 speichern."
  ],
  "Supr al encender, F7, OC → «High-Efficiency Mode»: Enabled; si te deja elegir nivel, empieza por el más suave. Guarda con F10.": [
    "Del at power-on, F7, OC → “High-Efficiency Mode”: Enabled; if it lets you pick a level, start with the mildest. Save with F10.",
    "Del ao ligar, F7, OC → “High-Efficiency Mode”: Enabled; se deixar escolher o nível, comece pelo mais suave. Salve com F10.",
    "Suppr à l’allumage, F7, OC → « High-Efficiency Mode » : Enabled ; s’il vous laisse choisir un niveau, commencez par le plus doux. Enregistrez avec F10.",
    "Entf beim Einschalten, F7, OC → „High-Efficiency Mode“: Enabled; wenn du eine Stufe wählen kannst, fang mit der mildesten an. Mit F10 speichern."
  ],
  "Supr al encender, F7, OC → «Latency Killer»: Enabled. Guarda con F10.": [
    "Del at power-on, F7, OC → “Latency Killer”: Enabled. Save with F10.",
    "Del ao ligar, F7, OC → “Latency Killer”: Enabled. Salve com F10.",
    "Suppr à l’allumage, F7, OC → « Latency Killer » : Enabled. Enregistrez avec F10.",
    "Entf beim Einschalten, F7, OC → „Latency Killer“: Enabled. Mit F10 speichern."
  ],
  "Supr al encender, F7, OC → «Memory Context Restore»: Enabled. Guarda con F10.": [
    "Del at power-on, F7, OC → “Memory Context Restore”: Enabled. Save with F10.",
    "Del ao ligar, F7, OC → “Memory Context Restore”: Enabled. Salve com F10.",
    "Suppr à l’allumage, F7, OC → « Memory Context Restore » : Enabled. Enregistrez avec F10.",
    "Entf beim Einschalten, F7, OC → „Memory Context Restore“: Enabled. Mit F10 speichern."
  ],
  "Supr al encender, Tweaker → «Low Latency Support» y «XMP/EXPO High Bandwidth Support»: Enabled. Guarda con F10.": [
    "Del at power-on, Tweaker → “Low Latency Support” and “XMP/EXPO High Bandwidth Support”: Enabled. Save with F10.",
    "Del ao ligar, Tweaker → “Low Latency Support” e “XMP/EXPO High Bandwidth Support”: Enabled. Salve com F10.",
    "Suppr à l’allumage, Tweaker → « Low Latency Support » et « XMP/EXPO High Bandwidth Support » : Enabled. Enregistrez avec F10.",
    "Entf beim Einschalten, Tweaker → „Low Latency Support“ und „XMP/EXPO High Bandwidth Support“: Enabled. Mit F10 speichern."
  ],
  "Supr al encender, Tweaker → Advanced Memory Settings → «Memory Context Restore»: Enabled. Guarda con F10.": [
    "Del at power-on, Tweaker → Advanced Memory Settings → “Memory Context Restore”: Enabled. Save with F10.",
    "Del ao ligar, Tweaker → Advanced Memory Settings → “Memory Context Restore”: Enabled. Salve com F10.",
    "Suppr à l’allumage, Tweaker → Advanced Memory Settings → « Memory Context Restore » : Enabled. Enregistrez avec F10.",
    "Entf beim Einschalten, Tweaker → Advanced Memory Settings → „Memory Context Restore“: Enabled. Mit F10 speichern."
  ],
  "Tu BIOS carga el {0}, anterior al 0x12B con el que Intel arregló los Core de 13.ª y 14.ª generación que se volvían inestables. El arreglo llega con una BIOS nueva.": [
    "Your BIOS loads {0}, older than the 0x12B with which Intel fixed the 13th and 14th generation Core processors that became unstable. The fix comes with a new BIOS.",
    "Sua BIOS carrega o {0}, anterior ao 0x12B com que a Intel corrigiu os Core de 13.ª e 14.ª geração que ficavam instáveis. A correção vem com uma BIOS nova.",
    "Votre BIOS charge le {0}, antérieur au 0x12B avec lequel Intel a corrigé les Core de 13e et 14e génération qui devenaient instables. Le correctif arrive avec un nouveau BIOS.",
    "Dein BIOS lädt {0}, älter als 0x12B, mit dem Intel die instabil werdenden Core der 13. und 14. Generation behoben hat. Die Korrektur kommt mit einem neuen BIOS."
  ],
  "Tu BIOS carga el {0}. Ya trae el arreglo de Intel para los Core de 13.ª y 14.ª generación que se volvían inestables.": [
    "Your BIOS loads {0}. It already includes Intel’s fix for the 13th and 14th generation Core processors that became unstable.",
    "Sua BIOS carrega o {0}. Já traz a correção da Intel para os Core de 13.ª e 14.ª geração que ficavam instáveis.",
    "Votre BIOS charge le {0}. Il contient déjà le correctif d’Intel pour les Core de 13e et 14e génération qui devenaient instables.",
    "Dein BIOS lädt {0}. Es enthält schon Intels Korrektur für die instabil werdenden Core der 13. und 14. Generation."
  ]
};
T["Nuevo nombre: VigiaPC, y la BIOS en más placas"] = ["New name: VigiaPC, and the BIOS on more motherboards", "Novo nome: VigiaPC, e a BIOS em mais placas", "Nouveau nom : VigiaPC, et le BIOS sur plus de cartes mères", "Neuer Name: VigiaPC, und das BIOS auf mehr Mainboards"];
// botón «Optimizar»
Object.assign(T, {
  "BIOS: botón «Optimizar». Si tu placa deja cambiar la BIOS desde Windows, guarda de una vez todo lo que falta, con el aviso de riesgos y la copia de siempre. Si no deja, junta lo que falta con la ruta de cada ajuste y te reinicia dentro de la BIOS para que lo pongas tú.": [
    "BIOS: “Optimize” button. If your motherboard allows changing the BIOS from Windows, it saves everything that is missing in one go, with the usual risk warning and backup. If it does not, it gathers what is missing with the path to each setting and restarts you into the BIOS so you can set it yourself.",
    "BIOS: botão “Otimizar”. Se a sua placa deixa mudar a BIOS pelo Windows, salva de uma vez tudo o que falta, com o aviso de riscos e a cópia de sempre. Se não deixa, junta o que falta com o caminho de cada ajuste e reinicia você dentro da BIOS para ajustar por conta própria.",
    "BIOS : bouton « Optimiser ». Si votre carte mère permet de modifier le BIOS depuis Windows, il enregistre d’un coup tout ce qui manque, avec l’avertissement de risques et la copie habituels. Sinon, il rassemble ce qui manque avec le chemin de chaque réglage et vous redémarre dans le BIOS pour que vous le régliez vous-même.",
    "BIOS: Schaltfläche „Optimieren“. Lässt dein Mainboard BIOS-Änderungen aus Windows zu, speichert sie alles Fehlende auf einmal, mit der gewohnten Risikowarnung und Sicherung. Wenn nicht, sammelt sie das Fehlende mit dem Pfad zu jeder Einstellung und startet dich ins BIOS neu, damit du es selbst einstellst."
  ],
  "VigiaPC no puede guardar estos ajustes desde Windows en tu placa: se cambian dentro de la BIOS. Aquí tienes cada uno y dónde está.": [
    "VigiaPC cannot save these settings from Windows on your motherboard: they are changed inside the BIOS. Here is each one and where it is.",
    "O VigiaPC não consegue salvar estes ajustes pelo Windows na sua placa: eles são alterados dentro da BIOS. Aqui está cada um e onde fica.",
    "VigiaPC ne peut pas enregistrer ces réglages depuis Windows sur votre carte mère : ils se modifient dans le BIOS. Voici chacun d’eux et où il se trouve.",
    "VigiaPC kann diese Einstellungen auf deinem Mainboard nicht aus Windows speichern: Sie werden im BIOS geändert. Hier steht jede einzelne und wo sie ist."
  ],
  "Lo que falta": [
    "What is missing",
    "O que falta",
    "Ce qui manque",
    "Was fehlt"
  ],
  "Opcional: pruébalos de uno en uno": [
    "Optional: try them one at a time",
    "Opcional: teste um de cada vez",
    "Facultatif : essayez-les un par un",
    "Optional: probier sie einzeln aus"
  ],
  "Antes de entrar, hazle una foto a esta lista: dentro de la BIOS no la vas a tener delante.": [
    "Before going in, take a photo of this list: you won’t have it in front of you inside the BIOS.",
    "Antes de entrar, tire uma foto desta lista: dentro da BIOS você não vai tê-la na frente.",
    "Avant d’entrer, prenez cette liste en photo : dans le BIOS, vous ne l’aurez pas sous les yeux.",
    "Mach vor dem Wechsel ein Foto von dieser Liste: Im BIOS hast du sie nicht vor dir."
  ],
  "Tu BIOS ya está al máximo sin overclock. Quedan opcionales, cada uno con su riesgo: míralos en «Optimizar».": [
    "Your BIOS is already maxed out without overclocking. Optional settings remain, each with its own risk: see them in “Optimize”.",
    "Sua BIOS já está no máximo sem overclock. Restam opcionais, cada um com o seu risco: veja-os em “Otimizar”.",
    "Votre BIOS est déjà au maximum sans overclocking. Il reste des réglages facultatifs, chacun avec son risque : voyez-les dans « Optimiser ».",
    "Dein BIOS ist schon ohne Übertakten am Maximum. Es bleiben optionale Einstellungen, jede mit ihrem Risiko: Sieh sie dir unter „Optimieren“ an."
  ]
});
// nombres de la BIOS y de juegos: no se traducen
for (const s of ["Ai Overclock Tuner", "Battlefield 6", "EXPO Tweaked", "High-Efficiency Mode", "Latency Killer", "Low Latency Support", "XMP/EXPO High Bandwidth Support"]) T[s] = same(s);
// nombres de valores del registro: van a same.json
const NOTR = ["Identifier", "Previous Update Revision", "Update Revision"];
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
const sf = path.join(dir, 'same.json');
const list = JSON.parse(fs.readFileSync(sf, 'utf8').replace(/^\ufeff/, ''));
let added = 0;
for (const s of NOTR) if (!list.includes(s)) { list.push(s); added++; }
// same.json guarda su formato: una clave por línea, sangría de un espacio, CRLF y salto final
fs.writeFileSync(sf, '[\r\n' + list.map(x => ' ' + JSON.stringify(x)).join(',\r\n') + '\r\n]\r\n');
console.log('same.json', added);
