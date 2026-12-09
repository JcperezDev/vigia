// Sugerencias: DNS medido, Re-Size BAR con cualquier gráfica, Velocidad antes/después del Modo simple (en/pt/fr/de).
// Uso: node tools/i18n-add-sug3.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "{0} % más que antes del Modo simple": [
  "{0} % more than before Simple mode",
  "{0} % mais que antes do Modo simples",
  "{0} % de plus qu’avant le Mode simple",
  "{0} % mehr als vor dem Einfachen Modus"
 ],
 "{0} % menos que antes del Modo simple": [
  "{0} % less than before Simple mode",
  "{0} % menos que antes do Modo simples",
  "{0} % de moins qu’avant le Mode simple",
  "{0} % weniger als vor dem Einfachen Modus"
 ],
 "{0} contesta más rápido que tu DNS": [
  "{0} answers faster than your DNS",
  "{0} responde mais rápido que o teu DNS",
  "{0} répond plus vite que ton DNS",
  "{0} antwortet schneller als dein DNS"
 ],
 "{0}: Resizable BAR solo sirve con una tarjeta gráfica aparte.": [
  "{0}: Resizable BAR only matters with a separate graphics card.",
  "{0}: o Resizable BAR só serve com uma placa de vídeo dedicada.",
  "{0} : Resizable BAR ne sert qu’avec une carte graphique dédiée.",
  "{0}: Resizable BAR bringt nur mit einer eigenen Grafikkarte etwas."
 ],
 "Aplicaste el Modo simple el {0}. Mide otra vez (mejor después de reiniciar) para compararlo con antes.": [
  "You applied Simple mode on {0}. Measure again (ideally after restarting) to compare it with before.",
  "Aplicaste o Modo simples em {0}. Mede outra vez (melhor depois de reiniciar) para comparar com antes.",
  "Tu as appliqué le Mode simple le {0}. Mesure à nouveau (de préférence après redémarrage) pour comparer avec avant.",
  "Du hast den Einfachen Modus am {0} angewendet. Miss noch einmal (am besten nach einem Neustart), um mit vorher zu vergleichen."
 ],
 "Comparado con tu medición del {0}, antes del Modo simple ({1}). Esta prueba mide el procesador: la mayoría de ajustes no la cambian; sirve para ver que nada empeoró.": [
  "Compared with your measurement from {0}, before Simple mode ({1}). This test measures the processor: most tweaks don't change it; it's there to check nothing got worse.",
  "Comparado com a tua medição de {0}, antes do Modo simples ({1}). Este teste mede o processador: a maioria dos ajustes não o muda; serve para ver que nada piorou.",
  "Comparé à ta mesure du {0}, avant le Mode simple ({1}). Ce test mesure le processeur : la plupart des réglages ne le changent pas ; il sert à vérifier que rien n’a empiré.",
  "Verglichen mit deiner Messung vom {0}, vor dem Einfachen Modus ({1}). Dieser Test misst den Prozessor: die meisten Einstellungen ändern ihn nicht; er zeigt, dass nichts schlechter wurde."
 ],
 "puntos": [
  "points",
  "pontos",
  "points",
  "Punkte"
 ],
 "Comparar la velocidad": [
  "Compare speed",
  "Comparar a velocidade",
  "Comparer la vitesse",
  "Geschwindigkeit vergleichen"
 ],
 "Con {0}: {1} en contestar": [
  "With {0}: {1} to answer",
  "Com {0}: {1} para responder",
  "Avec {0} : {1} pour répondre",
  "Mit {0}: {1} bis zur Antwort"
 ],
 "Con {0}: {1} en encontrar y conectar": [
  "With {0}: {1} to find and connect",
  "Com {0}: {1} para encontrar e conectar",
  "Avec {0} : {1} pour trouver et se connecter",
  "Mit {0}: {1} zum Finden und Verbinden"
 ],
 "Equipo › Velocidad: mide otra vez y compáralo con antes del Modo simple.": [
  "Hardware › Speed: measure again and compare it with before Simple mode.",
  "Equipamento › Velocidade: mede outra vez e compara com antes do Modo simples.",
  "Matériel › Vitesse : mesure à nouveau et compare avec avant le Mode simple.",
  "Hardware › Geschwindigkeit: miss noch einmal und vergleiche mit vor dem Einfachen Modus."
 ],
 "Igual que antes del Modo simple (menos de un 5 % de diferencia)": [
  "Same as before Simple mode (less than 5 % difference)",
  "Igual a antes do Modo simples (menos de 5 % de diferença)",
  "Pareil qu’avant le Mode simple (moins de 5 % d’écart)",
  "Wie vor dem Einfachen Modus (weniger als 5 % Unterschied)"
 ],
 "Medido ayer": [
  "Measured yesterday",
  "Medido ontem",
  "Mesuré hier",
  "Gestern gemessen"
 ],
 "Medido hace {0} días": [
  "Measured {0} days ago",
  "Medido há {0} dias",
  "Mesuré il y a {0} jours",
  "Vor {0} Tagen gemessen"
 ],
 "Medido hoy": [
  "Measured today",
  "Medido hoje",
  "Mesuré aujourd’hui",
  "Heute gemessen"
 ],
 "No mediste antes del Modo simple, así que no hay con qué compararlo.": [
  "You didn't measure before Simple mode, so there's nothing to compare it with.",
  "Não mediste antes do Modo simples, então não há com que comparar.",
  "Tu n’as pas mesuré avant le Mode simple, donc il n’y a rien à comparer.",
  "Du hast vor dem Einfachen Modus nicht gemessen, also gibt es nichts zum Vergleichen."
 ],
 "Para {0}, {1} va mejor que tu DNS": [
  "For {0}, {1} works better than your DNS",
  "Para {0}, {1} vai melhor que o teu DNS",
  "Pour {0}, {1} marche mieux que ton DNS",
  "Für {0} läuft {1} besser als dein DNS"
 ],
 "Pruébalo en Red: se cambia con un botón y «Volver al DNS de antes» lo deshace.": [
  "Try it in Network: it changes with one button and “Back to the previous DNS” undoes it.",
  "Experimenta em Rede: muda-se com um botão e «Voltar ao DNS de antes» desfaz.",
  "Essaie-le dans Réseau : ça se change avec un bouton et « Revenir au DNS d’avant » l’annule.",
  "Probier es unter Netzwerk: ein Knopf ändert es, „Zurück zum vorherigen DNS“ macht es rückgängig."
 ],
 "Si en la BIOS ya está en Enabled, revisa que «Above 4G» también lo esté y que CSM esté apagado ({0}). Después apaga el PC del todo y vuelve a encender.": [
  "If it's already Enabled in the BIOS, check that “Above 4G” is too and that CSM is off ({0}). Then shut the PC down completely and turn it back on.",
  "Se na BIOS já está em Enabled, verifica que «Above 4G» também esteja e que o CSM esteja desligado ({0}). Depois desliga o PC por completo e volta a ligar.",
  "Si c’est déjà sur Enabled dans le BIOS, vérifie que « Above 4G » l’est aussi et que le CSM est désactivé ({0}). Ensuite éteins complètement le PC et rallume-le.",
  "Wenn es im BIOS schon auf Enabled steht, prüfe, ob „Above 4G“ es auch ist und CSM aus ist ({0}). Danach den PC ganz ausschalten und wieder einschalten."
 ],
 "Solo acorta lo que tarda en encontrar y conectar; el ping dentro de la partida no cambia.": [
  "It only shortens the time to find and connect; the in-match ping doesn't change.",
  "Só encurta o tempo para encontrar e conectar; o ping dentro da partida não muda.",
  "Ça raccourcit seulement le temps pour trouver et se connecter ; le ping en partie ne change pas.",
  "Es verkürzt nur das Finden und Verbinden; der Ping im Match ändert sich nicht."
 ],
 "Tu {0} no lo admite (AMD lo trae oficialmente desde las RX 6000), aunque la BIOS lo tenga activado. No hay nada que hacer.": [
  "Your {0} doesn't support it (AMD officially supports it from the RX 6000 series), even if the BIOS has it on. Nothing to do.",
  "A tua {0} não suporta (a AMD suporta oficialmente desde as RX 6000), mesmo que a BIOS o tenha ativado. Não há nada a fazer.",
  "Ta {0} ne le prend pas en charge (AMD le prend officiellement en charge depuis les RX 6000), même si le BIOS l’a activé. Rien à faire.",
  "Deine {0} unterstützt es nicht (AMD offiziell erst ab der RX 6000), auch wenn es im BIOS an ist. Nichts zu tun."
 ],
 "Tu DNS ({0}): {1} en contestar": [
  "Your DNS ({0}): {1} to answer",
  "O teu DNS ({0}): {1} para responder",
  "Ton DNS ({0}) : {1} pour répondre",
  "Dein DNS ({0}): {1} bis zur Antwort"
 ],
 "Tu DNS ({0}): {1} en encontrar y conectar": [
  "Your DNS ({0}): {1} to find and connect",
  "O teu DNS ({0}): {1} para encontrar e conectar",
  "Ton DNS ({0}) : {1} pour trouver et se connecter",
  "Dein DNS ({0}): {1} zum Finden und Verbinden"
 ],
 "Tu DNS va bien": [
  "Your DNS is fine",
  "O teu DNS está bem",
  "Ton DNS va bien",
  "Dein DNS ist in Ordnung"
 ],
 "Tu DNS va bien para {0}": [
  "Your DNS is fine for {0}",
  "O teu DNS está bem para {0}",
  "Ton DNS va bien pour {0}",
  "Dein DNS passt für {0}"
 ],
 "Tu PC usa la gráfica integrada": [
  "Your PC uses the integrated graphics",
  "O teu PC usa a gráfica integrada",
  "Ton PC utilise la puce graphique intégrée",
  "Dein PC nutzt die integrierte Grafik"
 ]
};
const read = (f) => { const raw = fs.readFileSync(f, 'utf8'); const bom = raw.charCodeAt(0) === 0xfeff; return [JSON.parse(bom ? raw.slice(1) : raw), bom]; };
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
  const f = path.join(dir, `${lang}.json`); const [d, bom] = read(f); let added = 0;
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`); if (d[es] !== tr[i]) { d[es] = tr[i]; added++; } }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d)); console.log(`${lang}: +${added}`);
}
