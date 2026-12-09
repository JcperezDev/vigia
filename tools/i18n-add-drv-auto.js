'use strict';
// Drivers: comprobación automática al entrar, panel de estado y «Comprobar de nuevo». Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'Comprobar de nuevo': ['Check again', 'Verificar de novo', 'Vérifier à nouveau', 'Erneut prüfen'],
  'Comprobando…': ['Checking…', 'Verificando…', 'Vérification…', 'Wird geprüft…'],
  'Comprobando con NVIDIA y AMD…': ['Checking with NVIDIA and AMD…', 'Verificando com a NVIDIA e a AMD…', 'Vérification auprès de NVIDIA et AMD…', 'Abgleich mit NVIDIA und AMD…'],
  'Se compara tu versión con la última publicada. No se instala nada.': ['Your version is compared with the latest one published. Nothing gets installed.', 'Sua versão é comparada com a última publicada. Nada é instalado.', 'Votre version est comparée à la dernière publiée. Rien n\'est installé.', 'Deine Version wird mit der neuesten veröffentlichten verglichen. Es wird nichts installiert.'],
  'No se pudo comprobar': ['Couldn\'t check', 'Não foi possível verificar', 'Vérification impossible', 'Prüfung nicht möglich'],
  'Revisa la conexión y pulsa «Comprobar de nuevo».': ['Check your connection and press “Check again”.', 'Verifique a conexão e clique em “Verificar de novo”.', 'Vérifiez la connexion et cliquez sur « Vérifier à nouveau ».', 'Prüfe die Verbindung und klicke auf „Erneut prüfen“.'],
  'Nada que comparar': ['Nothing to compare', 'Nada para comparar', 'Rien à comparer', 'Nichts zu vergleichen'],
  'No hay gráfica NVIDIA o AMD ni chipset de AMD en este PC.': ['There\'s no NVIDIA or AMD graphics card or AMD chipset in this PC.', 'Não há placa de vídeo NVIDIA ou AMD nem chipset AMD neste PC.', 'Aucune carte graphique NVIDIA ou AMD ni chipset AMD dans ce PC.', 'In diesem PC gibt es keine NVIDIA- oder AMD-Grafikkarte und keinen AMD-Chipsatz.'],
  'Hay 1 actualización disponible': ['1 update available', '1 atualização disponível', '1 mise à jour disponible', '1 Update verfügbar'],
  'Hay {0} actualizaciones disponibles': ['{0} updates available', '{0} atualizações disponíveis', '{0} mises à jour disponibles', '{0} Updates verfügbar'],
  'Lo que se pudo comparar está al día': ['What could be compared is up to date', 'O que foi possível comparar está atualizado', 'Ce qui a pu être comparé est à jour', 'Was verglichen werden konnte, ist aktuell'],
  'Todo al día': ['All up to date', 'Tudo atualizado', 'Tout est à jour', 'Alles aktuell'],
  'Primero pulsa «Comprobar de nuevo».': ['First press “Check again”.', 'Primeiro clique em “Verificar de novo”.', 'Clique d\'abord sur « Vérifier à nouveau ».', 'Klicke zuerst auf „Erneut prüfen“.'],
  'Gráfica y chipset de NVIDIA y AMD. Al abrir la sección pregunta la última versión a la web de NVIDIA y AMD; no baja ni instala nada. Instalar va con tu botón': null,
};
const strings = JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, ''));
const known = new Set(strings);
const en0 = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8').replace(/^\ufeff/, ''));
// el texto de Ayuda: se toma la traducción vieja y se cambia solo la frase de cuándo se conecta
const helpOld = Object.keys(en0).find((k) => k.startsWith('Gráfica y chipset de NVIDIA y AMD. Solo se conecta al pulsar'));
const helpNew = [...known].find((k) => k.startsWith('Gráfica y chipset de NVIDIA y AMD. Al abrir la sección'));
console.log('ayuda vieja:', !!helpOld, '· nueva:', !!helpNew);
const HELP = {
  en: ['Only connects when you press “Check for updates”.', 'When you open the section it asks the NVIDIA and AMD websites for the latest version; it doesn\'t download or install anything.'],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (!tr) continue;
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  if (helpOld && helpNew && !data[helpNew]) console.log(lang, 'AYUDA VIEJA =', JSON.stringify(data[helpOld]));
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
