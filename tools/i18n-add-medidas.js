// Textos de: CL del perfil EXPO/XMP, ajustes que el usuario ya tenía y sensores despertando. Uso: node tools/i18n-add-medidas.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Ya lo tenías': ['Already set', 'Você já tinha', 'Déjà activé', 'Schon aktiv'],
  'Ya lo tenías puesto por tu cuenta (desde la configuración de Windows u otro programa): Vigia no tiene que cambiar nada.': [
    'You already had this set yourself (from Windows Settings or another program): Vigia has nothing to change.',
    'Você já tinha isso ativado por conta própria (nas configurações do Windows ou em outro programa): o Vigia não precisa mudar nada.',
    "Vous l'aviez déjà activé vous-même (depuis les paramètres de Windows ou un autre programme) : Vigia n'a rien à changer.",
    'Das hattest du schon selbst eingestellt (in den Windows-Einstellungen oder mit einem anderen Programm): Vigia muss nichts ändern.'],
  'CL del perfil EXPO/XMP grabado en el módulo, el que coincide con la velocidad actual. Si cambiaste los tiempos a mano en la BIOS, allí está el valor real.': [
    'CL from the EXPO/XMP profile stored on the module, the one matching the current speed. If you changed the timings by hand in the BIOS, the real value is there.',
    'CL do perfil EXPO/XMP gravado no módulo, o que corresponde à velocidade atual. Se você mudou os tempos à mão na BIOS, o valor real está lá.',
    "CL du profil EXPO/XMP enregistré dans le module, celui qui correspond à la vitesse actuelle. Si vous avez modifié les timings à la main dans le BIOS, la valeur réelle s'y trouve.",
    'CL aus dem im Modul gespeicherten EXPO/XMP-Profil, das zur aktuellen Geschwindigkeit passt. Wenn du die Timings im BIOS von Hand geändert hast, steht der echte Wert dort.'],
  'Leyendo sensores…': ['Reading sensors…', 'Lendo sensores…', 'Lecture des capteurs…', 'Sensoren werden gelesen…'],
  'No se pudieron revisar las opciones de arranque: Windows solo deja leerlas con permisos y Sensores de Vigia no respondió. Usa «Reparar», abajo a la izquierda.': [
    "The boot options couldn't be checked: Windows only allows reading them with permissions and Vigia Sensors didn't respond. Use “Repair”, bottom left.",
    'Não foi possível verificar as opções de inicialização: o Windows só permite lê-las com permissões e o Sensores do Vigia não respondeu. Use «Reparar», no canto inferior esquerdo.',
    "Impossible de vérifier les options de démarrage : Windows ne permet de les lire qu'avec des droits et Capteurs de Vigia n'a pas répondu. Utilisez « Réparer », en bas à gauche.",
    'Die Startoptionen konnten nicht geprüft werden: Windows erlaubt das Lesen nur mit Berechtigungen und Vigia-Sensoren hat nicht geantwortet. Nutze „Reparieren“ unten links.'],
  'Canales': ['Channels', 'Canais', 'Canaux', 'Kanäle'],
  'Un canal': ['Single channel', 'Canal único', 'Canal unique', 'Single-Channel'],
  '{0} canales': ['{0} channels', '{0} canais', '{0} canaux', '{0} Kanäle'],
  'Todos los módulos están en el mismo canal: en la placa suelen ir en ranuras alternas (mira el manual) para ir en doble canal.': [
    'All modules are on the same channel: they usually go in alternating slots on the board (check the manual) to run in dual channel.',
    'Todos os módulos estão no mesmo canal: na placa costumam ir em slots alternados (veja o manual) para funcionar em dual channel.',
    "Tous les modules sont sur le même canal : sur la carte, ils vont en général dans des emplacements alternés (voir le manuel) pour passer en double canal.",
    'Alle Module hängen am selben Kanal: Auf dem Board kommen sie meist in abwechselnde Steckplätze (siehe Handbuch), damit Dual-Channel läuft.'],
  '{0} módulo, según la placa (SMBIOS).': ['{0} module, as reported by the board (SMBIOS).', '{0} módulo, segundo a placa (SMBIOS).', '{0} module, selon la carte (SMBIOS).', '{0} Modul, laut Board (SMBIOS).'],
  '{0} módulos, según la placa (SMBIOS).': ['{0} modules, as reported by the board (SMBIOS).', '{0} módulos, segundo a placa (SMBIOS).', '{0} modules, selon la carte (SMBIOS).', '{0} Module, laut Board (SMBIOS).'],
  'La placa no dice en qué canal va cada módulo.': ["The board doesn't say which channel each module is on.", 'A placa não informa em qual canal está cada módulo.', "La carte n'indique pas sur quel canal se trouve chaque module.", 'Das Board gibt nicht an, an welchem Kanal jedes Modul hängt.'],
  'La RAM va por encima de su velocidad de fábrica, pero ningún perfil EXPO/XMP del módulo da un único CL a esta velocidad. Mira el CL en la BIOS.': [
    "The RAM runs above its factory speed, but no EXPO/XMP profile on the module gives a single CL at this speed. Check the CL in the BIOS.",
    'A RAM está acima da velocidade de fábrica, mas nenhum perfil EXPO/XMP do módulo dá um único CL nesta velocidade. Veja o CL na BIOS.',
    "La RAM tourne au-dessus de sa vitesse d'usine, mais aucun profil EXPO/XMP du module ne donne un CL unique à cette vitesse. Regardez le CL dans le BIOS.",
    'Der RAM läuft über seiner Werksgeschwindigkeit, aber kein EXPO/XMP-Profil des Moduls ergibt bei dieser Geschwindigkeit einen eindeutigen CL. Schau im BIOS nach.'],
  'Hay otro disco del mismo modelo: no se puede saber de cuál es cada lectura, así que sus datos salen N/D.': [
    "There's another disk of the same model: it's not possible to tell which reading belongs to which, so its data shows N/D.",
    'Há outro disco do mesmo modelo: não dá para saber de qual é cada leitura, então os dados aparecem como N/D.',
    "Il y a un autre disque du même modèle : impossible de savoir à qui appartient chaque mesure, ses données affichent donc N/D.",
    'Es gibt eine zweite Festplatte desselben Modells: Es lässt sich nicht sagen, welcher Messwert zu welcher gehört, daher stehen ihre Daten auf N/D.'],
  'La latencia de la RAM sale con el CL de tu perfil EXPO/XMP (por ejemplo CL30 a 6000), leído del propio módulo, y no con el de fábrica.': [
    'RAM latency now shows the CL from your EXPO/XMP profile (for example CL30 at 6000), read from the module itself, not the factory one.',
    'A latência da RAM aparece com o CL do seu perfil EXPO/XMP (por exemplo CL30 a 6000), lido do próprio módulo, e não com o de fábrica.',
    "La latence de la RAM affiche le CL de votre profil EXPO/XMP (par exemple CL30 à 6000), lu dans le module lui-même, et non celui d'usine.",
    'Die RAM-Latenz zeigt den CL deines EXPO/XMP-Profils (zum Beispiel CL30 bei 6000), direkt aus dem Modul gelesen, nicht den Werks-CL.'],
  'Memoria muestra cuántos canales usa tu RAM, según la placa.': [
    'Memory shows how many channels your RAM uses, as reported by the board.',
    'Memória mostra quantos canais sua RAM usa, segundo a placa.',
    'Mémoire indique combien de canaux utilise votre RAM, selon la carte.',
    'Arbeitsspeicher zeigt, wie viele Kanäle dein RAM nutzt, laut Board.'],
  'Salud de discos sin administrador: temperatura, vida, horas, encendidos y datos escritos llegan por «Sensores de Vigia».': [
    'Disk health without administrator: temperature, life, hours, power-ons and data written come through “Vigia Sensors”.',
    'Saúde dos discos sem administrador: temperatura, vida, horas, ligações e dados gravados chegam pelo «Sensores do Vigia».',
    'Santé des disques sans administrateur : température, durée de vie, heures, démarrages et données écrites arrivent via « Capteurs de Vigia ».',
    'Datenträger-Zustand ohne Administrator: Temperatur, Lebensdauer, Stunden, Einschaltvorgänge und geschriebene Daten kommen über „Vigia-Sensoren“.'],
  'Reloj del sistema revisa las opciones de arranque sin pedir permisos; si alguna está puesta, te dice cuál.': [
    'System clock checks the boot options without asking for permissions; if one is set, it tells you which.',
    'Relógio do sistema verifica as opções de inicialização sem pedir permissões; se alguma estiver ativa, diz qual.',
    "Horloge système vérifie les options de démarrage sans demander de droits ; si l'une est activée, elle vous dit laquelle.",
    'Systemuhr prüft die Startoptionen ohne Berechtigungen anzufordern; ist eine gesetzt, sagt sie dir welche.'],
  'Ajustes reconoce lo que ya tenías puesto desde la configuración de Windows: sale «Ya lo tenías».': [
    'Tweaks recognizes what you had already set from Windows Settings: it shows “Already set”.',
    'Ajustes reconhece o que você já tinha ativado nas configurações do Windows: aparece «Você já tinha».',
    "Réglages reconnaît ce que vous aviez déjà activé dans les paramètres de Windows : « Déjà activé » s'affiche.",
    'Tweaks erkennt, was du schon in den Windows-Einstellungen gesetzt hattest: Es steht „Schon aktiv“ da.'],
  'Herramientas: cada herramienta lleva su logo delante.': [
    'Tools: each tool has its logo in front.',
    'Ferramentas: cada ferramenta tem seu logo na frente.',
    'Outils : chaque outil a son logo devant.',
    'Werkzeuge: Jedes Werkzeug hat sein Logo davor.'],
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
