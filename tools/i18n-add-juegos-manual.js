// «Agregar juego» en «Tus juegos» (en/pt/fr/de). Uso: node tools/i18n-add-juegos-manual.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "«Tus juegos» tiene «Agregar juego»: si Vigia no encuentra tu juego, búscalo en su carpeta y elige su .exe para aplicarle los ajustes. Cada juego trae «Abrir carpeta».": ["\"Your games\" has \"Add game\": if Vigia can't find your game, look for it in its folder and pick its .exe to apply the settings. Every game has \"Open folder\".", "«Seus jogos» tem «Adicionar jogo»: se o Vigia não encontrar seu jogo, procure na pasta dele e escolha o .exe para aplicar os ajustes. Cada jogo tem «Abrir pasta».", "« Vos jeux » propose « Ajouter un jeu » : si Vigia ne trouve pas votre jeu, cherchez-le dans son dossier et choisissez son .exe pour lui appliquer les réglages. Chaque jeu a « Ouvrir le dossier ».", "„Deine Spiele“ hat „Spiel hinzufügen“: Findet Vigia dein Spiel nicht, such es in seinem Ordner und wähle seine .exe, um die Einstellungen anzuwenden. Jedes Spiel hat „Ordner öffnen“."],
  "Agregar juego": ["Add game", "Adicionar jogo", "Ajouter un jeu", "Spiel hinzufügen"],
  "¿No sale tu juego? Búscalo en su carpeta y elige su .exe.": ["Your game isn't listed? Find it in its folder and pick its .exe.", "Seu jogo não aparece? Procure na pasta dele e escolha o .exe.", "Votre jeu n'apparaît pas ? Cherchez-le dans son dossier et choisissez son .exe.", "Dein Spiel fehlt? Such es in seinem Ordner und wähle seine .exe."],
  "Abrir carpeta": ["Open folder", "Abrir pasta", "Ouvrir le dossier", "Ordner öffnen"],
  "Quitar": ["Remove", "Remover", "Retirer", "Entfernen"],
  "Agregado por ti": ["Added by you", "Adicionado por você", "Ajouté par vous", "Von dir hinzugefügt"],
  "No encontré juegos de Steam, Epic ni Xbox en este PC. Puedes agregar uno con «Agregar juego».": ["I found no Steam, Epic or Xbox games on this PC. You can add one with \"Add game\".", "Não encontrei jogos da Steam, Epic nem Xbox neste PC. Você pode adicionar um com «Adicionar jogo».", "Je n'ai trouvé aucun jeu Steam, Epic ou Xbox sur ce PC. Vous pouvez en ajouter un avec « Ajouter un jeu ».", "Ich habe auf diesem PC keine Spiele von Steam, Epic oder Xbox gefunden. Du kannst eins mit „Spiel hinzufügen“ hinzufügen."],
  "{0} ya estaba en la lista.": ["{0} was already on the list.", "{0} já estava na lista.", "{0} était déjà dans la liste.", "{0} war schon in der Liste."],
  "{0}: agregado. Ya puedes aplicarle los ajustes.": ["{0}: added. You can now apply the settings to it.", "{0}: adicionado. Já pode aplicar os ajustes nele.", "{0} : ajouté. Vous pouvez maintenant lui appliquer les réglages.", "{0}: hinzugefügt. Jetzt kannst du die Einstellungen anwenden."],
  "{0}: desmarca primero sus ajustes, así no se queda nada puesto.": ["{0}: untick its settings first, so nothing is left behind.", "{0}: desmarque os ajustes dele primeiro, assim nada fica aplicado.", "{0} : décochez d'abord ses réglages, pour que rien ne reste appliqué.", "{0}: Entferne zuerst die Haken bei seinen Einstellungen, damit nichts zurückbleibt."],
  "{0}: quitado de la lista.": ["{0}: removed from the list.", "{0}: removido da lista.", "{0} : retiré de la liste.", "{0}: aus der Liste entfernt."],
  "Esa ruta no es válida.": ["That path isn't valid.", "Esse caminho não é válido.", "Ce chemin n'est pas valide.", "Dieser Pfad ist ungültig."],
  "Elige el archivo .exe del juego.": ["Pick the game's .exe file.", "Escolha o arquivo .exe do jogo.", "Choisissez le fichier .exe du jeu.", "Wähle die .exe-Datei des Spiels."],
  "Los juegos de Riot no se tocan: su antitrampas no lo permite.": ["Riot games are left alone: their anti-cheat doesn't allow it.", "Os jogos da Riot não são tocados: o antitrapaça deles não permite.", "Les jeux Riot ne sont pas touchés : leur anti-triche ne le permet pas.", "Riot-Spiele werden nicht angefasst: Ihr Anti-Cheat erlaubt es nicht."],
  "Ese programa es de Windows, no un juego.": ["That program is part of Windows, not a game.", "Esse programa é do Windows, não um jogo.", "Ce programme fait partie de Windows, ce n'est pas un jeu.", "Dieses Programm gehört zu Windows, es ist kein Spiel."],
  "Ese es Vigia, no un juego.": ["That's Vigia, not a game.", "Esse é o Vigia, não um jogo.", "C'est Vigia, pas un jeu.", "Das ist Vigia, kein Spiel."],
  "No pude guardar la lista de juegos.": ["I couldn't save the games list.", "Não consegui salvar a lista de jogos.", "Je n'ai pas pu enregistrer la liste des jeux.", "Ich konnte die Spieleliste nicht speichern."],
  "No encontré la carpeta de ese juego.": ["I couldn't find that game's folder.", "Não encontrei a pasta desse jogo.", "Je n'ai pas trouvé le dossier de ce jeu.", "Ich habe den Ordner dieses Spiels nicht gefunden."],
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
