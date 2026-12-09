'use strict';
// Novedades 0.21.22, segunda tanda (lo hecho desde el 25-nov). Orden: inglés, portugués, francés, alemán.
// Los textos de la interfaz que se citan («Lo que más consume», «Ver lo más grande», «No hay nada que
// actualizar.»…) se copian de la traducción que ya tiene cada idioma, no se vuelven a traducir.
// node.exe tools/i18n-add-0.21.22-b.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Ahora se llama Vigia: se ven los grados, cambias los Hz y los drivers se instalan solos": [
    "It's called Vigia now: temperatures show up, you change the Hz, and drivers install themselves",
    "Agora se chama Vigia: as temperaturas aparecem, você muda os Hz e os drivers se instalam sozinhos",
    "Ça s'appelle Vigia maintenant : les températures s'affichent, vous changez les Hz et les pilotes s'installent tout seuls",
    "Jetzt heißt es Vigia: Die Temperaturen sind da, du änderst die Hz, und die Treiber installieren sich selbst"
  ],
  "Monitor: en «Lo que más consume», cada fila tiene una x al final para cerrar ese programa. Pide dos toques y primero cierra por las buenas, para que puedas guardar; nunca ofrece cerrar Windows, los antitrampas ni Vigia.": [
    "Monitor: in «What's using the most», every row has an x at the end to close that program. It asks twice and first closes nicely so you can save; it never offers to close Windows, anti-cheats or Vigia.",
    "Monitor: em «O que mais consome», cada linha tem um x no final para fechar aquele programa. Pede dois toques e primeiro fecha com jeito, para você salvar; nunca oferece fechar o Windows, os anticheats nem o Vigia.",
    "Moniteur : dans « Ce qui consomme le plus », chaque ligne a une x au bout pour fermer ce programme. Il demande deux fois et ferme d'abord proprement, pour que vous puissiez enregistrer ; il ne propose jamais de fermer Windows, les anti-triche ni Vigia.",
    "Monitor: In «Was am meisten verbraucht» hat jede Zeile am Ende ein x, um das Programm zu schließen. Es fragt zweimal und schließt zuerst sanft, damit du speichern kannst; Windows, Anti-Cheats und Vigia werden nie angeboten."
  ],
  "El programa ahora se llama Vigia, sin el «PC»: la ventana, la bandeja, el instalador y los avisos.": [
    "The program is now called Vigia, without the «PC»: the window, the tray, the installer and the messages.",
    "O programa agora se chama Vigia, sem o «PC»: a janela, a bandeja, o instalador e os avisos.",
    "Le programme s'appelle maintenant Vigia, sans le « PC » : la fenêtre, la zone de notification, l'installateur et les messages.",
    "Das Programm heißt jetzt Vigia, ohne das «PC»: Fenster, Taskleiste, Installer und Meldungen."
  ],
  "Monitor: con dos versiones de Vigia instaladas, los grados ya no salen «N/D». Solo mide la copia que tienes abierta, y ahora Vigia lee el dato de la que está midiendo. «Reparar» solo sale cuando esa copia puede arreglarlo, avisa mientras trabaja y ya no se queda gris para siempre.": [
    "Monitor: with two Vigia versions installed, temperatures no longer show «N/D». Only the copy you have open measures them, and Vigia now reads the data from whichever one is measuring. «Repair» only shows up when that copy can really fix it, it tells you while it works, and it no longer stays greyed out forever.",
    "Monitor: com duas versões do Vigia instaladas, as temperaturas já não aparecem como «N/D». Só mede a cópia que você tem aberta, e agora o Vigia lê o dado da que está medindo. «Reparar» só aparece quando aquela cópia pode mesmo resolver, avisa enquanto trabalha e já não fica cinza para sempre.",
    "Moniteur : avec deux versions de Vigia installées, les températures n'affichent plus « N/D ». Seule la copie ouverte mesure, et Vigia lit maintenant la donnée de celle qui mesure. « Réparer » n'apparaît que si cette copie peut vraiment corriger, prévient pendant qu'il travaille et ne reste plus grisé pour toujours.",
    "Monitor: Mit zwei installierten Vigia-Versionen zeigen die Temperaturen kein «N/D» mehr. Nur die geöffnete Kopie misst, und Vigia liest jetzt den Wert von der, die gerade misst. «Reparieren» erscheint nur, wenn diese Kopie es wirklich beheben kann, sagt Bescheid, während es arbeitet, und bleibt nicht mehr für immer ausgegraut."
  ],
  "Resolución: ya puedes cambiar los Hz de la pantalla. Solo se ofrecen las frecuencias que tu pantalla da en esa resolución, y si solo hay una el desplegable no aparece. Cambiar solo la frecuencia ya no estira la imagen.": [
    "Resolution: you can now change your display's Hz. Only the refresh rates your display supports at that resolution are offered, and if there is just one the dropdown doesn't appear. Changing only the refresh rate no longer stretches the image.",
    "Resolução: agora você pode mudar os Hz da tela. Só são oferecidas as frequências que a sua tela aceita nessa resolução, e se houver apenas uma a lista não aparece. Mudar só a frequência já não estica a imagem.",
    "Résolution : vous pouvez maintenant changer les Hz de l'écran. Seules les fréquences que votre écran accepte à cette résolution sont proposées, et s'il n'y en a qu'une la liste n'apparaît pas. Changer seulement la fréquence n'étire plus l'image.",
    "Auflösung: Du kannst jetzt die Hz des Bildschirms ändern. Angeboten werden nur die Frequenzen, die dein Bildschirm bei dieser Auflösung schafft, und bei nur einer erscheint die Liste nicht. Nur die Frequenz zu ändern streckt das Bild nicht mehr."
  ],
  "Resolución: fuera la estimación de FPS. Vigia no los estaba midiendo, así que no los dice.": [
    "Resolution: the FPS estimate is gone. Vigia wasn't measuring them, so it doesn't claim them.",
    "Resolução: a estimativa de FPS saiu. O Vigia não estava medindo, então não fala deles.",
    "Résolution : l'estimation des FPS est retirée. Vigia ne les mesurait pas, donc il ne les annonce pas.",
    "Auflösung: Die FPS-Schätzung ist weg. Vigia hat sie nicht gemessen, also nennt es sie nicht."
  ],
  "Drivers: la instalación va por detrás, sin pantallas del fabricante. En NVIDIA se pregunta una vez si quieres solo el driver o también la NVIDIA App; en AMD es automático. Y cuando no hay nada nuevo, los tres dicen lo mismo: «No hay nada que actualizar».": [
    "Drivers: the install runs in the background, with no manufacturer screens. For NVIDIA you're asked once whether you want just the driver or the NVIDIA App too; for AMD it's automatic. And when there's nothing new, all three say the same thing: «Nothing to update».",
    "Drivers: a instalação roda por trás, sem telas do fabricante. Na NVIDIA você é perguntado uma vez se quer só o driver ou também o NVIDIA App; na AMD é automático. E quando não há nada novo, os três dizem o mesmo: «Não há nada para atualizar».",
    "Pilotes : l'installation se fait en arrière-plan, sans écrans du fabricant. Pour NVIDIA, on vous demande une fois si vous voulez seulement le pilote ou aussi NVIDIA App ; pour AMD, c'est automatique. Et quand il n'y a rien de neuf, les trois disent la même chose : « Rien à mettre à jour ».",
    "Treiber: Die Installation läuft im Hintergrund, ohne Hersteller-Fenster. Bei NVIDIA wirst du einmal gefragt, ob du nur den Treiber oder auch die NVIDIA App willst; bei AMD geht es automatisch. Und wenn es nichts Neues gibt, sagen alle drei dasselbe: «Es gibt nichts zu aktualisieren»."
  ],
  "Drivers: ya no se da por cancelado un driver que sí entró. Vigia espera a que termine el instalador de verdad y vuelve a leer la versión, en vez de fiarse del proceso que abrió.": [
    "Drivers: a driver that did install is no longer reported as cancelled. Vigia waits for the real installer to finish and reads the version again, instead of trusting the process it launched.",
    "Drivers: um driver que entrou já não é dado como cancelado. O Vigia espera o instalador real terminar e lê a versão de novo, em vez de confiar no processo que abriu.",
    "Pilotes : un pilote qui s'est bien installé n'est plus annoncé comme annulé. Vigia attend la fin du vrai installateur et relit la version, au lieu de se fier au processus qu'il a lancé.",
    "Treiber: Ein Treiber, der installiert wurde, gilt nicht mehr als abgebrochen. Vigia wartet, bis der echte Installer fertig ist, und liest die Version neu, statt dem gestarteten Prozess zu glauben."
  ],
  "BIOS: si tu placa no deja guardar un ajuste desde Windows, Vigia lo dice y te guía hasta la BIOS, en vez de darlo por hecho.": [
    "BIOS: if your board won't let a setting be saved from Windows, Vigia says so and walks you to the BIOS, instead of taking it for granted.",
    "BIOS: se a sua placa não deixa salvar um ajuste pelo Windows, o Vigia diz isso e te leva até a BIOS, em vez de dar como feito.",
    "BIOS : si votre carte ne laisse pas enregistrer un réglage depuis Windows, Vigia le dit et vous guide jusqu'au BIOS, au lieu de le considérer comme fait.",
    "BIOS: Wenn dein Board eine Einstellung nicht aus Windows speichern lässt, sagt Vigia es und führt dich ins BIOS, statt es als erledigt zu verbuchen."
  ],
  "Red: la prueba de velocidad mide contra servidores cercanos de tu proveedor y te dice contra cuál midió.": [
    "Network: the speed test measures against nearby servers from your provider and tells you which one it used.",
    "Rede: o teste de velocidade mede contra servidores próximos do seu provedor e diz contra qual mediu.",
    "Réseau : le test de vitesse mesure contre des serveurs proches de votre fournisseur et indique lequel il a utilisé.",
    "Netzwerk: Der Geschwindigkeitstest misst gegen nahe Server deines Anbieters und sagt, gegen welchen."
  ],
  "Inicio de Windows: buscador por nombre, salen también las apps de la Microsoft Store, y las entradas de programas que ya no existen se ven y se pueden quitar.": [
    "Windows startup: search by name, Microsoft Store apps show up too, and entries for programs that no longer exist are visible and can be removed.",
    "Inicialização do Windows: busca por nome, os apps da Microsoft Store também aparecem, e as entradas de programas que já não existem ficam visíveis e podem ser removidas.",
    "Démarrage de Windows : recherche par nom, les applications du Microsoft Store apparaissent aussi, et les entrées de programmes qui n'existent plus sont visibles et peuvent être supprimées.",
    "Windows-Start: Suche nach Namen, Apps aus dem Microsoft Store erscheinen auch, und Einträge von Programmen, die es nicht mehr gibt, sind sichtbar und lassen sich entfernen."
  ],
  "Apps: el buscador encuentra en las dos pestañas. Si lo que buscas está en la otra, te lo dice y te lleva allí sin perder lo escrito.": [
    "Apps: the search finds things in both tabs. If what you're looking for is in the other one, Vigia tells you and takes you there without losing what you typed.",
    "Apps: a busca encontra nas duas abas. Se o que você procura está na outra, o Vigia avisa e te leva até lá sem perder o que você digitou.",
    "Apps : la recherche trouve dans les deux onglets. Si ce que vous cherchez est dans l'autre, Vigia le dit et vous y emmène sans perdre ce que vous avez tapé.",
    "Apps: Die Suche findet in beiden Registern. Liegt das Gesuchte im anderen, sagt Vigia es und bringt dich hin, ohne das Getippte zu verlieren."
  ],
  "Limpieza: fuera «Ver lo más grande» y «Se mide al limpiar». Cuando el tamaño no se puede saber, el hueco se queda vacío y la línea de debajo explica por qué.": [
    "Cleanup: «See the largest items» and «Measured when cleaning» are gone. When the size can't be known, the slot stays empty and the line below explains why.",
    "Limpeza: «Ver os maiores» e «Medido ao limpar» saíram. Quando o tamanho não pode ser sabido, o espaço fica vazio e a linha de baixo explica por quê.",
    "Nettoyage : « Voir les plus volumineux » et « Mesuré au nettoyage » sont retirés. Quand la taille ne peut pas être connue, l'emplacement reste vide et la ligne du dessous explique pourquoi.",
    "Bereinigung: «Die größten anzeigen» und «Wird beim Bereinigen gemessen» sind weg. Wenn die Größe nicht zu ermitteln ist, bleibt das Feld leer, und die Zeile darunter erklärt warum."
  ],
  "Juegos: en Valorant y League, Vigia pone las dos opciones de Windows que sí ayudan (van por la ruta del .exe, no tocan el juego ni el antitrampas) y deja en paz la prioridad de la gráfica.": [
    "Games: in Valorant and League, Vigia sets the two Windows options that do help (they work by .exe path and don't touch the game or the anti-cheat) and leaves the graphics card preference alone.",
    "Jogos: no Valorant e no League, o Vigia põe as duas opções do Windows que ajudam (vão pelo caminho do .exe e não tocam no jogo nem no anticheat) e deixa a prioridade da placa de vídeo em paz.",
    "Jeux : dans Valorant et League, Vigia applique les deux options de Windows qui aident vraiment (elles passent par le chemin du .exe et ne touchent ni au jeu ni à l'anti-triche) et laisse tranquille la préférence de carte graphique.",
    "Spiele: In Valorant und League setzt Vigia die zwei Windows-Optionen, die wirklich helfen (sie gehen über den .exe-Pfad und berühren weder Spiel noch Anti-Cheat), und lässt die Grafikkarten-Priorität in Ruhe."
  ],
  "Monitor: cerrar un programa desde la tabla ya no es una pelea. Mientras tienes el ratón o el teclado dentro, las filas se quedan quietas y el orden nuevo entra cuando sales.": [
    "Monitor: closing a program from the table is no longer a fight. While your mouse or keyboard is inside, the rows stay still, and the new order comes in when you leave.",
    "Monitor: fechar um programa pela tabela já não é uma briga. Enquanto o mouse ou o teclado está dentro, as linhas ficam paradas, e a nova ordem entra quando você sai.",
    "Moniteur : fermer un programme depuis le tableau n'est plus un combat. Tant que la souris ou le clavier est dedans, les lignes restent immobiles, et le nouvel ordre arrive quand vous sortez.",
    "Monitor: Ein Programm aus der Tabelle zu schließen ist kein Kampf mehr. Solange Maus oder Tastatur darin sind, bleiben die Zeilen stehen, und die neue Reihenfolge kommt, wenn du rausgehst."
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
