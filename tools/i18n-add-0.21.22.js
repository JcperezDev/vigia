'use strict';
// Novedades 0.21.22. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.22.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "La temperatura vuelve a verse y puedes cerrar lo que más consume": [
    "Temperature is back, and you can close what's using the most",
    "A temperatura volta a aparecer e você pode fechar o que mais consome",
    "La température revient, et vous pouvez fermer ce qui consomme le plus",
    "Die Temperatur ist zurück, und du kannst schließen, was am meisten verbraucht"
  ],
  "Monitor: la temperatura del procesador y de la memoria ya no salen «N/D» cuando Vigia va como administrador. El programa y su servicio se peleaban por el mismo sensor y el que llegaba segundo se quedaba sin grados; ahora se pasan el dato.": [
    "Monitor: CPU and memory temperature no longer show «N/D» when Vigia runs as administrator. The app and its service were fighting over the same sensor and whoever came second got no degrees; now they share the reading.",
    "Monitor: a temperatura do processador e da memória já não aparecem como «N/D» quando o Vigia roda como administrador. O programa e o serviço disputavam o mesmo sensor e quem chegava depois ficava sem graus; agora o dado é compartilhado.",
    "Moniteur : la température du processeur et de la mémoire n'affichent plus « N/D » quand Vigia tourne en administrateur. Le programme et son service se disputaient le même capteur et le second arrivé n'avait pas de degrés ; ils se passent maintenant la mesure.",
    "Monitor: Die Temperatur von Prozessor und Speicher zeigt nicht mehr «N/D», wenn Vigia als Administrator läuft. App und Dienst stritten um denselben Sensor, und wer zweiter kam, bekam keine Grad; jetzt teilen sie den Messwert."
  ],
  "Monitor: en «Lo que más consume», cada programa tiene su botón «Cerrar». Pide dos pulsaciones y primero cierra por las buenas, para que puedas guardar; nunca ofrece cerrar Windows, los antitrampas ni Vigia.": [
    "Monitor: in «What's using the most», every program now has its «Close» button. It asks twice and first closes nicely so you can save; it never offers to close Windows, anti-cheats or Vigia.",
    "Monitor: em «O que mais consome», cada programa tem o seu botão «Fechar». Pede dois cliques e primeiro fecha com jeito, para você salvar; nunca oferece fechar o Windows, os anticheats nem o Vigia.",
    "Moniteur : dans « Ce qui consomme le plus », chaque programme a son bouton « Fermer ». Il demande deux clics et ferme d'abord proprement, pour que vous puissiez enregistrer ; il ne propose jamais de fermer Windows, les anti-triche ou Vigia.",
    "Monitor: In «Was am meisten verbraucht» hat jedes Programm seinen «Schließen»-Knopf. Er fragt zweimal und schließt zuerst sanft, damit du speichern kannst; Windows, Anti-Cheats und Vigia bietet er nie an."
  ],
  "Monitor: la gráfica «Temperatura y carga» ya no empieza con medio panel vacío; el eje se ajusta a los segundos que llevas midiendo.": [
    "Monitor: the «Temperature and load» chart no longer starts with half the panel empty; the axis fits the seconds you have measured.",
    "Monitor: o gráfico «Temperatura e carga» já não começa com meio painel vazio; o eixo se ajusta aos segundos já medidos.",
    "Moniteur : le graphique « Température et charge » ne démarre plus avec la moitié du panneau vide ; l'axe s'ajuste aux secondes déjà mesurées.",
    "Monitor: Das Diagramm «Temperatur und Last» beginnt nicht mehr mit halb leerer Fläche; die Achse passt sich den schon gemessenen Sekunden an."
  ],
  "Limpieza: lo que lleva más de 30 días en Descargas se puede mandar a la Papelera. Viene sin marcar, ves la lista antes y son tus archivos: se recuperan de la Papelera.": [
    "Cleanup: whatever has been sitting in Downloads for more than 30 days can go to the Recycle Bin. It comes unchecked, you see the list first, and they are your files: you can get them back from the Recycle Bin.",
    "Limpeza: o que está há mais de 30 dias em Downloads pode ir para a Lixeira. Vem desmarcado, você vê a lista antes e são os seus arquivos: dá para recuperar da Lixeira.",
    "Nettoyage : ce qui traîne depuis plus de 30 jours dans Téléchargements peut aller à la Corbeille. C'est décoché, vous voyez la liste avant, et ce sont vos fichiers : récupérables depuis la Corbeille.",
    "Bereinigung: Was länger als 30 Tage in Downloads liegt, kann in den Papierkorb. Es ist nicht angehakt, du siehst vorher die Liste, und es sind deine Dateien: aus dem Papierkorb holbar."
  ],
  "Configuración: «Datos de uso». Una vez al día Vigia envía, sin tu nombre, qué funciones usas, tu Windows y su versión, y el error si algo falla. Lo apagas cuando quieras y puedes ver exactamente lo que sale.": [
    "Settings: «Usage data». Once a day Vigia sends, without your name, which features you use, your Windows and its version, and the error if something fails. You can turn it off whenever you want and see exactly what goes out.",
    "Configurações: «Dados de uso». Uma vez por dia o Vigia envia, sem o seu nome, quais funções você usa, o seu Windows e a versão dele, e o erro se algo falhar. Você desliga quando quiser e pode ver exatamente o que sai.",
    "Paramètres : « Données d'usage ». Une fois par jour Vigia envoie, sans votre nom, les fonctions que vous utilisez, votre Windows et sa version, et l'erreur si quelque chose échoue. Vous pouvez le couper quand vous voulez et voir exactement ce qui sort.",
    "Einstellungen: «Nutzungsdaten». Einmal am Tag sendet Vigia ohne deinen Namen, welche Funktionen du nutzt, dein Windows und seine Version, und den Fehler, wenn etwas schiefgeht. Du kannst es jederzeit ausschalten und genau sehen, was rausgeht."
  ],
  "Juegos: fuera el «Detector de tirones» y el «Antes y después»; cargaban de forma rara.": [
    "Games: the «Stutter detector» and «Before and after» panels are gone; they loaded in a strange way.",
    "Jogos: saíram os painéis «Detector de travamentos» e «Antes e depois»; carregavam de forma estranha.",
    "Jeux : les panneaux « Détecteur de saccades » et « Avant et après » sont retirés ; ils se chargeaient de façon bizarre.",
    "Spiele: Die Bereiche «Ruckler-Erkennung» und «Vorher und nachher» sind weg; sie haben sich seltsam geladen."
  ],
  "Apps: cuando una desinstalación sale limpia ya no aparece el panel «Restos quitados» vacío.": [
    "Apps: when an uninstall comes out clean, the empty «Leftovers removed» panel no longer appears.",
    "Apps: quando a desinstalação sai limpa, o painel «Restos removidos» vazio já não aparece.",
    "Apps : quand une désinstallation est propre, le panneau « Restes supprimés » vide n'apparaît plus.",
    "Apps: Wenn eine Deinstallation sauber verläuft, erscheint das leere Feld «Reste entfernt» nicht mehr."
  ],
  "Modo juego: el resumen que se copia dice qué valor se leyó y de qué cuenta de Windows, para poder comprobar un «Apagado» que no cuadra.": [
    "Game Mode: the summary you copy says which value was read and from which Windows account, so an «Off» that doesn't add up can be checked.",
    "Modo de jogo: o resumo copiado diz qual valor foi lido e de qual conta do Windows, para poder checar um «Desligado» que não faz sentido.",
    "Mode Jeu : le résumé copié indique quelle valeur a été lue et depuis quel compte Windows, pour vérifier un « Désactivé » qui ne colle pas.",
    "Spielmodus: Die kopierte Zusammenfassung sagt, welcher Wert gelesen wurde und aus welchem Windows-Konto, damit ein «Aus», das nicht passt, geprüft werden kann."
  ]
};
const known = new Set();
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en changelog.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
