'use strict';
// Ajustes nuevos con fuente de Microsoft: Paint y Bloc de notas sin IA, buscador sin destacados e Inicio sin «Recomendado».
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-ajustes-ia.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Paint sin funciones de IA": [
    "Paint without AI features",
    "Paint sem funções de IA",
    "Paint sans fonctions d’IA",
    "Paint ohne KI-Funktionen"
  ],
  "Quita de Paint el Cocreador, el relleno generativo y el creador de imágenes. En un PC sin estas funciones no cambia nada. Es una directiva de Microsoft.": [
    "Removes Cocreator, generative fill and Image Creator from Paint. On a PC without these features nothing changes. It’s a Microsoft policy.",
    "Tira do Paint o Cocriador, o preenchimento generativo e o criador de imagens. Num PC sem essas funções não muda nada. É uma política da Microsoft.",
    "Retire de Paint Cocréateur, le remplissage génératif et le créateur d’images. Sur un PC sans ces fonctions, rien ne change. C’est une stratégie de Microsoft.",
    "Entfernt Cocreator, generatives Füllen und Image Creator aus Paint. Auf einem PC ohne diese Funktionen ändert sich nichts. Das ist eine Microsoft-Richtlinie."
  ],
  "Paint deja de ofrecer el Cocreador, el relleno generativo y el creador de imágenes.": [
    "Paint stops offering Cocreator, generative fill and Image Creator.",
    "O Paint deixa de oferecer o Cocriador, o preenchimento generativo e o criador de imagens.",
    "Paint ne propose plus Cocréateur, le remplissage génératif ni le créateur d’images.",
    "Paint bietet Cocreator, generatives Füllen und Image Creator nicht mehr an."
  ],
  "Bloc de notas sin funciones de IA": [
    "Notepad without AI features",
    "Bloco de Notas sem funções de IA",
    "Bloc-notes sans fonctions d’IA",
    "Editor ohne KI-Funktionen"
  ],
  "Quita del Bloc de notas las funciones de Copilot para reescribir y resumir texto. Hace falta el Bloc de notas 11.2503.16.0 o más nuevo; en uno anterior no cambia nada. Es una directiva de Microsoft.": [
    "Removes the Copilot features for rewriting and summarizing text from Notepad. It needs Notepad 11.2503.16.0 or newer; on an older one nothing changes. It’s a Microsoft policy.",
    "Tira do Bloco de Notas as funções do Copilot para reescrever e resumir texto. Precisa do Bloco de Notas 11.2503.16.0 ou mais novo; num anterior não muda nada. É uma política da Microsoft.",
    "Retire du Bloc-notes les fonctions de Copilot pour réécrire et résumer du texte. Il faut le Bloc-notes 11.2503.16.0 ou plus récent ; sur une version antérieure, rien ne change. C’est une stratégie de Microsoft.",
    "Entfernt die Copilot-Funktionen zum Umschreiben und Zusammenfassen von Text aus dem Editor. Nötig ist der Editor 11.2503.16.0 oder neuer; bei einer älteren Version ändert sich nichts. Das ist eine Microsoft-Richtlinie."
  ],
  "El Bloc de notas deja de ofrecer reescribir y resumir con Copilot.": [
    "Notepad stops offering to rewrite and summarize with Copilot.",
    "O Bloco de Notas deixa de oferecer reescrever e resumir com o Copilot.",
    "Le Bloc-notes ne propose plus de réécrire ni de résumer avec Copilot.",
    "Der Editor bietet Umschreiben und Zusammenfassen mit Copilot nicht mehr an."
  ],
  "Buscador sin destacados": [
    "Search without highlights",
    "Pesquisa sem destaques",
    "Recherche sans temps forts",
    "Suche ohne Highlights"
  ],
  "El buscador de Windows deja de enseñar los «destacados»: ilustraciones, efemérides y sugerencias del día que llegan de internet. Buscar funciona igual. Es una directiva de Microsoft.": [
    "Windows Search stops showing “highlights”: illustrations, anniversaries and suggestions of the day that come from the internet. Searching works the same. It’s a Microsoft policy.",
    "A pesquisa do Windows deixa de mostrar os «destaques»: ilustrações, efemérides e sugestões do dia que chegam da internet. Pesquisar funciona igual. É uma política da Microsoft.",
    "La recherche Windows n’affiche plus les « temps forts » : illustrations, éphémérides et suggestions du jour venues d’internet. La recherche fonctionne pareil. C’est une stratégie de Microsoft.",
    "Die Windows-Suche zeigt keine „Highlights“ mehr: Illustrationen, Jahrestage und Vorschläge des Tages aus dem Internet. Die Suche funktioniert wie zuvor. Das ist eine Microsoft-Richtlinie."
  ],
  "El buscador deja de enseñar ilustraciones y sugerencias del día.": [
    "Search stops showing illustrations and suggestions of the day.",
    "A pesquisa deixa de mostrar ilustrações e sugestões do dia.",
    "La recherche n’affiche plus d’illustrations ni de suggestions du jour.",
    "Die Suche zeigt keine Illustrationen und Vorschläge des Tages mehr."
  ],
  "Inicio sin la sección «Recomendado»": [
    "Start without the “Recommended” section",
    "Iniciar sem a seção «Recomendado»",
    "Démarrer sans la section « Nos recommandations »",
    "Start ohne den Bereich „Empfohlen“"
  ],
  "Quita del menú Inicio la sección «Recomendado», con tus archivos y apps recientes. No está probado en un PC real: si en tu Windows no cambia nada, deshazlo. Puede que no se vea hasta que vuelvas a entrar en la sesión. Es una directiva de Microsoft.": [
    "Removes the “Recommended” section, with your recent files and apps, from the Start menu. It hasn’t been tested on a real PC: if nothing changes on your Windows, undo it. You may not see it until you sign in again. It’s a Microsoft policy.",
    "Tira do menu Iniciar a seção «Recomendado», com seus arquivos e apps recentes. Não foi testado num PC real: se no seu Windows não mudar nada, desfaça. Pode ser que só apareça quando você entrar de novo na sessão. É uma política da Microsoft.",
    "Retire du menu Démarrer la section « Nos recommandations », avec vos fichiers et applications récents. Ce n’est pas testé sur un vrai PC : si rien ne change sur votre Windows, annulez-le. Il se peut que cela ne se voie qu’après une nouvelle ouverture de session. C’est une stratégie de Microsoft.",
    "Entfernt den Bereich „Empfohlen“ mit deinen zuletzt verwendeten Dateien und Apps aus dem Startmenü. Das ist nicht auf einem echten PC getestet: Wenn sich bei deinem Windows nichts ändert, mach es rückgängig. Möglicherweise siehst du es erst nach erneuter Anmeldung. Das ist eine Microsoft-Richtlinie."
  ],
  "Inicio deja de enseñar tus archivos y apps recientes.": [
    "Start stops showing your recent files and apps.",
    "O Iniciar deixa de mostrar seus arquivos e apps recentes.",
    "Démarrer n’affiche plus vos fichiers et applications récents.",
    "Start zeigt deine zuletzt verwendeten Dateien und Apps nicht mehr an."
  ]
};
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
