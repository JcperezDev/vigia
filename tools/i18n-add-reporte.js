'use strict';
// Textos del «Reporte para soporte» (Configuración). Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'Reporte para soporte': ['Support report', 'Relatório para suporte', 'Rapport pour l’assistance', 'Bericht für den Support'],
  'Si algo falla, copia el reporte y pégalo en el chat de soporte. No se envía nada solo y tu nombre de usuario sale tapado.': [
    'If something goes wrong, copy the report and paste it in the support chat. Nothing is sent on its own and your user name is hidden.',
    'Se algo falhar, copie o relatório e cole no chat de suporte. Nada é enviado sozinho e o seu nome de usuário fica oculto.',
    'En cas de problème, copiez le rapport et collez-le dans le chat d’assistance. Rien n’est envoyé tout seul et votre nom d’utilisateur est masqué.',
    'Wenn etwas schiefgeht, kopiere den Bericht und füge ihn im Support-Chat ein. Es wird nichts von selbst gesendet und dein Benutzername wird verdeckt.'],
  'Copiar reporte': ['Copy report', 'Copiar relatório', 'Copier le rapport', 'Bericht kopieren'],
  'Preparando…': ['Preparing…', 'Preparando…', 'Préparation…', 'Wird vorbereitet…'],
  'Reporte copiado. Pégalo en el chat de soporte.': ['Report copied. Paste it in the support chat.', 'Relatório copiado. Cole no chat de suporte.',
    'Rapport copié. Collez-le dans le chat d’assistance.', 'Bericht kopiert. Füge ihn im Support-Chat ein.'],
  'No se pudo copiar el reporte.': ['Could not copy the report.', 'Não foi possível copiar o relatório.', 'Impossible de copier le rapport.',
    'Der Bericht konnte nicht kopiert werden.'],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) continue;
    if (es === 'Preparando…' && data[es]) continue;   // ya traducido antes: no se pisa
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
