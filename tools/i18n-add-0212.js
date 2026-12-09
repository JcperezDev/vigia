// Novedades de 0.21.2 en en/pt/fr/de (mismo formato que i18n-add-0211.js). Uso: node tools/i18n-add-0212.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Actualizar sin tropiezos": ["Smooth updates", "Atualizar sem tropeços", "Mises à jour sans accroc", "Updates ohne Stolpern"],
  "El botón «Actualizar» ya no falla con «No pude bajar Puente: acceso denegado»: Vigia revisaba solo parte de su carpeta, creía que no estaba protegida e intentaba escribir donde no puede.": ["The \"Update\" button no longer fails with \"Couldn't download Puente: access denied\": Vigia checked only part of its folder, thought it wasn't protected and tried to write where it can't.", "O botão «Atualizar» já não falha com «Não consegui baixar o Puente: acesso negado»: o Vigia verificava só parte da sua pasta, achava que não estava protegida e tentava escrever onde não pode.", "Le bouton « Mettre à jour » n'échoue plus avec « Impossible de télécharger Puente : accès refusé » : Vigia ne vérifiait qu'une partie de son dossier, le croyait non protégé et essayait d'écrire là où il ne peut pas.", "Der Knopf „Aktualisieren“ scheitert nicht mehr mit „Puente konnte nicht geladen werden: Zugriff verweigert“: Vigia prüfte nur einen Teil seines Ordners, hielt ihn für ungeschützt und wollte dort schreiben, wo es nicht darf."],
  "Las actualizaciones ya no se cortan con «la firma del manifiesto no coincide»: un archivo de la versión anterior con el mismo nombre se tomaba por una descarga a medias.": ["Updates no longer stop with \"the manifest signature does not match\": a file from the previous version with the same name was taken for a half-finished download.", "As atualizações já não param com «a assinatura do manifesto não coincide»: um arquivo da versão anterior com o mesmo nome era tomado por um download pela metade.", "Les mises à jour ne s'arrêtent plus sur « la signature du manifeste ne correspond pas » : un fichier de la version précédente portant le même nom était pris pour un téléchargement inachevé.", "Updates brechen nicht mehr mit „Die Signatur des Manifests stimmt nicht“ ab: Eine gleichnamige Datei der vorigen Version wurde für einen halbfertigen Download gehalten."],
  "La carpeta de Vigia no quedó bien protegida. Descarga Vigia-Setup.exe de la página de Vigia y ábrelo para repararla.": ["Vigia's folder isn't properly protected. Download Vigia-Setup.exe from Vigia's page and open it to repair it.", "A pasta do Vigia não ficou bem protegida. Baixe o Vigia-Setup.exe da página do Vigia e abra-o para repará-la.", "Le dossier de Vigia n'est pas bien protégé. Téléchargez Vigia-Setup.exe depuis la page de Vigia et ouvrez-le pour le réparer.", "Vigias Ordner ist nicht richtig geschützt. Lade Vigia-Setup.exe von Vigias Seite herunter und öffne es, um ihn zu reparieren."],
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
