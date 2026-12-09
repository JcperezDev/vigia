// Mensajes del análisis, sin solicitar elevación.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
'Windows requiere permisos de administrador para analizar esta unidad. No se solicitaron permisos.': ['Windows requires administrator permissions to analyze this drive. No permissions were requested.', 'O Windows exige permissões de administrador para analisar esta unidade. Nenhuma permissão foi solicitada.', 'Windows exige des droits administrateur pour analyser ce lecteur. Aucune autorisation n’a été demandée.', 'Windows benötigt Administratorrechte, um dieses Laufwerk zu analysieren. Es wurden keine Rechte angefordert.'],
'Windows no permitió completar el análisis.': ['Windows did not allow the analysis to complete.', 'O Windows não permitiu concluir a análise.', 'Windows n’a pas permis de terminer l’analyse.', 'Windows hat den Abschluss der Analyse nicht zugelassen.'],
'Windows no devolvió un porcentaje de fragmentación válido.': ['Windows did not return a valid fragmentation percentage.', 'O Windows não retornou uma porcentagem de fragmentação válida.', 'Windows n’a pas renvoyé de pourcentage de fragmentation valide.', 'Windows hat keinen gültigen Fragmentierungswert zurückgegeben.'],
'El análisis tardó demasiado. Puedes volver a intentarlo.': ['The analysis timed out. You can try again.', 'A análise demorou demais. Você pode tentar novamente.', 'L’analyse a dépassé le délai. Vous pouvez réessayer.', 'Die Analyse hat zu lange gedauert. Du kannst es erneut versuchen.'],
'Hay una optimización en curso. Intenta analizar más tarde.': ['An optimization is in progress. Try analyzing later.', 'Há uma otimização em andamento. Tente analisar mais tarde.', 'Une optimisation est en cours. Réessayez l’analyse plus tard.', 'Eine Optimierung läuft bereits. Versuche die Analyse später erneut.'],
'Analizar muestra el motivo si Windows no permite medir la fragmentación, sin confundirlo con una unidad sin analizar.': ['Analyze shows the reason if Windows cannot measure fragmentation, instead of treating the drive as not yet analyzed.', 'Analisar mostra o motivo se o Windows não permitir medir a fragmentação, sem confundir com uma unidade ainda não analisada.', 'Analyser indique la raison si Windows ne permet pas de mesurer la fragmentation, au lieu d’afficher un lecteur non analysé.', 'Analysieren zeigt den Grund an, wenn Windows die Fragmentierung nicht messen kann, statt das Laufwerk als noch nicht analysiert anzuzeigen.'],
};
for (const [i, lang] of ['en','pt','fr','de'].entries()) {
 const p = path.join(dir, lang + '.json'), data = JSON.parse(fs.readFileSync(p,'utf8'));
 for (const [key, values] of Object.entries(T)) data[key] = values[i];
 fs.writeFileSync(p, JSON.stringify(data) + '\r\n');
}
