// Textos del panel «Equipo». Uso: node tools/i18n-add-equipo.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "{0} vías": [
  "{0}-way",
  "{0} vias",
  "{0} voies",
  "{0}-fach"
 ],
 "Caché": [
  "Cache",
  "Cache",
  "Cache",
  "Cache"
 ],
 "Canal": [
  "Channel",
  "Canal",
  "Canal",
  "Kanal"
 ],
 "Cierra el juego para medir: compartiría el procesador y el resultado no valdría.": [
  "Close the game to measure: it would share the processor and the result wouldn't be valid.",
  "Feche o jogo para medir: ele dividiria o processador e o resultado não valeria.",
  "Ferme le jeu pour mesurer : il partagerait le processeur et le résultat ne vaudrait rien.",
  "Schließ das Spiel, um zu messen: Es würde sich den Prozessor teilen und das Ergebnis wäre wertlos."
 ],
 "CL{0} ({1})": [
  "CL{0} ({1})",
  "CL{0} ({1})",
  "CL{0} ({1})",
  "CL{0} ({1})"
 ],
 "Cuándo": [
  "When",
  "Quando",
  "Quand",
  "Wann"
 ],
 "de fábrica": [
  "factory",
  "de fábrica",
  "d'usine",
  "ab Werk"
 ],
 "De fábrica (JEDEC)": [
  "Factory (JEDEC)",
  "De fábrica (JEDEC)",
  "D'usine (JEDEC)",
  "Ab Werk (JEDEC)"
 ],
 "Dos (dual)": [
  "Two (dual)",
  "Dois (dual)",
  "Deux (dual)",
  "Zwei (Dual)"
 ],
 "Driver": [
  "Driver",
  "Driver",
  "Pilote",
  "Treiber"
 ],
 "El mismo cálculo, primero en un hilo y luego en todos, 3 s cada uno. Sirve para comparar este PC consigo mismo (antes y después de un cambio); no se compara con otros programas. Con un juego abierto no se mide.": [
  "The same calculation, first on one thread and then on all of them, 3 s each. It's for comparing this PC with itself (before and after a change); it isn't comparable with other programs. It doesn't run with a game open.",
  "O mesmo cálculo, primeiro em uma thread e depois em todas, 3 s cada. Serve para comparar este PC com ele mesmo (antes e depois de uma mudança); não se compara com outros programas. Com um jogo aberto não mede.",
  "Le même calcul, d'abord sur un thread puis sur tous, 3 s chacun. Ça sert à comparer ce PC avec lui-même (avant et après un changement) ; ce n'est pas comparable avec d'autres programmes. Avec un jeu ouvert, rien n'est mesuré.",
  "Dieselbe Rechnung, erst auf einem Thread, dann auf allen, je 3 s. Damit vergleichst du diesen PC mit sich selbst (vor und nach einer Änderung); mit anderen Programmen ist es nicht vergleichbar. Mit offenem Spiel wird nicht gemessen."
 ],
 "El servicio no publicó el SPD de los módulos.": [
  "The service didn't publish the modules' SPD.",
  "O serviço não publicou o SPD dos módulos.",
  "Le service n'a pas publié le SPD des modules.",
  "Der Dienst hat das SPD der Module nicht veröffentlicht."
 ],
 "Equipo": [
  "System",
  "Computador",
  "Ordinateur",
  "System"
 ],
 "Esta versión no trae Sensores de Vigia.": [
  "This version doesn't include Vigia Sensors.",
  "Esta versão não traz os Sensores do Vigia.",
  "Cette version n'inclut pas les Capteurs de Vigia.",
  "Diese Version enthält die Vigia-Sensoren nicht."
 ],
 "Familia · modelo · revisión": [
  "Family · model · stepping",
  "Família · modelo · revisão",
  "Famille · modèle · révision",
  "Familie · Modell · Stepping"
 ],
 "Fecha": [
  "Date",
  "Data",
  "Date",
  "Datum"
 ],
 "Fecha del driver": [
  "Driver date",
  "Data do driver",
  "Date du pilote",
  "Treiberdatum"
 ],
 "Gráfica": [
  "Graphics",
  "Placa de vídeo",
  "Carte graphique",
  "Grafikkarte"
 ],
 "Hilos": [
  "Threads",
  "Threads",
  "Threads",
  "Threads"
 ],
 "Instrucciones": [
  "Instructions",
  "Instruções",
  "Instructions",
  "Befehlssätze"
 ],
 "Leer otra vez": [
  "Read again",
  "Ler de novo",
  "Relire",
  "Neu lesen"
 ],
 "Leído de la propia RAM por Sensores de Vigia, sin escribir nada. «?» = ese dato no se pudo leer. En negrita, el perfil que coincide con la velocidad de ahora.": [
  "Read from the RAM itself by Vigia Sensors, without writing anything. “?” = that value couldn't be read. In bold, the profile that matches the current speed.",
  "Lido da própria RAM pelos Sensores do Vigia, sem escrever nada. «?» = esse dado não pôde ser lido. Em negrito, o perfil que bate com a velocidade atual.",
  "Lu dans la RAM elle-même par les Capteurs de Vigia, sans rien écrire. « ? » = cette donnée n'a pas pu être lue. En gras, le profil qui correspond à la vitesse actuelle.",
  "Von den Vigia-Sensoren direkt aus dem RAM gelesen, ohne etwas zu schreiben. „?“ = dieser Wert ließ sich nicht lesen. Fett: das Profil, das zur aktuellen Geschwindigkeit passt."
 ],
 "Leyendo el equipo…": [
  "Reading the system…",
  "Lendo o computador…",
  "Lecture de l'ordinateur…",
  "System wird gelesen…"
 ],
 "Los timings son los del perfil guardado en la RAM que coincide con la velocidad de ahora. Si los cambiaste a mano en la BIOS, Windows no deja ver los nuevos.": [
  "These are the timings of the profile stored in the RAM that matches the current speed. If you changed them by hand in the BIOS, Windows doesn't let you see the new ones.",
  "Os timings são os do perfil gravado na RAM que bate com a velocidade atual. Se você mudou à mão na BIOS, o Windows não deixa ver os novos.",
  "Ce sont les timings du profil enregistré dans la RAM qui correspond à la vitesse actuelle. Si tu les as changés à la main dans le BIOS, Windows ne laisse pas voir les nouveaux.",
  "Das sind die Timings des im RAM gespeicherten Profils, das zur aktuellen Geschwindigkeit passt. Wenn du sie im BIOS von Hand geändert hast, lässt Windows die neuen nicht sehen."
 ],
 "M/s = millones de vueltas del cálculo por segundo. Más es mejor.": [
  "M/s = millions of calculation loops per second. Higher is better.",
  "M/s = milhões de voltas do cálculo por segundo. Mais é melhor.",
  "M/s = millions de tours du calcul par seconde. Plus c'est haut, mieux c'est.",
  "M/s = Millionen Rechendurchläufe pro Sekunde. Mehr ist besser."
 ],
 "Medir ahora": [
  "Measure now",
  "Medir agora",
  "Mesurer maintenant",
  "Jetzt messen"
 ],
 "Memoria de vídeo": [
  "Video memory",
  "Memória de vídeo",
  "Mémoire vidéo",
  "Grafikspeicher"
 ],
 "Modelo": [
  "Model",
  "Modelo",
  "Modèle",
  "Modell"
 ],
 "Módulo": [
  "Module",
  "Módulo",
  "Module",
  "Modul"
 ],
 "Módulos": [
  "Modules",
  "Módulos",
  "Modules",
  "Module"
 ],
 "Ningún perfil de la RAM coincide con la velocidad de ahora: los timings los fijó la BIOS y Windows no los deja leer.": [
  "No RAM profile matches the current speed: the BIOS set the timings and Windows doesn't let them be read.",
  "Nenhum perfil da RAM bate com a velocidade atual: os timings foram definidos pela BIOS e o Windows não deixa lê-los.",
  "Aucun profil de la RAM ne correspond à la vitesse actuelle : le BIOS a fixé les timings et Windows ne permet pas de les lire.",
  "Kein RAM-Profil passt zur aktuellen Geschwindigkeit: Das BIOS hat die Timings gesetzt, und Windows lässt sie nicht auslesen."
 ],
 "Nombre": [
  "Name",
  "Nome",
  "Nom",
  "Name"
 ],
 "Pantalla en esta salida": [
  "Display on this output",
  "Tela nesta saída",
  "Écran sur cette sortie",
  "Bildschirm an diesem Ausgang"
 ],
 "Perfil": [
  "Profile",
  "Perfil",
  "Profil",
  "Profil"
 ],
 "Procesador": [
  "Processor",
  "Processador",
  "Processeur",
  "Prozessor"
 ],
 "Prueba de velocidad del procesador": [
  "Processor speed test",
  "Teste de velocidade do processador",
  "Test de vitesse du processeur",
  "Prozessor-Geschwindigkeitstest"
 ],
 "Qué hay dentro, leído de Windows y de la propia RAM. Lo que no se puede leer sale como N/D.": [
  "What's inside, read from Windows and from the RAM itself. Anything that can't be read shows as N/D.",
  "O que tem dentro, lido do Windows e da própria RAM. O que não dá para ler aparece como N/D.",
  "Ce qu'il y a dedans, lu depuis Windows et la RAM elle-même. Ce qui ne peut pas être lu s'affiche N/D.",
  "Was drinsteckt, gelesen aus Windows und direkt aus dem RAM. Was sich nicht lesen lässt, steht als N/D da."
 ],
 "Revisión": [
  "Revision",
  "Revisão",
  "Révision",
  "Revision"
 ],
 "Sensores de Vigia no publicó datos de la RAM.": [
  "Vigia Sensors didn't publish RAM data.",
  "Os Sensores do Vigia não publicaram dados da RAM.",
  "Les Capteurs de Vigia n'ont pas publié de données de RAM.",
  "Die Vigia-Sensoren haben keine RAM-Daten veröffentlicht."
 ],
 "Tamaño": [
  "Size",
  "Tamanho",
  "Taille",
  "Größe"
 ],
 "Timings": [
  "Timings",
  "Timings",
  "Timings",
  "Timings"
 ],
 "Tipo": [
  "Type",
  "Tipo",
  "Type",
  "Typ"
 ],
 "Todavía no has medido.": [
  "You haven't measured yet.",
  "Você ainda não mediu.",
  "Tu n'as pas encore mesuré.",
  "Du hast noch nicht gemessen."
 ],
 "Todos los hilos": [
  "All threads",
  "Todas as threads",
  "Tous les threads",
  "Alle Threads"
 ],
 "Un hilo": [
  "One thread",
  "Uma thread",
  "Un thread",
  "Ein Thread"
 ],
 "Uno (single)": [
  "One (single)",
  "Um (single)",
  "Un (single)",
  "Einer (Single)"
 ],
 "Velocidad ahora": [
  "Speed now",
  "Velocidade agora",
  "Vitesse actuelle",
  "Geschwindigkeit jetzt"
 ],
 "Velocidad base": [
  "Base speed",
  "Velocidade base",
  "Vitesse de base",
  "Basistakt"
 ],
 "Versión": [
  "Version",
  "Versão",
  "Version",
  "Version"
 ],
 "Windows no informó ninguna gráfica.": [
  "Windows didn't report any graphics card.",
  "O Windows não informou nenhuma placa de vídeo.",
  "Windows n'a signalé aucune carte graphique.",
  "Windows hat keine Grafikkarte gemeldet."
 ],
 "Ya se está midiendo.": [
  "Already measuring.",
  "Já está medindo.",
  "Mesure déjà en cours.",
  "Es wird schon gemessen."
 ],
 "Zócalo": [
  "Socket",
  "Soquete",
  "Socket",
  "Sockel"
 ]
};
const SAME = ["· {0} Hz", "{0} GHz", "{0}{1} tRAS", "{0}{1} tRCD", "{0}{1} tRP", "Capacity", "Default string", "gm-tbl hw-wide", "None", "Not Specified", "System manufacturer", "System Product Name", "Timing|tAA (CAS Latency Time)", "Timing|tCKAVGmin (Minimum Cycle Time)", "To Be Filled By O.E.M.", "Unknown"];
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
