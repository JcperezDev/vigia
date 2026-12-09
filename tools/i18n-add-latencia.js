// Antes y después: FPS y latencia de drivers (en/pt/fr/de). Uso: node tools/i18n-add-latencia.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Nuevo en Juegos: «Antes y después». Compara tus propias partidas (FPS medios, 1 % y 0,1 % bajos) y mide la latencia de los drivers en microsegundos, con el driver que más tarda y qué hacer. Pide permiso de Windows solo al medir.": ["New in Games: \"Before and after\". Compare your own matches (average FPS, 1% and 0.1% lows) and measure driver latency in microseconds, with the slowest driver and what to do. It asks Windows for permission only when measuring.", "Novo em Jogos: «Antes e depois». Compare suas próprias partidas (FPS médios, 1 % e 0,1 % mais baixos) e meça a latência dos drivers em microssegundos, com o driver que mais demora e o que fazer. Pede permissão do Windows só ao medir.", "Nouveau dans Jeux : « Avant et après ». Comparez vos propres parties (FPS moyens, 1 % et 0,1 % les plus bas) et mesurez la latence des pilotes en microsecondes, avec le pilote le plus lent et quoi faire. Il demande l'autorisation de Windows seulement pendant la mesure.", "Neu unter Spiele: „Vorher und nachher“. Vergleich deine eigenen Runden (Durchschnitts-FPS, 1 % und 0,1 % Tiefs) und miss die Treiberlatenz in Mikrosekunden, mit dem langsamsten Treiber und was zu tun ist. Fragt Windows nur beim Messen nach Erlaubnis."],
 "{0} · {1} s · {2} ejecuciones · {3} de 1 ms o más": [
  "{0} · {1} s · {2} runs · {3} of 1 ms or more",
  "{0} · {1} s · {2} execuções · {3} de 1 ms ou mais",
  "{0} · {1} s · {2} exécutions · {3} de 1 ms ou plus",
  "{0} · {1} s · {2} Ausführungen · {3} ab 1 ms"
 ],
 "{0} µs de media · {1} µs de máximo": [
  "{0} µs average · {1} µs max",
  "{0} µs de média · {1} µs de máximo",
  "{0} µs en moyenne · {1} µs au maximum",
  "{0} µs im Schnitt · {1} µs maximal"
 ],
 "0,1 % bajos": [
  "0.1% lows",
  "0,1 % mais baixos",
  "0,1 % les plus bas",
  "0,1 % Tiefs"
 ],
 "0,1 % bajos:": [
  "0.1% lows:",
  "0,1 % mais baixos:",
  "0,1 % les plus bas :",
  "0,1 % Tiefs:"
 ],
 "1 % bajos": [
  "1% lows",
  "1 % mais baixos",
  "1 % les plus bas",
  "1 % Tiefs"
 ],
 "1 % bajos:": [
  "1% lows:",
  "1 % mais baixos:",
  "1 % les plus bas :",
  "1 % Tiefs:"
 ],
 "Actualiza el driver de audio de la placa.": [
  "Update the motherboard audio driver.",
  "Atualize o driver de áudio da placa-mãe.",
  "Mettez à jour le pilote audio de la carte mère.",
  "Aktualisiere den Audiotreiber des Mainboards."
 ],
 "Actualiza el driver de chipset de la placa.": [
  "Update the motherboard chipset driver.",
  "Atualize o driver de chipset da placa-mãe.",
  "Mettez à jour le pilote de chipset de la carte mère.",
  "Aktualisiere den Chipsatztreiber des Mainboards."
 ],
 "Actualiza el driver de gráficos de Intel.": [
  "Update the Intel graphics driver.",
  "Atualize o driver gráfico da Intel.",
  "Mettez à jour le pilote graphique Intel.",
  "Aktualisiere den Intel-Grafiktreiber."
 ],
 "Actualiza el driver de la tarjeta de red (Ethernet o Wi‑Fi).": [
  "Update the network card driver (Ethernet or Wi‑Fi).",
  "Atualize o driver da placa de rede (Ethernet ou Wi‑Fi).",
  "Mettez à jour le pilote de la carte réseau (Ethernet ou Wi‑Fi).",
  "Aktualisiere den Netzwerktreiber (Ethernet oder WLAN)."
 ],
 "Actualiza el driver de la tarjeta de red desde la web de la placa o del fabricante.": [
  "Update the network card driver from the motherboard or manufacturer website.",
  "Atualize o driver da placa de rede pelo site da placa-mãe ou do fabricante.",
  "Mettez à jour le pilote de la carte réseau depuis le site de la carte mère ou du fabricant.",
  "Aktualisiere den Netzwerktreiber von der Website des Mainboards oder des Herstellers."
 ],
 "Actualiza el driver del Wi‑Fi o juega por cable con el Wi‑Fi apagado.": [
  "Update the Wi‑Fi driver, or play wired with Wi‑Fi off.",
  "Atualize o driver do Wi‑Fi ou jogue no cabo com o Wi‑Fi desligado.",
  "Mettez à jour le pilote Wi‑Fi ou jouez en filaire avec le Wi‑Fi coupé.",
  "Aktualisiere den WLAN-Treiber oder spiel per Kabel mit ausgeschaltetem WLAN."
 ],
 "Actualiza la BIOS y el driver de chipset; prueba el plan de energía de alto rendimiento.": [
  "Update the BIOS and chipset driver; try the high performance power plan.",
  "Atualize a BIOS e o driver de chipset; teste o plano de energia de alto desempenho.",
  "Mettez à jour le BIOS et le pilote de chipset ; essayez le mode d'alimentation hautes performances.",
  "Aktualisiere BIOS und Chipsatztreiber; probier den Energiesparplan Höchstleistung."
 ],
 "Actualiza o reinstala el driver de AMD.": [
  "Update or reinstall the AMD driver.",
  "Atualize ou reinstale o driver da AMD.",
  "Mettez à jour ou réinstallez le pilote AMD.",
  "Aktualisiere oder installiere den AMD-Treiber neu."
 ],
 "Actualiza o reinstala el driver de NVIDIA (instalación limpia).": [
  "Update or reinstall the NVIDIA driver (clean install).",
  "Atualize ou reinstale o driver da NVIDIA (instalação limpa).",
  "Mettez à jour ou réinstallez le pilote NVIDIA (installation propre).",
  "Aktualisiere oder installiere den NVIDIA-Treiber neu (saubere Installation)."
 ],
 "Antes y después": [
  "Before and after",
  "Antes e depois",
  "Avant et après",
  "Vorher und nachher"
 ],
 "Audio": [
  "Audio",
  "Áudio",
  "Audio",
  "Audio"
 ],
 "Capa de hardware de Windows": [
  "Windows hardware layer",
  "Camada de hardware do Windows",
  "Couche matérielle de Windows",
  "Windows-Hardwareschicht"
 ],
 "Compara tus propias mediciones: la de abajo es tu referencia y el porcentaje dice cuánto cambió cada una desde ella. Todo sale de tu PC; aquí no hay números de ejemplo.": [
  "Compare your own measurements: the bottom one is your baseline and the percentage shows how much each changed from it. It all comes from your PC; there are no sample numbers here.",
  "Compare suas próprias medições: a de baixo é sua referência e a porcentagem mostra quanto cada uma mudou em relação a ela. Tudo vem do seu PC; aqui não há números de exemplo.",
  "Comparez vos propres mesures : celle du bas est votre référence et le pourcentage indique de combien chacune a changé par rapport à elle. Tout vient de votre PC ; il n'y a aucun chiffre d'exemple ici.",
  "Vergleich deine eigenen Messungen: Die unterste ist deine Referenz, der Prozentwert zeigt, wie stark sich jede davon unterscheidet. Alles stammt von deinem PC; hier gibt es keine Beispielzahlen."
 ],
 "Cuánto medir": [
  "How long to measure",
  "Quanto medir",
  "Durée de la mesure",
  "Wie lange messen"
 ],
 "Desconecta lo USB que no uses (RGB, hubs, mandos) y actualiza el chipset.": [
  "Unplug USB devices you don't use (RGB, hubs, controllers) and update the chipset.",
  "Desconecte os USB que você não usa (RGB, hubs, controles) e atualize o chipset.",
  "Débranchez l'USB que vous n'utilisez pas (RGB, hubs, manettes) et mettez à jour le chipset.",
  "Steck ungenutzte USB-Geräte ab (RGB, Hubs, Controller) und aktualisiere den Chipsatz."
 ],
 "Disco (NVMe o SATA)": [
  "Drive (NVMe or SATA)",
  "Disco (NVMe ou SATA)",
  "Disque (NVMe ou SATA)",
  "Laufwerk (NVMe oder SATA)"
 ],
 "Driver de Ethernet": [
  "Ethernet driver",
  "Driver de Ethernet",
  "Pilote Ethernet",
  "Ethernet-Treiber"
 ],
 "Driver de la gráfica AMD": [
  "AMD graphics driver",
  "Driver da placa de vídeo AMD",
  "Pilote de la carte graphique AMD",
  "AMD-Grafiktreiber"
 ],
 "Driver de la gráfica Intel": [
  "Intel graphics driver",
  "Driver gráfico da Intel",
  "Pilote graphique Intel",
  "Intel-Grafiktreiber"
 ],
 "Driver de la gráfica NVIDIA": [
  "NVIDIA graphics driver",
  "Driver da placa de vídeo NVIDIA",
  "Pilote de la carte graphique NVIDIA",
  "NVIDIA-Grafiktreiber"
 ],
 "Driver de Wi‑Fi": [
  "Wi‑Fi driver",
  "Driver de Wi‑Fi",
  "Pilote Wi‑Fi",
  "WLAN-Treiber"
 ],
 "Energía y placa (ACPI)": [
  "Power and motherboard (ACPI)",
  "Energia e placa-mãe (ACPI)",
  "Alimentation et carte mère (ACPI)",
  "Energie und Mainboard (ACPI)"
 ],
 "Es el propio Windows (reloj y tareas internas): normal que aparezca.": [
  "It's Windows itself (clock and internal tasks): normal to see it.",
  "É o próprio Windows (relógio e tarefas internas): normal aparecer.",
  "C'est Windows lui-même (horloge et tâches internes) : normal qu'il apparaisse.",
  "Das ist Windows selbst (Uhr und interne Aufgaben): normal, dass es auftaucht."
 ],
 "Es el tiempo que los drivers ocupan el procesador en cada DPC e interrupción, en microsegundos (µs), no en milisegundos.": [
  "It's the time drivers keep the processor busy in each DPC and interrupt, in microseconds (µs), not milliseconds.",
  "É o tempo que os drivers ocupam o processador em cada DPC e interrupção, em microssegundos (µs), não em milissegundos.",
  "C'est le temps pendant lequel les pilotes occupent le processeur à chaque DPC et interruption, en microsecondes (µs), pas en millisecondes.",
  "Das ist die Zeit, in der Treiber den Prozessor bei jedem DPC und Interrupt belegen, in Mikrosekunden (µs), nicht Millisekunden."
 ],
 "FPS medios": [
  "Average FPS",
  "FPS médios",
  "FPS moyens",
  "Durchschnitts-FPS"
 ],
 "FPS medios:": [
  "Average FPS:",
  "FPS médios:",
  "FPS moyens :",
  "Durchschnitts-FPS:"
 ],
 "Juego": [
  "Game",
  "Jogo",
  "Jeu",
  "Spiel"
 ],
 "la media del 1 % de fotogramas más lentos. Más alto suele ser más fluido y con menos bajones cuando hay mucha acción.": [
  "the average of the slowest 1% of frames. Higher usually means smoother play and fewer dips when fights get busy.",
  "a média do 1 % de quadros mais lentos. Mais alto costuma ser mais fluido e com menos quedas quando a ação aperta.",
  "la moyenne du 1 % d'images les plus lentes. Plus haut, c'est en général plus fluide, avec moins de chutes quand ça chauffe.",
  "der Schnitt der langsamsten 1 % der Bilder. Höher heißt meist flüssiger und weniger Einbrüche, wenn viel los ist."
 ],
 "Listo. La medición nueva está arriba.": [
  "Done. The new measurement is at the top.",
  "Pronto. A medição nova está em cima.",
  "Terminé. La nouvelle mesure est en haut.",
  "Fertig. Die neue Messung steht oben."
 ],
 "lo mismo con el 0,1 % más lento. Más alto es menos tirones fuertes.": [
  "the same for the slowest 0.1%. Higher means fewer hard stutters.",
  "o mesmo com o 0,1 % mais lento. Mais alto é menos travadas fortes.",
  "pareil pour le 0,1 % le plus lent. Plus haut, c'est moins de grosses saccades.",
  "dasselbe für die langsamsten 0,1 %. Höher heißt weniger harte Ruckler."
 ],
 "Lo usa otro driver por debajo; mira el siguiente de la lista.": [
  "Another driver uses it underneath; check the next one on the list.",
  "Outro driver o usa por baixo; veja o próximo da lista.",
  "Un autre pilote l'utilise en dessous ; regardez le suivant de la liste.",
  "Ein anderer Treiber nutzt ihn darunter; schau dir den nächsten in der Liste an."
 ],
 "los FPS en los que pasas la mayor parte de la partida.": [
  "the frame rate you spend most of the match at.",
  "os FPS em que você passa a maior parte da partida.",
  "les FPS auxquels vous passez l'essentiel de la partie.",
  "die Bildrate, bei der du die meiste Zeit der Runde bist."
 ],
 "Marco de drivers de Windows": [
  "Windows driver framework",
  "Estrutura de drivers do Windows",
  "Infrastructure de pilotes de Windows",
  "Windows-Treiberframework"
 ],
 "Máximo {0} µs · media {1} µs · {2} veces": [
  "Max {0} µs · average {1} µs · {2} times",
  "Máximo {0} µs · média {1} µs · {2} vezes",
  "Maximum {0} µs · moyenne {1} µs · {2} fois",
  "Maximal {0} µs · Schnitt {1} µs · {2}-mal"
 ],
 "Máximo total": [
  "Total max",
  "Máximo total",
  "Maximum total",
  "Gesamt max."
 ],
 "Máximo total más bajo:": [
  "Lower total max:",
  "Máximo total mais baixo:",
  "Maximum total plus bas :",
  "Niedrigeres Gesamt max.:"
 ],
 "Media total": [
  "Total avg",
  "Média total",
  "Moyenne totale",
  "Gesamt Ø"
 ],
 "Media total más baja:": [
  "Lower total avg:",
  "Média total mais baixa:",
  "Moyenne totale plus basse :",
  "Niedrigeres Gesamt Ø:"
 ],
 "Medir la latencia de drivers necesita permisos de administrador.": [
  "Measuring driver latency needs administrator rights.",
  "Medir a latência dos drivers precisa de permissões de administrador.",
  "Mesurer la latence des pilotes nécessite des droits d'administrateur.",
  "Zum Messen der Treiberlatenz braucht es Administratorrechte."
 ],
 "Medir latencia": [
  "Measure latency",
  "Medir latência",
  "Mesurer la latence",
  "Latenz messen"
 ],
 "menos picos bruscos cuando el PC tiene carga.": [
  "fewer sharp spikes when the PC is under load.",
  "menos picos bruscos quando o PC está com carga.",
  "moins de pics brusques quand le PC est chargé.",
  "weniger harte Spitzen unter Last."
 ],
 "menos retraso de drivers y el juego responde antes.": [
  "less driver delay, so the game responds sooner.",
  "menos atraso dos drivers e o jogo responde antes.",
  "moins de retard des pilotes, le jeu répond plus vite.",
  "weniger Treiberverzögerung, das Spiel reagiert früher."
 ],
 "Mide todo el PC, no un juego: Windows ya lleva la cuenta y Vigia solo la lee. Para comparar, mide en el mismo momento (en reposo o con el mismo juego abierto) y la misma duración.": [
  "It measures the whole PC, not a game: Windows already keeps count and Vigia just reads it. To compare, measure in the same situation (idle or with the same game open) and for the same length.",
  "Mede o PC inteiro, não um jogo: o Windows já faz a conta e o Vigia só a lê. Para comparar, meça na mesma situação (em repouso ou com o mesmo jogo aberto) e com a mesma duração.",
  "Ça mesure tout le PC, pas un jeu : Windows tient déjà le compte et Vigia ne fait que le lire. Pour comparer, mesurez dans la même situation (au repos ou avec le même jeu ouvert) et pendant la même durée.",
  "Gemessen wird der ganze PC, kein Spiel: Windows zählt ohnehin mit, Vigia liest es nur aus. Zum Vergleichen in derselben Lage (im Leerlauf oder mit demselben Spiel offen) und gleich lange messen."
 ],
 "Midiendo: {0} de {1} s. Usa el PC como siempre (o deja el juego abierto) mientras tanto.": [
  "Measuring: {0} of {1} s. Use the PC as usual (or leave the game open) meanwhile.",
  "Medindo: {0} de {1} s. Use o PC como sempre (ou deixe o jogo aberto) enquanto isso.",
  "Mesure : {0} sur {1} s. Utilisez le PC comme d'habitude (ou laissez le jeu ouvert) en attendant.",
  "Messe: {0} von {1} s. Nutz den PC derweil wie immer (oder lass das Spiel offen)."
 ],
 "Normal que aparezca; si es el peor, revisa BIOS y chipset.": [
  "Normal to see it; if it's the worst, check the BIOS and chipset.",
  "Normal aparecer; se for o pior, revise BIOS e chipset.",
  "Normal qu'il apparaisse ; s'il est le pire, vérifiez le BIOS et le chipset.",
  "Normal, dass es auftaucht; wenn es der schlimmste ist, prüf BIOS und Chipsatz."
 ],
 "Núcleo de Windows": [
  "Windows kernel",
  "Núcleo do Windows",
  "Noyau de Windows",
  "Windows-Kernel"
 ],
 "Núcleo gráfico de Windows": [
  "Windows graphics kernel",
  "Núcleo gráfico do Windows",
  "Noyau graphique de Windows",
  "Windows-Grafikkernel"
 ],
 "Qué comparar": [
  "What to compare",
  "O que comparar",
  "Que comparer",
  "Was vergleichen"
 ],
 "Qué driver tardó más en tu última medición": [
  "Which driver took longest in your last measurement",
  "Qual driver demorou mais na sua última medição",
  "Quel pilote a pris le plus de temps lors de votre dernière mesure",
  "Welcher Treiber bei deiner letzten Messung am längsten brauchte"
 ],
 "Red de Windows": [
  "Windows networking",
  "Rede do Windows",
  "Réseau de Windows",
  "Windows-Netzwerk"
 ],
 "Referencia": [
  "Baseline",
  "Referência",
  "Référence",
  "Referenz"
 ],
 "Salen del detector de tirones: mide igual antes y después (mismo juego, mismo modo, misma duración). Los juegos de Riot no se miden.": [
  "They come from the stutter detector: measure the same way before and after (same game, same mode, same length). Riot games aren't measured.",
  "Vêm do detector de travadas: meça igual antes e depois (mesmo jogo, mesmo modo, mesma duração). Os jogos da Riot não são medidos.",
  "Elles viennent du détecteur de saccades : mesurez pareil avant et après (même jeu, même mode, même durée). Les jeux Riot ne sont pas mesurés.",
  "Sie kommen vom Ruckler-Detektor: miss vorher und nachher gleich (gleiches Spiel, gleicher Modus, gleiche Dauer). Riot-Spiele werden nicht gemessen."
 ],
 "sin muestras": [
  "no samples",
  "sem amostras",
  "aucun échantillon",
  "keine Messwerte"
 ],
 "sin resultado": [
  "no result",
  "sem resultado",
  "aucun résultat",
  "kein Ergebnis"
 ],
 "Suele subir con el driver de la gráfica: actualízalo.": [
  "It usually rises with the graphics driver: update it.",
  "Costuma subir com o driver da placa de vídeo: atualize-o.",
  "Il monte souvent avec le pilote graphique : mettez-le à jour.",
  "Steigt meist mit dem Grafiktreiber: aktualisiere ihn."
 ],
 "Todavía no has medido la latencia. Pulsa «Medir latencia»: Windows pide permiso una vez.": [
  "You haven't measured latency yet. Press \"Measure latency\": Windows asks for permission once.",
  "Você ainda não mediu a latência. Toque em «Medir latência»: o Windows pede permissão uma vez.",
  "Vous n'avez pas encore mesuré la latence. Appuyez sur « Mesurer la latence » : Windows demande l'autorisation une fois.",
  "Du hast die Latenz noch nicht gemessen. Drück „Latenz messen“: Windows fragt einmal nach Erlaubnis."
 ],
 "Todavía no hay partidas medidas. Vigila una partida en el detector de tirones antes de optimizar: esa será tu referencia. Luego mide otra y compáralas aquí.": [
  "No matches measured yet. Watch a match with the stutter detector before optimizing: that will be your baseline. Then measure another and compare them here.",
  "Ainda não há partidas medidas. Acompanhe uma partida no detector de travadas antes de otimizar: essa será sua referência. Depois meça outra e compare aqui.",
  "Aucune partie mesurée pour l'instant. Surveillez une partie avec le détecteur de saccades avant d'optimiser : ce sera votre référence. Puis mesurez-en une autre et comparez-les ici.",
  "Noch keine Runden gemessen. Lass vor dem Optimieren eine Runde vom Ruckler-Detektor überwachen: Das ist deine Referenz. Dann miss eine weitere und vergleich sie hier."
 ],
 "Usar como referencia": [
  "Use as baseline",
  "Usar como referência",
  "Utiliser comme référence",
  "Als Referenz nehmen"
 ]
};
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
