// Cerrar procesos y memoria con juego abierto (en/pt/fr/de). Uso: node tools/i18n-add-procs.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "El tuyo va casi igual": ["Yours is almost as fast", "O seu é quase igual", "Le tien va presque aussi vite", "Deiner ist fast gleich schnell"],
 "Sin respuesta de internet": ["No internet response", "Sem resposta da internet", "Pas de réponse d'internet", "Keine Antwort aus dem Internet"],
 "¿Seguro? Volver a automático": ["Are you sure? Back to automatic", "Tem certeza? Voltar ao automático", "Tu es sûr ? Revenir en automatique", "Bist du sicher? Zurück auf automatisch"],
 "¿Usar {0}?": ["Use {0}?", "Usar {0}?", "Utiliser {0} ?", "{0} verwenden?"],
 "{0} de {1} preguntas sin respuesta": ["{0} of {1} queries unanswered", "{0} de {1} consultas sem resposta", "{0} requêtes sur {1} sans réponse", "{0} von {1} Anfragen unbeantwortet"],
 "{0} de {1} respondieron bien": ["{0} of {1} answered fine", "{0} de {1} responderam bem", "{0} sur {1} ont bien répondu", "{0} von {1} haben gut geantwortet"],
 "Analizar DNS": ["Analyze DNS", "Analisar DNS", "Analyser les DNS", "DNS analysieren"],
 "Analizar otra vez": ["Analyze again", "Analisar de novo", "Analyser à nouveau", "Erneut analysieren"],
 "Automático (del router)": ["Automatic (from the router)", "Automático (do roteador)", "Automatique (du routeur)", "Automatisch (vom Router)"],
 "Conectado": ["Connected", "Conectado", "Connecté", "Verbunden"],
 "Del router": ["From the router", "Do roteador", "Du routeur", "Vom Router"],
 "DNS más rápidos desde tu conexión": ["Fastest DNS from your connection", "DNS mais rápidos na sua conexão", "DNS les plus rapides depuis ta connexion", "Schnellste DNS von deiner Verbindung aus"],
 "El 5 % de los pings más lentos tardó esto o más.": ["The slowest 5 % of pings took this long or more.", "Os 5 % de pings mais lentos levaram isto ou mais.", "Les 5 % de pings les plus lents ont pris autant ou plus.", "Die langsamsten 5 % der Pings brauchten so lange oder länger."],
 "El más rápido": ["Fastest", "O mais rápido", "Le plus rapide", "Am schnellsten"],
 "Guarda el DNS de ahora; lo recuperas con «Volver al DNS de antes».": ["Saves the current DNS; get it back with “Back to previous DNS”.", "Guarda o DNS atual; recupere com «Voltar ao DNS de antes».", "Garde le DNS actuel ; tu le récupères avec « Revenir au DNS d'avant ».", "Speichert den aktuellen DNS; zurück mit „Zum vorherigen DNS“."],
 "Internet ({0})": ["Internet ({0})", "Internet ({0})", "Internet ({0})", "Internet ({0})"],
 "Ninguno respondió": ["None answered", "Nenhum respondeu", "Aucun n'a répondu", "Keiner hat geantwortet"],
 "no responde": ["no answer", "não responde", "ne répond pas", "keine Antwort"],
 "Puesto a mano": ["Set by hand", "Definido à mão", "Réglé à la main", "Von Hand gesetzt"],
 "Pulsa «Analizar DNS»": ["Press “Analyze DNS”", "Clique em «Analisar DNS»", "Appuie sur « Analyser les DNS »", "Drücke „DNS analysieren“"],
 "Pulsa «Analizar DNS» para probar los DNS públicos desde tu conexión. Un DNS rápido abre webs y conecta antes; el ping de la partida no cambia.": ["Press “Analyze DNS” to test public DNS servers from your connection. A fast DNS opens sites and connects sooner; your in-game ping doesn't change.", "Clique em «Analisar DNS» para testar os DNS públicos na sua conexão. Um DNS rápido abre sites e conecta antes; o ping da partida não muda.", "Appuie sur « Analyser les DNS » pour tester les DNS publics depuis ta connexion. Un DNS rapide ouvre les sites et se connecte plus tôt ; le ping en partie ne change pas.", "Drücke „DNS analysieren“, um öffentliche DNS von deiner Verbindung aus zu testen. Ein schneller DNS öffnet Seiten und verbindet früher; der Ping im Spiel ändert sich nicht."],
 "Se mandó el cambio pero Windows sigue mostrando el DNS puesto a mano. Prueba a desconectar y conectar la red.": ["The change was sent but Windows still shows the hand-set DNS. Try disconnecting and reconnecting the network.", "A mudança foi enviada, mas o Windows ainda mostra o DNS definido à mão. Tente desconectar e conectar a rede.", "Le changement a été envoyé mais Windows affiche encore le DNS réglé à la main. Essaie de déconnecter puis reconnecter le réseau.", "Die Änderung wurde gesendet, aber Windows zeigt noch den von Hand gesetzten DNS. Trenne das Netzwerk und verbinde es neu."],
 "Sin conexión.": ["No connection.", "Sem conexão.", "Pas de connexion.", "Keine Verbindung."],
 "Tu DNS": ["Your DNS", "Seu DNS", "Ton DNS", "Dein DNS"],
 "Uno de tu red": ["One on your network", "Um da sua rede", "Un de ton réseau", "Einer in deinem Netz"],
 "Usar": ["Use", "Usar", "Utiliser", "Verwenden"],
 "Volver a automático": ["Back to automatic", "Voltar ao automático", "Revenir en automatique", "Zurück auf automatisch"],
 "Ya está en automático.": ["It's already automatic.", "Já está no automático.", "C'est déjà en automatique.", "Ist schon automatisch."],
 "Ya lo usas": ["Already in use", "Você já usa", "Tu l'utilises déjà", "Schon in Verwendung"],
 "Listo: el DNS vuelve a darlo tu router.": ["Done: your router hands out the DNS again.", "Pronto: o DNS volta a ser dado pelo roteador.", "C'est fait : le DNS est de nouveau donné par ton routeur.", "Fertig: Der DNS kommt wieder vom Router."],
 "Comprobando que se aplicó…": [
  "Checking it took effect…",
  "Verificando se foi aplicado…",
  "Vérification de l'application…",
  "Wird geprüft, ob es übernommen wurde…"
 ],
 "Lo que no se toca": [
  "What stays untouched",
  "O que não se mexe",
  "Ce qui n'est pas touché",
  "Was unberührt bleibt"
 ],
 "Marca lo que Vigia no debe tocar. Lo cambias cuando quieras en Ajustes.": [
  "Check what Vigia must not touch. You can change it any time in Tweaks.",
  "Marque o que o Vigia não deve mexer. Você muda quando quiser em Ajustes.",
  "Cochez ce que Vigia ne doit pas toucher. Vous pouvez le changer à tout moment dans Réglages.",
  "Markiere, was Vigia nicht anfassen soll. Du kannst es jederzeit unter Tweaks ändern."
 ],
 "Mientras estén marcadas, ningún ajuste cambia estas partes de Windows. Lo que ya cambiaste se queda como está; lo deshaces arriba.": [
  "While checked, no tweak changes these parts of Windows. What you already changed stays as it is; undo it above.",
  "Enquanto estiverem marcadas, nenhum ajuste muda estas partes do Windows. O que você já mudou fica como está; desfaça acima.",
  "Tant qu'elles sont cochées, aucun réglage ne modifie ces parties de Windows. Ce que vous avez déjà changé reste tel quel ; annulez-le plus haut.",
  "Solange sie markiert sind, ändert keine Anpassung diese Teile von Windows. Was du schon geändert hast, bleibt so; rückgängig machst du es oben."
 ],
 "No se toca: marcaste «{0}» en «Lo que no se toca», al final de Ajustes.": [
  "Left untouched: you checked “{0}” in “What stays untouched”, at the bottom of Tweaks.",
  "Não se mexe: você marcou «{0}» em «O que não se mexe», no fim de Ajustes.",
  "Non touché : vous avez coché « {0} » dans « Ce qui n'est pas touché », en bas de Réglages.",
  "Bleibt unberührt: Du hast „{0}“ unter „Was unberührt bleibt“ markiert, unten in Tweaks."
 ],
 "Cambiados por otros programas, sin efecto en el juego": [
  "Changed by other programs, no effect in games",
  "Alterados por outros programas, sem efeito no jogo",
  "Modifiés par d'autres programmes, sans effet en jeu",
  "Von anderen Programmen geändert, ohne Wirkung im Spiel"
 ],
 "Ocultar": [
  "Hide",
  "Ocultar",
  "Masquer",
  "Ausblenden"
 ],
 "Ver qué son": [
  "See what they are",
  "Ver o que são",
  "Voir ce que c'est",
  "Ansehen, was das ist"
 ],
 "{0} pings a cada sitio.": [
  "{0} pings to each target.",
  "{0} pings para cada destino.",
  "{0} pings vers chaque cible.",
  "{0} Pings je Ziel."
 ],
 "a mano": [
  "set by hand",
  "definido à mão",
  "réglé à la main",
  "manuell gesetzt"
 ],
 "Acuse TCP inmediato (TcpAckFrequency)": [
  "Immediate TCP ACK (TcpAckFrequency)",
  "ACK TCP imediato (TcpAckFrequency)",
  "ACK TCP immédiat (TcpAckFrequency)",
  "Sofortiges TCP-ACK (TcpAckFrequency)"
 ],
 "Como viene en Windows": [
  "Windows default",
  "Padrão do Windows",
  "Par défaut de Windows",
  "Windows-Standard"
 ],
 "Cuánto cambia la espera de un ping al siguiente (jitter).": [
  "How much the wait changes from one ping to the next (jitter).",
  "Quanto a espera muda de um ping para o outro (jitter).",
  "De combien l'attente change d'un ping à l'autre (gigue).",
  "Wie stark sich die Wartezeit von Ping zu Ping ändert (Jitter)."
 ],
 "del router": [
  "from the router",
  "do roteador",
  "du routeur",
  "vom Router"
 ],
 "Guarda copia antes; se deshace desde Copias.": [
  "Saves a backup first; undo it from Backups.",
  "Guarda uma cópia antes; desfaz em Cópias.",
  "Sauvegarde d'abord ; annulable depuis Copies.",
  "Sichert vorher; rückgängig unter Kopien."
 ],
 "Listo: como viene en Windows. Vale al reconectar la red o al reiniciar; en Copias está para volver atrás.": [
  "Done: back to the Windows default. It takes effect when the network reconnects or after a restart; you can undo it from Backups.",
  "Pronto: padrão do Windows. Vale ao reconectar a rede ou reiniciar; em Cópias dá para voltar.",
  "C'est fait : valeur par défaut de Windows. Effectif à la reconnexion du réseau ou au redémarrage ; annulable depuis Copies.",
  "Fertig: Windows-Standard. Gilt nach dem Neuverbinden des Netzwerks oder einem Neustart; unter Kopien rückgängig machen."
 ],
 "Lo puso otro programa: Windows confirma cada paquete TCP al instante. Valorant, Fortnite y CS2 van por UDP, así que en ellos no cambia nada; tampoco hace daño.": [
  "Another program set this: Windows acknowledges every TCP packet right away. Valorant, Fortnite and CS2 use UDP, so it changes nothing there; it does no harm either.",
  "Outro programa colocou isto: o Windows confirma cada pacote TCP na hora. Valorant, Fortnite e CS2 usam UDP, então neles não muda nada; também não faz mal.",
  "Un autre programme l'a réglé : Windows confirme chaque paquet TCP aussitôt. Valorant, Fortnite et CS2 passent par UDP, donc rien ne change pour eux ; ça ne fait pas de mal non plus.",
  "Ein anderes Programm hat das gesetzt: Windows bestätigt jedes TCP-Paket sofort. Valorant, Fortnite und CS2 nutzen UDP, dort ändert sich also nichts; schaden tut es auch nicht."
 ],
 "Medir no cambia nada. Cualquier cambio pide confirmar y guarda copia.": [
  "Measuring changes nothing. Any change asks first and saves a backup.",
  "Medir não muda nada. Qualquer mudança pede confirmação e guarda cópia.",
  "Mesurer ne change rien. Tout changement demande confirmation et fait une copie.",
  "Messen ändert nichts. Jede Änderung fragt nach und legt eine Kopie an."
 ],
 "Otro programa puso TcpAckFrequency con un valor distinto de 1: Windows lo trata casi como el normal.": [
  "Another program set TcpAckFrequency to a value other than 1: Windows treats it almost like the default.",
  "Outro programa pôs TcpAckFrequency com um valor diferente de 1: o Windows trata quase como o padrão.",
  "Un autre programme a mis TcpAckFrequency à une valeur autre que 1 : Windows le traite presque comme la valeur par défaut.",
  "Ein anderes Programm hat TcpAckFrequency auf einen anderen Wert als 1 gesetzt: Windows behandelt das fast wie den Standard."
 ],
 "Prueba qué DNS contesta antes desde tu conexión. Acelera abrir webs y conectar; no cambia el ping de la partida.": [
  "Tests which DNS answers fastest from your connection. It speeds up opening sites and connecting; it doesn't change in-game ping.",
  "Testa qual DNS responde mais rápido na sua conexão. Agiliza abrir sites e conectar; não muda o ping da partida.",
  "Teste quel DNS répond le plus vite depuis ta connexion. Accélère l'ouverture des sites et la connexion ; ne change pas le ping en partie.",
  "Testet, welcher DNS von deiner Verbindung aus am schnellsten antwortet. Beschleunigt das Öffnen von Seiten und Verbinden; am Ping im Spiel ändert es nichts."
 ],
 "También dejó TCPNoDelay, que Windows 10 y 11 ya no leen.": [
  "It also left TCPNoDelay, which Windows 10 and 11 no longer read.",
  "Também deixou TCPNoDelay, que o Windows 10 e 11 já não leem.",
  "Il a aussi laissé TCPNoDelay, que Windows 10 et 11 ne lisent plus.",
  "Es hat auch TCPNoDelay hinterlassen, das Windows 10 und 11 nicht mehr lesen."
 ],
 "Es de un antitrampas o de Riot: Vigia no lo cierra.": [
  "It belongs to an anti-cheat or to Riot: Vigia won't close it.",
  "É de um anti-cheat ou da Riot: o Vigia não o fecha.",
  "Il appartient à un anti-triche ou à Riot : Vigia ne le ferme pas.",
  "Gehört zu einem Anti-Cheat oder zu Riot: Vigia beendet es nicht."
 ],
 "no se hizo: hay un juego abierto y daría tirones": [
  "not done: a game is open and it would cause stutters",
  "não foi feito: há um jogo aberto e causaria travadas",
  "non fait : un jeu est ouvert et ça provoquerait des saccades",
  "nicht ausgeführt: ein Spiel ist offen und es würde ruckeln"
 ]
};

const SAME = ["main > .view:not([hidden])", "tool-logo tool-mono", "net-fine lv-ok", "net-fine net-other lv-info", "net-row {0}", "hw-spd net-table", "Control D", "net-card net-hero {0}", "net-card net-hero lv-warn", "nh-ip nh-good", "net-card lv-{0}", "net-row lv-{0}", ];
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
// textos iguales en todos los idiomas (nombres y patrones)
{
  const f = path.join(dir, 'same.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const crlf = raw.includes('\r\n');
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  const add = SAME.filter((s) => !d.includes(s));
  d.push(...add);
  let out = JSON.stringify(d, null, 1);
  if (crlf) out = out.replace(/\n/g, '\r\n');
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + out + (raw.endsWith('\n') ? (crlf ? '\r\n' : '\n') : ''));
  console.log(`same: +${add.length}`);
}
