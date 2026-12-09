// Textos del detector de tirones y algunos que faltaban. Uso: node tools/i18n-add-tirones.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "{0} detectado. Empiezo en unos segundos, cuando termine de cargar.": [
  "{0} detected. Starting in a few seconds, once it finishes loading.",
  "{0} detectado. Começo em alguns segundos, quando terminar de carregar.",
  "{0} détecté. Je commence dans quelques secondes, une fois le chargement terminé.",
  "{0} erkannt. Ich fange in ein paar Sekunden an, sobald es fertig geladen hat."
 ],
 "{0} en {1} min · {2} por minuto": [
  "{0} in {1} min · {2} per minute",
  "{0} em {1} min · {2} por minuto",
  "{0} en {1} min · {2} par minute",
  "{0} in {1} Min. · {2} pro Minute"
 ],
 "1 módulo, según la placa (SMBIOS).": [
  "1 module, as reported by the board (SMBIOS).",
  "1 módulo, segundo a placa (SMBIOS).",
  "1 module, selon la carte (SMBIOS).",
  "1 Modul, laut Board (SMBIOS)."
 ],
 "10 min": [
  "10 min",
  "10 min",
  "10 min",
  "10 Min."
 ],
 "3 min": [
  "3 min",
  "3 min",
  "3 min",
  "3 Min."
 ],
 "Algún tirón suelto": [
  "A stray stutter or two",
  "Algum travamento isolado",
  "Quelques saccades isolées",
  "Vereinzelte Ruckler"
 ],
 "alt: con la directiva de Vigia puesta, manda la directiva": [
  "alt: with Vigia's policy set, the policy wins",
  "alt: com a diretiva do Vigia ativa, vale a diretiva",
  "alt : avec la stratégie de Vigia en place, c'est la stratégie qui compte",
  "alt: mit gesetzter Vigia-Richtlinie gilt die Richtlinie"
 ],
 "alt: el equivalente con otro valor no cuenta": [
  "alt: the equivalent with another value doesn't count",
  "alt: o equivalente com outro valor não conta",
  "alt : l'équivalent avec une autre valeur ne compte pas",
  "alt: das Gegenstück mit anderem Wert zählt nicht"
 ],
 "alt: puesto desde Configuración = «ya lo tenías» (aplicado, sin copia)": [
  "alt: set from Settings = “already set” (applied, no backup)",
  "alt: ativado nas Configurações = «você já tinha» (aplicado, sem cópia)",
  "alt : activé depuis Paramètres = « déjà activé » (appliqué, sans copie)",
  "alt: in den Einstellungen gesetzt = „schon aktiv“ (angewendet, ohne Sicherung)"
 ],
 "alt: sin la directiva ni el equivalente = sin aplicar": [
  "alt: without the policy or the equivalent = not applied",
  "alt: sem a diretiva nem o equivalente = não aplicado",
  "alt : sans la stratégie ni l'équivalent = non appliqué",
  "alt: ohne Richtlinie und ohne Gegenstück = nicht angewendet"
 ],
 "alt: un conjunto a medias no cuenta (falta «Two»)": [
  "alt: a half-done set doesn't count (“Two” is missing)",
  "alt: um conjunto pela metade não conta (falta «Two»)",
  "alt : un ensemble à moitié ne compte pas (« Two » manque)",
  "alt: ein halbes Set zählt nicht („Two“ fehlt)"
 ],
 "alt: valor ausente que Windows trata como apagado («absent») + el otro = cuenta": [
  "alt: missing value that Windows treats as off (“absent”) + the other one = counts",
  "alt: valor ausente que o Windows trata como desligado («absent») + o outro = conta",
  "alt : valeur absente que Windows traite comme désactivée (« absent ») + l'autre = compte",
  "alt: fehlender Wert, den Windows als aus behandelt („absent“) + der andere = zählt"
 ],
 "alt: Vigia no escribe la directiva por detectar el equivalente": [
  "alt: Vigia doesn't write the policy because it detected the equivalent",
  "alt: o Vigia não grava a diretiva por detectar o equivalente",
  "alt : Vigia n'écrit pas la stratégie parce qu'il a détecté l'équivalent",
  "alt: Vigia schreibt die Richtlinie nicht, weil es das Gegenstück erkannt hat"
 ],
 "Cuánto vigilar": [
  "How long to watch",
  "Quanto tempo vigiar",
  "Durée de surveillance",
  "Wie lange beobachten"
 ],
 "Delante hay un juego de Riot: no se mide. Sigo esperando otro juego.": [
  "A Riot game is in front: it isn't measured. Still waiting for another game.",
  "Há um jogo da Riot na frente: não é medido. Continuo esperando outro jogo.",
  "Un jeu Riot est au premier plan : il n'est pas mesuré. J'attends un autre jeu.",
  "Vorne läuft ein Riot-Spiel: Es wird nicht gemessen. Ich warte weiter auf ein anderes Spiel."
 ],
 "Detector de tirones": [
  "Stutter detector",
  "Detector de travamentos",
  "Détecteur de saccades",
  "Ruckler-Erkennung"
 ],
 "El peor duró {0} ms.": [
  "The worst one lasted {0} ms.",
  "O pior durou {0} ms.",
  "La pire a duré {0} ms.",
  "Der schlimmste dauerte {0} ms."
 ],
 "Esperando tu juego. Ábrelo y juega normal: Vigia empieza sola cuando lo tengas delante.": [
  "Waiting for your game. Open it and play normally: Vigia starts on its own when it's in front.",
  "Esperando seu jogo. Abra e jogue normalmente: o Vigia começa sozinho quando ele estiver na frente.",
  "En attente de votre jeu. Ouvrez-le et jouez normalement : Vigia démarre seule quand il est au premier plan.",
  "Warte auf dein Spiel. Öffne es und spiel ganz normal: Vigia legt von selbst los, sobald es vorne ist."
 ],
 "Esta es la Vigia de pruebas: no se actualiza sola. Se cambia compilando otra vez en el PC de desarrollo.": [
  "This is the test build of Vigia: it doesn't update itself. It's changed by building it again on the development PC.",
  "Esta é a versão de testes do Vigia: não se atualiza sozinha. Muda-se compilando de novo no PC de desenvolvimento.",
  "Ceci est la version de test de Vigia : elle ne se met pas à jour seule. On la change en la recompilant sur le PC de développement.",
  "Das ist die Testversion von Vigia: Sie aktualisiert sich nicht selbst. Sie wird geändert, indem man sie auf dem Entwicklungs-PC neu baut."
 ],
 "hora de la copia no válida": [
  "invalid backup time",
  "hora da cópia inválida",
  "heure de la copie non valide",
  "ungültige Sicherungszeit"
 ],
 "La RAM llegó al {0} % durante la partida. Con la RAM llena Windows tira del disco y eso da tirones: cierra lo que no uses mientras juegas.": [
  "RAM reached {0} % during the session. With RAM full, Windows falls back on the disk and that causes stutters: close what you don't use while you play.",
  "A RAM chegou a {0} % durante a partida. Com a RAM cheia o Windows usa o disco e isso causa travamentos: feche o que não usa enquanto joga.",
  "La RAM a atteint {0} % pendant la partie. Quand la RAM est pleine, Windows se sert du disque et cela provoque des saccades : fermez ce que vous n'utilisez pas pendant que vous jouez.",
  "Der RAM erreichte während der Runde {0} %. Ist der RAM voll, weicht Windows auf die Festplatte aus und das verursacht Ruckler: Schließ beim Spielen, was du nicht brauchst."
 ],
 "Listo: {0} vigilado. El resultado está abajo.": [
  "Done: {0} watched. The result is below.",
  "Pronto: {0} vigiado. O resultado está abaixo.",
  "Terminé : {0} surveillé. Le résultat est ci-dessous.",
  "Fertig: {0} beobachtet. Das Ergebnis steht unten."
 ],
 "Lo normal en esta partida: {0} ms entre fotogramas · P99 {1} ms": [
  "Normal in this session: {0} ms between frames · P99 {1} ms",
  "Normal nesta partida: {0} ms entre quadros · P99 {1} ms",
  "Normal dans cette partie : {0} ms entre images · P99 {1} ms",
  "Normal in dieser Runde: {0} ms zwischen Bildern · P99 {1} ms"
 ],
 "Los juegos de Riot no se miden: Vigia no se acerca a su antitrampas.": [
  "Riot games aren't measured: Vigia stays away from their anti-cheat.",
  "Os jogos da Riot não são medidos: o Vigia não chega perto do antitrapaça deles.",
  "Les jeux Riot ne sont pas mesurés : Vigia ne s'approche pas de leur anti-triche.",
  "Riot-Spiele werden nicht gemessen: Vigia hält sich von ihrem Anti-Cheat fern."
 ],
 "Muchos tirones": [
  "Lots of stutters",
  "Muitos travamentos",
  "Beaucoup de saccades",
  "Viele Ruckler"
 ],
 "Pidiendo permiso a Windows…": [
  "Asking Windows for permission…",
  "Pedindo permissão ao Windows…",
  "Demande d'autorisation à Windows…",
  "Frage Windows um Erlaubnis…"
 ],
 "Sin tirones": [
  "No stutters",
  "Sem travamentos",
  "Aucune saccade",
  "Keine Ruckler"
 ],
 "Tirones de vez en cuando": [
  "Stutters now and then",
  "Travamentos de vez em quando",
  "Saccades de temps en temps",
  "Ab und zu Ruckler"
 ],
 "Todavía no has vigilado ninguna partida.": [
  "You haven't watched any session yet.",
  "Você ainda não vigiou nenhuma partida.",
  "Vous n'avez encore surveillé aucune partie.",
  "Du hast noch keine Runde beobachtet."
 ],
 "Un tirón es un fotograma que tarda al menos el doble de lo normal y 4 ms más. Windows pide permiso una vez; después abre el juego en los próximos 15 minutos y juega normal.": [
  "A stutter is a frame that takes at least twice as long as normal and 4 ms more. Windows asks for permission once; then open the game within the next 15 minutes and play normally.",
  "Um travamento é um quadro que demora pelo menos o dobro do normal e 4 ms a mais. O Windows pede permissão uma vez; depois abra o jogo nos próximos 15 minutos e jogue normalmente.",
  "Une saccade est une image qui met au moins deux fois plus de temps que la normale et 4 ms de plus. Windows demande l'autorisation une fois ; ouvrez ensuite le jeu dans les 15 minutes et jouez normalement.",
  "Ein Ruckler ist ein Bild, das mindestens doppelt so lange wie normal und 4 ms länger braucht. Windows fragt einmal um Erlaubnis; öffne danach das Spiel innerhalb von 15 Minuten und spiel ganz normal."
 ],
 "Vigia mira cuánto tarda tu juego entre un fotograma y el siguiente, con los eventos que Windows ya registra. No toca el juego, no se mete en él y no lee su memoria. Los juegos de Riot no se miden.": [
  "Vigia looks at how long your game takes from one frame to the next, using the events Windows already records. It doesn't touch the game, doesn't get inside it and doesn't read its memory. Riot games aren't measured.",
  "O Vigia vê quanto o seu jogo demora entre um quadro e o seguinte, com os eventos que o Windows já registra. Não mexe no jogo, não entra nele e não lê a memória dele. Os jogos da Riot não são medidos.",
  "Vigia regarde combien de temps votre jeu met entre une image et la suivante, avec les événements que Windows enregistre déjà. Il ne touche pas au jeu, n'entre pas dedans et ne lit pas sa mémoire. Les jeux Riot ne sont pas mesurés.",
  "Vigia schaut, wie lange dein Spiel von einem Bild zum nächsten braucht, mit den Ereignissen, die Windows ohnehin aufzeichnet. Es fasst das Spiel nicht an, greift nicht hinein und liest seinen Speicher nicht. Riot-Spiele werden nicht gemessen."
 ],
 "Vigilando {0}: {1} de {2} min. Si sales del juego, se pausa.": [
  "Watching {0}: {1} of {2} min. If you leave the game, it pauses.",
  "Vigiando {0}: {1} de {2} min. Se você sair do jogo, pausa.",
  "Surveillance de {0} : {1} sur {2} min. Si vous quittez le jeu, ça se met en pause.",
  "Beobachte {0}: {1} von {2} Min. Wenn du das Spiel verlässt, pausiert es."
 ],
 "Vigilar mi próxima partida": [
  "Watch my next session",
  "Vigiar minha próxima partida",
  "Surveiller ma prochaine partie",
  "Meine nächste Runde beobachten"
 ]
};
const SAME = ["{0} --wait {1}", "{0}{1} tAA", "{0}{1} tCK", "Dev", "EXPO {0}", "XMP {0}", "Hist", "League of Legends", "Riot Client", "On", "Two", "tCKAVGmin (Minimum Cycle Time)", "Temperature|DIMM #", "tool-logo tool-glyph", "Vigia Dev", "window.__vigiaIntro = true;"];
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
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
// textos que a propósito salen igual (nombres, marcas, líneas de diagnóstico)
const sf = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sf, 'utf8'));
let s = 0; for (const k of SAME) if (!same.includes(k)) { same.push(k); s++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1));
console.log(`same: +${s}`);
