// Chequeo de PC (0.21.9): textos de la pantalla Chequeo de PC en en/pt/fr/de. Uso: node tools/i18n-add-chequeo.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Chequeo de PC": ["PC checkup", "Verificação do PC", "Bilan du PC", "PC-Check"],
  "Abre el Chequeo de PC": ["Open the PC checkup", "Abra a Verificação do PC", "Ouvrez le Bilan du PC", "Öffne den PC-Check"],
  "Empieza por el Chequeo de PC": ["Start with the PC checkup", "Comece pela Verificação do PC", "Commencez par le Bilan du PC", "Beginne mit dem PC-Check"],
  "Revisa lo que te puede costar FPS o estabilidad y te dice cómo arreglarlo. Revisar no cambia nada.": ["Checks what may be costing you FPS or stability and tells you how to fix it. Checking doesn't change anything.", "Verifica o que pode custar FPS ou estabilidade e diz como corrigir. Verificar não muda nada.", "Vérifie ce qui peut vous coûter des FPS ou de la stabilité et vous dit comment le corriger. Vérifier ne change rien.", "Prüft, was dich FPS oder Stabilität kosten kann, und sagt dir, wie du es behebst. Prüfen ändert nichts."],
  "Puntuación": ["Score", "Pontuação", "Score", "Wertung"],
  "Puntuación: {0} de 100": ["Score: {0} out of 100", "Pontuação: {0} de 100", "Score : {0} sur 100", "Wertung: {0} von 100"],
  "Salud": ["Health", "Saúde", "Santé", "Zustand"],
  "Cómo se calcula": ["How it's calculated", "Como é calculado", "Comment c’est calculé", "Wie sie berechnet wird"],
  "Empieza en 100 y resta 20 por cada problema grave, 8 por cada cosa para arreglar y 2 por cada sugerencia. Lo que está bien no resta. Es una guía para ordenar, no una medida de FPS.": ["It starts at 100 and subtracts 20 for each serious problem, 8 for each thing to fix and 2 for each suggestion. What's fine doesn't subtract. It's a guide to prioritize, not an FPS measurement.", "Começa em 100 e tira 20 por cada problema grave, 8 por cada coisa para corrigir e 2 por cada sugestão. O que está bem não tira nada. É um guia para priorizar, não uma medida de FPS.", "Part de 100 et retire 20 par problème grave, 8 par chose à corriger et 2 par suggestion. Ce qui va bien ne retire rien. C’est un repère pour prioriser, pas une mesure de FPS.", "Beginnt bei 100 und zieht 20 pro ernstem Problem, 8 pro zu behebendem Punkt und 2 pro Vorschlag ab. Was in Ordnung ist, zieht nichts ab. Eine Orientierung zum Priorisieren, keine FPS-Messung."],
  "Revisar de nuevo": ["Check again", "Verificar de novo", "Revérifier", "Erneut prüfen"],
  "Copiar resumen": ["Copy summary", "Copiar resumo", "Copier le résumé", "Zusammenfassung kopieren"],
  "Resumen copiado. Pégalo donde quieras.": ["Summary copied. Paste it wherever you want.", "Resumo copiado. Cole onde quiser.", "Résumé copié. Collez-le où vous voulez.", "Zusammenfassung kopiert. Füge sie ein, wo du willst."],
  "No se pudo copiar el resumen.": ["Couldn't copy the summary.", "Não foi possível copiar o resumo.", "Impossible de copier le résumé.", "Die Zusammenfassung konnte nicht kopiert werden."],
  "Nada que revisar ahora mismo.": ["Nothing to check right now.", "Nada para verificar agora.", "Rien à vérifier pour l’instant.", "Gerade nichts zu prüfen."],
  "Hay algo importante que revisar": ["There's something important to check", "Há algo importante para verificar", "Il y a quelque chose d’important à vérifier", "Es gibt etwas Wichtiges zu prüfen"],
  "Tu PC está muy bien": ["Your PC is in great shape", "Seu PC está muito bem", "Votre PC est en très bon état", "Dein PC ist in sehr gutem Zustand"],
  "Tu PC está bien, con cosas por mejorar": ["Your PC is fine, with things to improve", "Seu PC está bem, com coisas a melhorar", "Votre PC va bien, avec des choses à améliorer", "Dein PC ist in Ordnung, mit Verbesserungspotenzial"],
  "Tu PC tiene varias cosas por arreglar": ["Your PC has several things to fix", "Seu PC tem várias coisas para corrigir", "Votre PC a plusieurs choses à corriger", "Dein PC hat mehrere Dinge zu beheben"],
  "1 para arreglar": ["1 to fix", "1 para corrigir", "1 à corriger", "1 zu beheben"],
  "{0} para arreglar": ["{0} to fix", "{0} para corrigir", "{0} à corriger", "{0} zu beheben"],
  "1 sugerencia": ["1 suggestion", "1 sugestão", "1 suggestion", "1 Vorschlag"],
  "{0} sugerencias": ["{0} suggestions", "{0} sugestões", "{0} suggestions", "{0} Vorschläge"],
  "1 cosa bien": ["1 thing fine", "1 coisa bem", "1 point OK", "1 Punkt in Ordnung"],
  "{0} cosas bien": ["{0} things fine", "{0} coisas bem", "{0} points OK", "{0} Punkte in Ordnung"],
  "Para arreglar": ["To fix", "Para corrigir", "À corriger", "Zu beheben"],
  "Todo bien": ["All good", "Tudo bem", "Tout va bien", "Alles gut"],
  "Abrir Inicio de Windows": ["Open Windows startup", "Abrir Inicialização do Windows", "Ouvrir Démarrage de Windows", "Windows-Autostart öffnen"],
  "1 programa arranca con Windows": ["1 program starts with Windows", "1 programa inicia com o Windows", "1 programme démarre avec Windows", "1 Programm startet mit Windows"],
  "{0} programas arrancan con Windows": ["{0} programs start with Windows", "{0} programas iniciam com o Windows", "{0} programmes démarrent avec Windows", "{0} Programme starten mit Windows"],
  "Cada uno ocupa memoria y procesador desde que enciendes el PC, aunque no lo uses.": ["Each one takes up memory and processor from the moment you turn on the PC, even if you don't use it.", "Cada um ocupa memória e processador desde que você liga o PC, mesmo sem usar.", "Chacun occupe de la mémoire et du processeur dès que vous allumez le PC, même si vous ne l’utilisez pas.", "Jedes belegt Arbeitsspeicher und Prozessor ab dem Einschalten des PCs, auch wenn du es nicht nutzt."],
  "Revisa cuáles no necesitas: apagarlos no los desinstala.": ["Check which ones you don't need: turning them off doesn't uninstall them.", "Veja quais você não precisa: desligá-los não os desinstala.", "Voyez ceux dont vous n’avez pas besoin : les désactiver ne les désinstalle pas.", "Prüfe, welche du nicht brauchst: Ausschalten deinstalliert sie nicht."],
  "Pocos: el arranque no va cargado.": ["Few: startup isn't overloaded.", "Poucos: a inicialização não está carregada.", "Peu : le démarrage n’est pas chargé.", "Wenige: der Start ist nicht überladen."],
  "Espacio libre en C:": ["Free space on C:", "Espaço livre em C:", "Espace libre sur C:", "Freier Speicher auf C:"],
  "Quedan {0} GB libres de {1} GB.": ["{0} GB free of {1} GB.", "{0} GB livres de {1} GB.", "{0} Go libres sur {1} Go.", "{0} GB von {1} GB frei."],
  "El puntero se mueve lo mismo que tu mano.": ["The pointer moves exactly as much as your hand.", "O ponteiro se move o mesmo que sua mão.", "Le pointeur bouge autant que votre main.", "Der Zeiger bewegt sich genauso wie deine Hand."],
};
// selectores, clases y plantillas sin texto: iguales en todos los idiomas
const SAME = [":scope > span", "chk-gauge {0}", "chk-group {0}"];
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
const sf = path.join(dir, 'same.json');
const sraw = fs.readFileSync(sf, 'utf8');
const same = JSON.parse(sraw.charCodeAt(0) === 0xfeff ? sraw.slice(1) : sraw);
let sn = 0;
for (const s of SAME) if (!same.includes(s)) { same.push(s); sn++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log(`same: +${sn}`);
