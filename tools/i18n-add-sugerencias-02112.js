// Sugerencias 0.21.12: textos completos en los cuatro idiomas.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app/Vigia/wwwroot/i18n');
const T = {
'Abrir Red': ['Open Network', 'Abrir Rede', 'Ouvrir Réseau', 'Netzwerk öffnen'],
'Batería': ['Battery', 'Bateria', 'Batterie', 'Akku'],
'Bloque': ['Block', 'Bloco', 'Bloc', 'Bereich'],
'Cobertura de la revisión': ['Review coverage', 'Cobertura da revisão', 'Couverture de la vérification', 'Umfang der Prüfung'],
'Completado': ['Completed', 'Concluído', 'Terminé', 'Abgeschlossen'],
'Comprobaciones finales': ['Final checks', 'Verificações finais', 'Vérifications finales', 'Abschließende Prüfungen'],
'Cuidado de discos': ['Disk maintenance', 'Manutenção de discos', 'Entretien des disques', 'Laufwerkswartung'],
'datos desconocidos': ['unknown data', 'dados desconhecidos', 'données inconnues', 'unbekannte Daten'],
'DNS guardado': ['Saved DNS result', 'Resultado DNS salvo', 'Résultat DNS enregistré', 'Gespeichertes DNS-Ergebnis'],
'El máximo global no identifica un driver externo lento.': ['The overall peak does not identify a slow external driver.', 'O pico global não identifica um driver externo lento.', 'Le pic global ne permet pas d’identifier un pilote externe lent.', 'Der globale Spitzenwert identifiziert keinen langsamen externen Treiber.'],
'En la medición a fondo, {0} llegó a {1} ({2}).': ['In the detailed measurement, {0} reached {1} ({2}).', 'Na medição detalhada, {0} chegou a {1} ({2}).', 'Pendant la mesure détaillée, {0} a atteint {1} ({2}).', 'Bei der ausführlichen Messung erreichte {0} einen Wert von {1} ({2}).'],
'Los módulos son distintos o faltan datos: no se puede confirmar una velocidad nominal común ni el perfil de RAM.': ['The modules differ or data is missing: a common rated speed and the RAM profile cannot be confirmed.', 'Os módulos são diferentes ou faltam dados: não é possível confirmar uma velocidade nominal comum nem o perfil da RAM.', 'Les barrettes diffèrent ou des données manquent : impossible de confirmer une vitesse nominale commune ou le profil de RAM.', 'Die Module unterscheiden sich oder Daten fehlen: Eine gemeinsame Nenngeschwindigkeit und das RAM-Profil lassen sich nicht bestätigen.'],
'No se pudieron completar todos los bloques.': ['Not all blocks could be completed.', 'Não foi possível concluir todos os blocos.', 'Tous les blocs n’ont pas pu être vérifiés.', 'Nicht alle Bereiche konnten vollständig geprüft werden.'],
'no se pudo completar': ['could not be completed', 'não foi possível concluir', 'vérification impossible', 'Prüfung nicht abgeschlossen'],
'No se pudo leer la velocidad de todos los módulos de RAM.': ['The speed of all RAM modules could not be read.', 'Não foi possível ler a velocidade de todos os módulos de RAM.', 'Impossible de lire la vitesse de toutes les barrettes de RAM.', 'Die Geschwindigkeit konnte nicht für alle RAM-Module gelesen werden.'],
'Pausas del sistema': ['System pauses', 'Pausas do sistema', 'Pauses du système', 'Systempausen'],
'Pico del sistema sin driver identificado': ['System peak without an identified driver', 'Pico do sistema sem driver identificado', 'Pic du système sans pilote identifié', 'Systemspitze ohne identifizierten Treiber'],
'Pico medido en un driver: {0}': ['Measured driver peak: {0}', 'Pico medido em um driver: {0}', 'Pic mesuré dans un pilote : {0}', 'Gemessene Treiberspitze: {0}'],
'Driver externo más lento: {0} ({1})': ['Slowest external driver: {0} ({1})', 'Driver externo mais lento: {0} ({1})', 'Pilote externe le plus lent : {0} ({1})', 'Langsamster externer Treiber: {0} ({1})'],
'RAM a {0} MT/s en {1} módulos; coincide con la velocidad de sus etiquetas.': ['RAM at {0} MT/s across {1} modules; this matches their labeled speed.', 'RAM a {0} MT/s em {1} módulos; corresponde à velocidade das etiquetas.', 'RAM à {0} MT/s sur {1} barrettes ; cela correspond à leur vitesse indiquée.', 'RAM mit {0} MT/s in {1} Modulen; dies entspricht der Geschwindigkeit auf den Etiketten.'],
'RAM a {0} MT/s; la etiqueta indica {1} MT/s. No se ha leído el estado del perfil EXPO/XMP.': ['RAM at {0} MT/s; the label indicates {1} MT/s. The EXPO/XMP profile state has not been read.', 'RAM a {0} MT/s; a etiqueta indica {1} MT/s. O estado do perfil EXPO/XMP não foi lido.', 'RAM à {0} MT/s ; l’étiquette indique {1} MT/s. L’état du profil EXPO/XMP n’a pas été lu.', 'RAM mit {0} MT/s; das Etikett nennt {1} MT/s. Der Status des EXPO/XMP-Profils wurde nicht ausgelesen.'],
'Revisa el dispositivo y compara otra medición antes de cambiar su driver.': ['Check the device and compare another measurement before changing its driver.', 'Verifique o dispositivo e compare outra medição antes de mudar o driver.', 'Vérifiez le périphérique et comparez une autre mesure avant de changer son pilote.', 'Prüfe das Gerät und vergleiche eine weitere Messung, bevor du seinen Treiber änderst.'],
'Revisión parcial': ['Partial review', 'Revisão parcial', 'Vérification partielle', 'Teilprüfung'],
'Revisión parcial: faltan datos': ['Partial review: data is missing', 'Revisão parcial: faltam dados', 'Vérification partielle : données manquantes', 'Teilprüfung: Daten fehlen'],
'Si notas pausas, vuelve a medir y compara los resultados.': ['If you notice pauses, measure again and compare the results.', 'Se notar pausas, meça novamente e compare os resultados.', 'Si vous remarquez des pauses, mesurez à nouveau et comparez les résultats.', 'Wenn du Pausen bemerkst, miss erneut und vergleiche die Ergebnisse.'],
'Un pico de la traza no demuestra la causa de un tirón.': ['A trace peak does not prove the cause of a stutter.', 'Um pico no rastreamento não comprova a causa de um engasgo.', 'Un pic dans la trace ne prouve pas la cause d’une saccade.', 'Eine Spitze in der Aufzeichnung beweist nicht die Ursache eines Rucklers.'],
'Uso del equipo': ['System usage', 'Uso do computador', 'Utilisation de l’ordinateur', 'Systemauslastung'],
'Valores del plan': ['Power plan values', 'Valores do plano', 'Valeurs du mode d’alimentation', 'Energieplaneinstellungen'],
'Vigia · {0}: {1} · {2}': ['Vigia · {0}: {1} · {2}', 'Vigia · {0}: {1} · {2}', 'Vigia · {0}: {1} · {2}', 'Vigia · {0}: {1} · {2}'],
'Sugerencias distingue los picos del núcleo de los drivers y no atribuye la causa de los tirones sin pruebas.': ['Suggestions separates kernel peaks from driver peaks and does not assign the cause of stutters without evidence.', 'Sugestões distingue picos do núcleo e dos drivers e não atribui a causa dos engasgos sem provas.', 'Suggestions distingue les pics du noyau de ceux des pilotes et n’attribue pas la cause des saccades sans preuve.', 'Vorschläge unterscheidet Kernel- und Treiberspitzen und schreibt Rucklern ohne Belege keine Ursache zu.'],
'El DNS guardado permite abrir Red sin medir; se conservan las sugerencias informativas de HAGS y energía.': ['The saved DNS result lets you open Network without measuring; informational HAGS and power suggestions are retained.', 'O resultado DNS salvo permite abrir Rede sem medir; as sugestões informativas de HAGS e energia são mantidas.', 'Le résultat DNS enregistré permet d’ouvrir Réseau sans lancer de mesure ; les suggestions informatives sur HAGS et l’alimentation sont conservées.', 'Das gespeicherte DNS-Ergebnis öffnet Netzwerk ohne Messung; Hinweise zu HAGS und Energie bleiben erhalten.'],
'Si faltan datos, la revisión es parcial y no muestra 100. La RAM usa la misma interpretación por módulo y no supone que EXPO/XMP esté apagado.': ['If data is missing, the review is partial and does not show 100. RAM uses the same per-module interpretation and does not assume EXPO/XMP is off.', 'Se faltam dados, a revisão é parcial e não mostra 100. A RAM usa a mesma interpretação por módulo e não supõe que EXPO/XMP esteja desligado.', 'Si des données manquent, la vérification est partielle et n’affiche pas 100. La RAM utilise la même interprétation par barrette sans supposer qu’EXPO/XMP est désactivé.', 'Bei fehlenden Daten bleibt die Prüfung unvollständig und zeigt keine 100 an. RAM verwendet dieselbe Auswertung pro Modul und nimmt nicht an, dass EXPO/XMP ausgeschaltet ist.'],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(f, 'utf8'), bom = raw.charCodeAt(0) === 0xfeff;
  const data = JSON.parse(bom ? raw.slice(1) : raw);
  let n = 0;
  for (const [key, values] of Object.entries(T)) {
    if (values.length !== 4) throw new Error('faltan idiomas: ' + key);
    if (data[key] !== values[i]) { data[key] = values[i]; n++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(data));
  console.log(lang, n);
});
