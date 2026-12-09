'use strict';
// Red: «Medir mi red» (DNS y velocidad con animación). Orden: inglés, portugués, francés, alemán.
// GPU Package / GPU Power son nombres de sensores (como CPU Package): se quedan igual en todos los idiomas.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'Medir mi red': ['Test my network', 'Medir minha rede', 'Mesurer mon réseau', 'Netzwerk messen'],
  'DNS medidos': ['Measured DNS', 'DNS medidos', 'DNS mesurés', 'Gemessene DNS'],
  'Probando los DNS…': ['Testing DNS…', 'Testando os DNS…', 'Test des DNS…', 'DNS werden getestet…'],
  'Midiendo la velocidad…': ['Measuring speed…', 'Medindo a velocidade…', 'Mesure du débit…', 'Geschwindigkeit wird gemessen…'],
  'GPU Package': ['GPU Package', 'GPU Package', 'GPU Package', 'GPU Package'],
  'GPU Power': ['GPU Power', 'GPU Power', 'GPU Power', 'GPU Power'],
};
const TIP = 'Prueba qué DNS contesta antes y mide tu bajada y subida con el servidor de velocidad de Cloudflare (unos 20 s). No cambia nada; gasta datos según tu velocidad (como mucho 300 MB).';
T[TIP] = [
  'Tests which DNS answers fastest and measures your download and upload with Cloudflare\'s speed server (about 20 s). It changes nothing; it uses data depending on your speed (300 MB at most).',
  'Testa qual DNS responde mais rápido e mede seu download e upload com o servidor de velocidade da Cloudflare (cerca de 20 s). Não muda nada; gasta dados conforme sua velocidade (no máximo 300 MB).',
  'Teste quel DNS répond le plus vite et mesure ton débit descendant et montant avec le serveur de vitesse de Cloudflare (environ 20 s). Rien n\'est modifié ; consomme des données selon ton débit (300 Mo au maximum).',
  'Prüft, welcher DNS am schnellsten antwortet, und misst Download und Upload mit dem Geschwindigkeitsserver von Cloudflare (etwa 20 s). Es wird nichts geändert; verbraucht je nach Geschwindigkeit Daten (höchstens 300 MB).',
];
const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!strings.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
