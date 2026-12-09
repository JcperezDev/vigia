// Ajustes del driver de NVIDIA en Juegos (0.21.9) en en/pt/fr/de. Uso: node tools/i18n-add-0219-nvidia.js
// No pisa traducciones que ya existan (palabras sueltas como «Normal» o «Calidad» ya se usan en otras pantallas).
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Tarjeta gráfica NVIDIA": ["NVIDIA graphics card", "Placa de vídeo NVIDIA", "Carte graphique NVIDIA", "NVIDIA-Grafikkarte"],
  "Buscar driver nuevo": ["Look for a new driver", "Procurar driver novo", "Chercher un nouveau pilote", "Neuen Treiber suchen"],
  "Los ajustes 3D globales del driver, los mismos del Panel de control de NVIDIA. Cambias solo lo que elijas y Vigia guarda antes cómo estaba.": ["The driver's global 3D settings, the same ones as in the NVIDIA Control Panel. You only change what you pick, and Vigia saves how it was first.", "Os ajustes 3D globais do driver, os mesmos do Painel de controle da NVIDIA. Você muda só o que escolher e o Vigia guarda antes como estava.", "Les réglages 3D globaux du pilote, les mêmes que dans le Panneau de configuration NVIDIA. Tu ne changes que ce que tu choisis, et Vigia garde d’abord l’état d’avant.", "Die globalen 3D-Einstellungen des Treibers, dieselben wie in der NVIDIA-Systemsteuerung. Du änderst nur, was du auswählst, und Vigia speichert vorher, wie es war."],
  "Leyendo el driver…": ["Reading the driver…", "Lendo o driver…", "Lecture du pilote…", "Treiber wird gelesen…"],
  "Elegir los de jugar": ["Pick the gaming ones", "Escolher os de jogar", "Choisir ceux pour jouer", "Die fürs Spielen wählen"],
  "Aplicar cambios": ["Apply changes", "Aplicar mudanças", "Appliquer les changements", "Änderungen anwenden"],
  "Aplicar 1 cambio": ["Apply 1 change", "Aplicar 1 mudança", "Appliquer 1 changement", "1 Änderung anwenden"],
  "Aplicar {0} cambios": ["Apply {0} changes", "Aplicar {0} mudanças", "Appliquer {0} changements", "{0} Änderungen anwenden"],
  "Todo de fábrica": ["All factory", "Tudo de fábrica", "Tout d’usine", "Alles auf Werkseinstellung"],
  "Volver a fábrica": ["Back to factory", "Voltar ao de fábrica", "Revenir à l’usine", "Auf Werkseinstellung"],
  "Aplicando…": ["Applying…", "Aplicando…", "Application…", "Wird angewendet…"],
  "Volviendo…": ["Reverting…", "Voltando…", "Retour…", "Wird zurückgesetzt…"],
  "1 cambiado de fábrica": ["1 changed from factory", "1 alterado de fábrica", "1 modifié par rapport à l’usine", "1 von Werkseinstellung geändert"],
  "{0} cambiados de fábrica": ["{0} changed from factory", "{0} alterados de fábrica", "{0} modifiés par rapport à l’usine", "{0} von Werkseinstellung geändert"],
  "Cambiado: no es el valor de fábrica": ["Changed: not the factory value", "Alterado: não é o valor de fábrica", "Modifié : ce n’est pas la valeur d’usine", "Geändert: nicht der Werkswert"],
  "Marcados. Revisa y pulsa Aplicar: hasta entonces no cambia nada.": ["Marked. Check them and press Apply: nothing changes until then.", "Marcados. Revise e clique em Aplicar: até lá nada muda.", "Cochés. Vérifie et appuie sur Appliquer : rien ne change d’ici là.", "Markiert. Prüfe sie und klicke auf Anwenden: Bis dahin ändert sich nichts."],
  "Ya tienes los de jugar.": ["You already have the gaming ones.", "Você já tem os de jogar.", "Tu as déjà ceux pour jouer.", "Du hast schon die fürs Spielen."],
  "Ya está todo de fábrica.": ["Everything is already factory.", "Já está tudo de fábrica.", "Tout est déjà d’usine.", "Alles ist schon auf Werkseinstellung."],
  "Vuelve 1 ajuste a como lo trae el driver de NVIDIA. Vigia guarda antes cómo está, por si quieres volver.": ["1 setting goes back to how the NVIDIA driver ships it. Vigia saves how it is first, in case you want to go back.", "1 ajuste volta a como vem no driver da NVIDIA. O Vigia guarda antes como está, caso queira voltar.", "1 réglage revient à la valeur du pilote NVIDIA. Vigia garde d’abord l’état actuel, au cas où tu voudrais revenir.", "1 Einstellung kehrt zum Auslieferungszustand des NVIDIA-Treibers zurück. Vigia speichert vorher den jetzigen Stand, falls du zurück willst."],
  "Vuelven {0} ajustes a como los trae el driver de NVIDIA. Vigia guarda antes cómo están, por si quieres volver.": ["{0} settings go back to how the NVIDIA driver ships them. Vigia saves how they are first, in case you want to go back.", "{0} ajustes voltam a como vêm no driver da NVIDIA. O Vigia guarda antes como estão, caso queira voltar.", "{0} réglages reviennent aux valeurs du pilote NVIDIA. Vigia garde d’abord l’état actuel, au cas où tu voudrais revenir.", "{0} Einstellungen kehren zum Auslieferungszustand des NVIDIA-Treibers zurück. Vigia speichert vorher den jetzigen Stand, falls du zurück willst."],
  "No se pudieron leer los ajustes del driver: {0}": ["Couldn't read the driver settings: {0}", "Não foi possível ler os ajustes do driver: {0}", "Impossible de lire les réglages du pilote : {0}", "Die Treibereinstellungen konnten nicht gelesen werden: {0}"],
  "Listo: 1 ajuste cambiado. Se nota al volver a abrir el juego. Se puede deshacer en Copias de seguridad.": ["Done: 1 setting changed. It takes effect when you reopen the game. You can undo it in Backups.", "Pronto: 1 ajuste alterado. Vale ao abrir o jogo de novo. Dá para desfazer em Cópias de segurança.", "C’est fait : 1 réglage modifié. Ça s’applique en rouvrant le jeu. Tu peux annuler dans Sauvegardes.", "Fertig: 1 Einstellung geändert. Wirkt, wenn du das Spiel neu öffnest. Rückgängig machen in Sicherungen."],
  "Listo: {0} ajustes cambiados. Se nota al volver a abrir el juego. Se puede deshacer en Copias de seguridad.": ["Done: {0} settings changed. They take effect when you reopen the game. You can undo it in Backups.", "Pronto: {0} ajustes alterados. Valem ao abrir o jogo de novo. Dá para desfazer em Cópias de segurança.", "C’est fait : {0} réglages modifiés. Ça s’applique en rouvrant le jeu. Tu peux annuler dans Sauvegardes.", "Fertig: {0} Einstellungen geändert. Wirkt, wenn du das Spiel neu öffnest. Rückgängig machen in Sicherungen."],
  "Ya estaba así: no se cambió nada.": ["It was already like that: nothing was changed.", "Já estava assim: nada foi alterado.", "C’était déjà comme ça : rien n’a été modifié.", "Es war schon so: Nichts wurde geändert."],
  "No se pudo guardar la copia de cómo estaba, así que no se cambió nada.": ["Couldn't save a copy of how it was, so nothing was changed.", "Não foi possível guardar a cópia de como estava, então nada foi alterado.", "Impossible de sauvegarder l’état d’avant, donc rien n’a été modifié.", "Der vorherige Stand konnte nicht gesichert werden, daher wurde nichts geändert."],
  "No hay driver de NVIDIA en este PC.": ["There's no NVIDIA driver on this PC.", "Não há driver da NVIDIA neste PC.", "Pas de pilote NVIDIA sur ce PC.", "Auf diesem PC ist kein NVIDIA-Treiber."],
  "Nada que cambiar.": ["Nothing to change.", "Nada para mudar.", "Rien à changer.", "Nichts zu ändern."],
  "Valor no permitido para «{0}».": ["Value not allowed for “{0}”.", "Valor não permitido para “{0}”.", "Valeur non autorisée pour « {0} ».", "Wert für „{0}“ nicht erlaubt."],
  "Ajuste desconocido: {0}.": ["Unknown setting: {0}.", "Ajuste desconhecido: {0}.", "Réglage inconnu : {0}.", "Unbekannte Einstellung: {0}."],
  "NVIDIA: ajustes para jugar": ["NVIDIA: gaming settings", "NVIDIA: ajustes para jogar", "NVIDIA : réglages pour jouer", "NVIDIA: Einstellungen fürs Spielen"],
  "NVIDIA: de fábrica": ["NVIDIA: factory", "NVIDIA: de fábrica", "NVIDIA : d’usine", "NVIDIA: Werkseinstellung"],
  "NVIDIA: ajustes del driver": ["NVIDIA: driver settings", "NVIDIA: ajustes do driver", "NVIDIA : réglages du pilote", "NVIDIA: Treibereinstellungen"],
  "NVIDIA: error {0} (id {1})": ["NVIDIA: error {0} (id {1})", "NVIDIA: erro {0} (id {1})", "NVIDIA : erreur {0} (id {1})", "NVIDIA: Fehler {0} (ID {1})"],
  "NVIDIA: {0} ({1})": ["NVIDIA: {0} ({1})", "NVIDIA: {0} ({1})", "NVIDIA : {0} ({1})", "NVIDIA: {0} ({1})"],
  "de fábrica": ["factory", "de fábrica", "d’usine", "Werkseinstellung"],
  "De fábrica": ["Factory", "De fábrica", "D’usine", "Werkseinstellung"],
  "Modo de energía": ["Power mode", "Modo de energia", "Mode d’alimentation", "Energiemodus"],
  "Máximo rendimiento no deja que la tarjeta baje de velocidad en mitad del juego. Gasta más y se calienta más con el PC en reposo.": ["Maximum performance stops the card from slowing down mid-game. It uses more power and runs warmer while the PC is idle.", "Desempenho máximo não deixa a placa baixar a velocidade no meio do jogo. Gasta mais e esquenta mais com o PC parado.", "Performances maximales empêche la carte de ralentir en pleine partie. Elle consomme et chauffe plus quand le PC est au repos.", "Maximale Leistung verhindert, dass die Karte mitten im Spiel runtertaktet. Sie verbraucht mehr und wird im Leerlauf wärmer."],
  "Modo de baja latencia": ["Low latency mode", "Modo de baixa latência", "Mode faible latence", "Modus für niedrige Latenz"],
  "Activado hace que el procesador no prepare fotogramas de más: menos retraso. Solo cambia algo en juegos DirectX 11 o anteriores; si el juego trae NVIDIA Reflex, usa Reflex.": ["On stops the processor from preparing extra frames: less delay. It only matters in DirectX 11 or older games; if the game has NVIDIA Reflex, use Reflex.", "Ativado faz o processador não preparar quadros a mais: menos atraso. Só muda algo em jogos DirectX 11 ou anteriores; se o jogo tiver NVIDIA Reflex, use o Reflex.", "Activé empêche le processeur de préparer des images en trop : moins de délai. Ça ne change quelque chose que dans les jeux DirectX 11 ou plus anciens ; si le jeu a NVIDIA Reflex, utilise Reflex.", "Ein verhindert, dass der Prozessor zusätzliche Bilder vorbereitet: weniger Verzögerung. Wirkt nur in Spielen mit DirectX 11 oder älter; hat das Spiel NVIDIA Reflex, nutze Reflex."],
  "Frecuencia preferida": ["Preferred refresh rate", "Taxa de atualização preferida", "Fréquence préférée", "Bevorzugte Bildwiederholrate"],
  "«La más alta» hace que los juegos a pantalla completa usen todos los Hz de tu monitor, no 60.": ["“Highest” makes fullscreen games use all your monitor's Hz, not 60.", "“A mais alta” faz os jogos em tela cheia usarem todos os Hz do seu monitor, não 60.", "« La plus haute » fait que les jeux en plein écran utilisent tous les Hz de ton écran, pas 60.", "„Die höchste“ lässt Vollbildspiele alle Hz deines Monitors nutzen, nicht 60."],
  "Sincronización vertical": ["Vertical sync", "Sincronização vertical", "Synchronisation verticale", "Vertikale Synchronisierung"],
  "Desactivada da menos retraso; activada evita que la imagen se corte. Lo normal es dejar que lo decida el juego.": ["Off gives less delay; on stops the image from tearing. Usually you let the game decide.", "Desativada dá menos atraso; ativada evita que a imagem corte. O normal é deixar o jogo decidir.", "Désactivée donne moins de délai ; activée évite que l’image se déchire. Normalement, on laisse le jeu décider.", "Aus gibt weniger Verzögerung; an verhindert Bildrisse. Normalerweise lässt man das Spiel entscheiden."],
  "Límite de FPS": ["FPS limit", "Limite de FPS", "Limite d’IPS", "FPS-Limit"],
  "Un tope un poco por debajo de los Hz de tu monitor da una imagen más pareja con G-SYNC o FreeSync.": ["A cap a little below your monitor's Hz gives a smoother picture with G-SYNC or FreeSync.", "Um teto um pouco abaixo dos Hz do seu monitor dá uma imagem mais estável com G-SYNC ou FreeSync.", "Un plafond un peu sous les Hz de ton écran donne une image plus régulière avec G-SYNC ou FreeSync.", "Eine Grenze knapp unter den Hz deines Monitors gibt mit G-SYNC oder FreeSync ein gleichmäßigeres Bild."],
  "Filtrado de texturas: calidad": ["Texture filtering: quality", "Filtragem de texturas: qualidade", "Filtrage des textures : qualité", "Texturfilterung: Qualität"],
  "Alto rendimiento ahorra algo de trabajo a la tarjeta y las texturas lejanas se ven un poco peor. En tarjetas actuales la diferencia suele ser pequeña.": ["High performance saves the card some work and distant textures look a bit worse. On current cards the difference is usually small.", "Alto desempenho poupa algum trabalho da placa e as texturas distantes ficam um pouco piores. Em placas atuais a diferença costuma ser pequena.", "Hautes performances épargne un peu de travail à la carte et les textures lointaines sont un peu moins belles. Sur les cartes actuelles, la différence est souvent faible.", "Hohe Leistung spart der Karte etwas Arbeit, entfernte Texturen sehen etwas schlechter aus. Bei aktuellen Karten ist der Unterschied meist klein."],
  "Optimización de muestras anisotrópicas": ["Anisotropic sample optimization", "Otimização de amostras anisotrópicas", "Optimisation des échantillons anisotropes", "Optimierung anisotroper Abtastung"],
  "Ahorra trabajo al filtrar texturas, con un poco menos de nitidez.": ["Saves work when filtering textures, with slightly less sharpness.", "Poupa trabalho ao filtrar texturas, com um pouco menos de nitidez.", "Économise du travail au filtrage des textures, avec un peu moins de netteté.", "Spart Arbeit beim Filtern von Texturen, bei etwas weniger Schärfe."],
  "Optimización de subprocesos": ["Threaded optimization", "Otimização de threads", "Optimisation des threads", "Thread-Optimierung"],
  "Reparte el trabajo del driver entre más núcleos. Automática va bien casi siempre; en algún juego viejo, forzarla va peor.": ["Spreads the driver's work across more cores. Auto works almost always; in some old games, forcing it is worse.", "Divide o trabalho do driver entre mais núcleos. Automática funciona quase sempre; em algum jogo antigo, forçar é pior.", "Répartit le travail du pilote sur plus de cœurs. Automatique convient presque toujours ; dans certains vieux jeux, la forcer est pire.", "Verteilt die Arbeit des Treibers auf mehr Kerne. Automatisch passt fast immer; in manchen alten Spielen ist Erzwingen schlechter."],
  "Tamaño de la caché de sombreadores": ["Shader cache size", "Tamanho do cache de shaders", "Taille du cache de shaders", "Shader-Cache-Größe"],
  "Si juegas a muchos juegos grandes y la caché se llena, el juego vuelve a preparar efectos y da tirones la primera vez. Más grande ocupa más disco.": ["If you play many big games and the cache fills up, the game prepares effects again and stutters the first time. Bigger takes more disk space.", "Se você joga muitos jogos grandes e o cache enche, o jogo prepara os efeitos de novo e engasga da primeira vez. Maior ocupa mais disco.", "Si tu joues à beaucoup de gros jeux et que le cache se remplit, le jeu reprépare les effets et saccade la première fois. Plus grand prend plus de disque.", "Wenn du viele große Spiele spielst und der Cache voll ist, bereitet das Spiel Effekte neu vor und ruckelt beim ersten Mal. Größer braucht mehr Speicherplatz."],
  "Suaviza los bordes desde el driver en todos los juegos, pero desenfoca un poco la imagen.": ["Smooths edges from the driver in every game, but blurs the image a little.", "Suaviza as bordas pelo driver em todos os jogos, mas desfoca um pouco a imagem.", "Adoucit les bords depuis le pilote dans tous les jeux, mais floute un peu l’image.", "Glättet Kanten über den Treiber in allen Spielen, macht das Bild aber etwas unscharf."],
  "Adaptable": ["Adaptive", "Adaptável", "Adaptatif", "Adaptiv"],
  "Máximo rendimiento": ["Maximum performance", "Desempenho máximo", "Performances maximales", "Maximale Leistung"],
  "Lo decide el juego": ["The game decides", "O jogo decide", "Le jeu décide", "Das Spiel entscheidet"],
  "La más alta": ["Highest", "A mais alta", "La plus haute", "Die höchste"],
  "Sin límite": ["No limit", "Sem limite", "Sans limite", "Ohne Limit"],
  "Alta calidad": ["High quality", "Alta qualidade", "Haute qualité", "Hohe Qualität"],
  "Alto rendimiento": ["High performance", "Alto desempenho", "Hautes performances", "Hohe Leistung"],
  "Automática": ["Auto", "Automática", "Automatique", "Automatisch"],
  "Otro ({0})": ["Other ({0})", "Outro ({0})", "Autre ({0})", "Andere ({0})"],
};
// palabras sueltas que ya pueden estar traducidas con el mismo sentido en otras pantallas: no se pisan
const KEEP = new Set(['Normal', 'Activado', 'Activada', 'Desactivado', 'Desactivada', 'Calidad', 'Rendimiento', 'De fábrica', 'de fábrica', 'Sin límite', 'Automática', 'Adaptable', 'Máximo rendimiento', 'Alto rendimiento', 'Alta calidad', 'Aplicando…', 'Modo de energía', 'Nada que cambiar.']);
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0, kept = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (KEEP.has(es) && Object.prototype.hasOwnProperty.call(d, es)) { kept++; continue; }
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  // opciones que pueden no existir aún
  for (const [es, tr] of Object.entries({ Normal: ['Normal', 'Normal', 'Normal', 'Normal'], Activado: ['On', 'Ativado', 'Activé', 'Ein'], Activada: ['On', 'Ativada', 'Activée', 'Ein'], Desactivado: ['Off', 'Desativado', 'Désactivé', 'Aus'], Desactivada: ['Off', 'Desativada', 'Désactivée', 'Aus'], Calidad: ['Quality', 'Qualidade', 'Qualité', 'Qualität'], Rendimiento: ['Performance', 'Desempenho', 'Performances', 'Leistung'] }))
    if (!Object.prototype.hasOwnProperty.call(d, es)) { d[es] = tr[i]; added++; }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}, ya estaban ${kept}`);
}
