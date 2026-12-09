'use strict';
// Textos de «Dejarla al máximo» (BIOS) y del cable de la pantalla (Sugerencias). Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const same = s => [s, s, s, s];
const T = {
  // nombres de la BIOS (BiosMax.Names): no se traducen
  'AMD EXPO': same('AMD EXPO'), 'Intel XMP': same('Intel XMP'), 'Re-Size BAR Support': same('Re-Size BAR Support'),
  'Above 4G Decoding': same('Above 4G Decoding'), 'Above 4G memory/Crypto Currency mining': same('Above 4G memory/Crypto Currency mining'),
  'Dejarla al máximo': ['Max it out', 'Deixar no máximo', 'Tout au maximum', 'Aufs Maximum'],
  'Lo que da rendimiento sin overclock: nada de PBO, voltajes ni frecuencias.': ['What gives performance without overclocking: no PBO, voltages or frequencies.',
    'O que dá desempenho sem overclock: nada de PBO, tensões nem frequências.', 'Ce qui donne des performances sans overclocking : pas de PBO, de tensions ni de fréquences.',
    'Was Leistung ohne Übertakten bringt: kein PBO, keine Spannungen, keine Frequenzen.'],
  'Ya está': ['Done', 'Pronto', 'Déjà fait', 'Erledigt'],
  'Falta': ['Missing', 'Falta', 'À faire', 'Fehlt'],
  'Después': ['Later', 'Depois', 'Ensuite', 'Danach'],
  'Sin leer': ['Not read', 'Sem leitura', 'Non lu', 'Nicht gelesen'],
  'Guardando…': ['Saving…', 'Salvando…', 'Enregistrement…', 'Wird gespeichert…'],
  'Tu BIOS ya está al máximo sin overclock. No hay nada más que cambiar.': ['Your BIOS is already maxed out without overclocking. There is nothing else to change.',
    'Sua BIOS já está no máximo sem overclock. Não há mais nada a mudar.', 'Votre BIOS est déjà au maximum sans overclocking. Il n’y a rien d’autre à changer.',
    'Dein BIOS ist schon ohne Übertakten am Maximum. Es gibt nichts mehr zu ändern.'],
  'Hay 1 cambio que Vigia puede guardar por ti. Se aplica al reiniciar.': ['There is 1 change Vigia can save for you. It applies when you restart.',
    'Há 1 alteração que o Vigia pode salvar por você. Ela vale ao reiniciar.', 'Il y a 1 changement que Vigia peut enregistrer pour vous. Il s’applique au redémarrage.',
    'Es gibt 1 Änderung, die Vigia für dich speichern kann. Sie greift beim Neustart.'],
  'Hay {0} cambios que Vigia puede guardar por ti. Se aplican al reiniciar.': ['There are {0} changes Vigia can save for you. They apply when you restart.',
    'Há {0} alterações que o Vigia pode salvar por você. Elas valem ao reiniciar.', 'Il y a {0} changements que Vigia peut enregistrer pour vous. Ils s’appliquent au redémarrage.',
    'Es gibt {0} Änderungen, die Vigia für dich speichern kann. Sie greifen beim Neustart.'],
  'Tu placa no deja cambiar la BIOS desde Windows: hazlo a mano con la ruta de cada punto.': ['Your motherboard does not let Windows change the BIOS: do it by hand using the path of each item.',
    'Sua placa não deixa mudar a BIOS pelo Windows: faça à mão com o caminho de cada item.', 'Votre carte mère ne laisse pas Windows modifier le BIOS : faites-le à la main avec le chemin de chaque point.',
    'Dein Mainboard lässt das BIOS nicht aus Windows ändern: Mach es von Hand mit dem Pfad jedes Punkts.'],
  'Lo que falta depende de otro paso o no se pudo leer: mira cada punto.': ['What is missing depends on another step or could not be read: check each item.',
    'O que falta depende de outro passo ou não pôde ser lido: veja cada item.', 'Ce qui manque dépend d’une autre étape ou n’a pas pu être lu : regardez chaque point.',
    'Was fehlt, hängt von einem anderen Schritt ab oder ließ sich nicht lesen: Sieh dir jeden Punkt an.'],
  'Qué puede pasar': ['What can happen', 'O que pode acontecer', 'Ce qui peut arriver', 'Was passieren kann'],
  'Perfil de la RAM: si tu RAM no aguanta su perfil, el PC puede no arrancar o colgarse. Muchas placas vuelven solas a lo seguro tras 2 o 3 intentos; si no, se arregla borrando la CMOS.': [
    'RAM profile: if your RAM cannot handle its profile, the PC may fail to boot or freeze. Many motherboards go back to safe settings on their own after 2 or 3 tries; if not, clearing the CMOS fixes it.',
    'Perfil da RAM: se sua RAM não aguentar o perfil, o PC pode não iniciar ou travar. Muitas placas voltam sozinhas ao seguro após 2 ou 3 tentativas; se não, resolve-se limpando a CMOS.',
    'Profil de la RAM : si votre RAM ne tient pas son profil, le PC peut ne pas démarrer ou se figer. Beaucoup de cartes mères reviennent seules aux réglages sûrs après 2 ou 3 essais ; sinon, effacer la CMOS règle le problème.',
    'RAM-Profil: Hält dein RAM sein Profil nicht aus, startet der PC eventuell nicht oder friert ein. Viele Mainboards kehren nach 2 oder 3 Versuchen von selbst zu sicheren Werten zurück; sonst hilft ein CMOS-Reset.'],
  'Resizable BAR y Above 4G: necesitan arranque UEFI. En algún juego viejo puede rendir un poco menos.': [
    'Resizable BAR and Above 4G: they need UEFI boot. Some old games may run slightly slower.',
    'Resizable BAR e Above 4G: precisam de inicialização UEFI. Algum jogo antigo pode render um pouco menos.',
    'Resizable BAR et Above 4G : ils nécessitent un démarrage UEFI. Certains vieux jeux peuvent tourner un peu moins bien.',
    'Resizable BAR und Above 4G: Sie brauchen UEFI-Start. Manches alte Spiel läuft eventuell etwas langsamer.'],
  'Memory Context Restore: en algunas placas, con el perfil de la RAM puesto, el PC no arranca o falla. Se arregla igual, borrando la CMOS.': [
    'Memory Context Restore: on some motherboards, with the RAM profile on, the PC fails to boot or crashes. It is fixed the same way, by clearing the CMOS.',
    'Memory Context Restore: em algumas placas, com o perfil da RAM ativo, o PC não inicia ou falha. Resolve-se igual, limpando a CMOS.',
    'Memory Context Restore : sur certaines cartes mères, avec le profil de la RAM actif, le PC ne démarre pas ou plante. Cela se règle de la même façon, en effaçant la CMOS.',
    'Memory Context Restore: Auf manchen Mainboards startet der PC mit aktivem RAM-Profil nicht oder stürzt ab. Es hilft genauso ein CMOS-Reset.'],
  'Vigia guarda una copia antes de cambiar nada y puedes volver a como estaba desde aquí.': [
    'Vigia saves a copy before changing anything, and you can go back to how it was from here.',
    'O Vigia salva uma cópia antes de mudar qualquer coisa, e você pode voltar a como estava por aqui.',
    'Vigia enregistre une copie avant de changer quoi que ce soit, et vous pouvez revenir à l’état d’avant d’ici.',
    'Vigia speichert vor jeder Änderung eine Kopie, und du kannst von hier aus zum vorherigen Zustand zurück.'],
  'No toca overclock (PBO, Curve Optimizer, voltajes, frecuencias): da más calor y consumo, puede volver inestable el PC y AMD no lo cubre en la garantía.': [
    'It does not touch overclocking (PBO, Curve Optimizer, voltages, frequencies): it means more heat and power draw, can make the PC unstable, and AMD does not cover it under warranty.',
    'Não mexe em overclock (PBO, Curve Optimizer, tensões, frequências): dá mais calor e consumo, pode deixar o PC instável e a AMD não cobre na garantia.',
    'Il ne touche pas à l’overclocking (PBO, Curve Optimizer, tensions, fréquences) : plus de chaleur et de consommation, le PC peut devenir instable et AMD ne le couvre pas par la garantie.',
    'Übertakten (PBO, Curve Optimizer, Spannungen, Frequenzen) bleibt unberührt: Es bringt mehr Wärme und Verbrauch, kann den PC instabil machen, und AMD deckt es nicht durch die Garantie.'],
  // C# (BiosMax.cs, BiosSetup.cs)
  'Perfil de la RAM (EXPO)': ['RAM profile (EXPO)', 'Perfil da RAM (EXPO)', 'Profil de la RAM (EXPO)', 'RAM-Profil (EXPO)'],
  'Perfil de la RAM (XMP)': ['RAM profile (XMP)', 'Perfil da RAM (XMP)', 'Profil de la RAM (XMP)', 'RAM-Profil (XMP)'],
  'Activado: la RAM va a la velocidad de su etiqueta.': ['On: the RAM runs at its rated speed.', 'Ativado: a RAM vai na velocidade da etiqueta.',
    'Activé : la RAM tourne à la vitesse de son étiquette.', 'An: Der RAM läuft mit der Geschwindigkeit auf seinem Etikett.'],
  'Apagado: la RAM va más lenta que su etiqueta.': ['Off: the RAM runs slower than its rated speed.', 'Desligado: a RAM vai mais devagar que a etiqueta.',
    'Désactivé : la RAM tourne moins vite que son étiquette.', 'Aus: Der RAM läuft langsamer als auf seinem Etikett.'],
  'Apagado: la gráfica solo ve 256 MB de su memoria a la vez.': ['Off: the graphics card only exposes 256 MB of its memory at a time.',
    'Desligado: a placa de vídeo só mostra 256 MB da memória de cada vez.', 'Désactivé : la carte graphique n’expose que 256 Mo de sa mémoire à la fois.',
    'Aus: Die Grafikkarte zeigt nur 256 MB ihres Speichers auf einmal.'],
  'Apagado: Resizable BAR lo necesita.': ['Off: Resizable BAR needs it.', 'Desligado: o Resizable BAR precisa dele.', 'Désactivé : Resizable BAR en a besoin.', 'Aus: Resizable BAR braucht es.'],
  'Activado: Resizable BAR lo necesita y está funcionando.': ['On: Resizable BAR needs it and is working.', 'Ativado: o Resizable BAR precisa dele e está funcionando.',
    'Activé : Resizable BAR en a besoin et fonctionne.', 'An: Resizable BAR braucht es und funktioniert.'],
  'Primero el perfil de la RAM: después de reiniciar, vuelve aquí.': ['RAM profile first: after restarting, come back here.', 'Primeiro o perfil da RAM: depois de reiniciar, volte aqui.',
    'D’abord le profil de la RAM : après le redémarrage, revenez ici.', 'Zuerst das RAM-Profil: Komm nach dem Neustart hierher zurück.'],
  'Activado: el PC arranca sin volver a probar la RAM.': ['On: the PC boots without testing the RAM again.', 'Ativado: o PC inicia sem testar a RAM de novo.',
    'Activé : le PC démarre sans retester la RAM.', 'An: Der PC startet, ohne den RAM erneut zu testen.'],
  'No está activado: en cada encendido vuelve a probar la RAM y tarda más en arrancar.': ['Not on: it tests the RAM again at every power-on and takes longer to boot.',
    'Não está ativado: a cada vez que liga testa a RAM de novo e demora mais para iniciar.', 'Pas activé : à chaque allumage, la RAM est retestée et le démarrage est plus long.',
    'Nicht an: Bei jedem Einschalten wird der RAM neu getestet, und der Start dauert länger.'],
  'Solo acorta el arranque. Vigia no pudo leer este ajuste.': ['It only shortens boot time. Vigia could not read this setting.',
    'Só encurta a inicialização. O Vigia não conseguiu ler este ajuste.', 'Il raccourcit seulement le démarrage. Vigia n’a pas pu lire ce réglage.',
    'Es verkürzt nur den Start. Vigia konnte diese Einstellung nicht lesen.'],
  'Búscalo en el menú de la RAM o de overclock de la BIOS y ponlo en Enabled.': ['Look for it in the BIOS RAM or overclocking menu and set it to Enabled.',
    'Procure no menu da RAM ou de overclock da BIOS e coloque em Enabled.', 'Cherchez-le dans le menu RAM ou overclocking du BIOS et mettez-le sur Enabled.',
    'Such es im RAM- oder Übertaktungsmenü des BIOS und stell es auf Enabled.'],
  'Arranca más rápido: no vuelve a probar la RAM en cada encendido.': ['Boots faster: it does not test the RAM again at every power-on.',
    'Inicia mais rápido: não testa a RAM de novo a cada vez que liga.', 'Démarre plus vite : la RAM n’est pas retestée à chaque allumage.',
    'Startet schneller: Der RAM wird nicht bei jedem Einschalten neu getestet.'],
  'Se activa en la BIOS: {0}': ['It is turned on in the BIOS: {0}', 'Ativa-se na BIOS: {0}', 'Il s’active dans le BIOS : {0}', 'Wird im BIOS aktiviert: {0}'],
  'Supr al encender, F7, {0} → «{1}»: {2}. Guarda con F10.': ['Del at power-on, F7, {0} → “{1}”: {2}. Save with F10.', 'Del ao ligar, F7, {0} → «{1}»: {2}. Salve com F10.',
    'Suppr à l’allumage, F7, {0} → « {1} » : {2}. Enregistrez avec F10.', 'Entf beim Einschalten, F7, {0} → „{1}“: {2}. Mit F10 speichern.'],
  'En la BIOS: {0} → «{1}»: {2}. Guarda con F10.': ['In the BIOS: {0} → “{1}”: {2}. Save with F10.', 'Na BIOS: {0} → «{1}»: {2}. Salve com F10.',
    'Dans le BIOS : {0} → « {1} » : {2}. Enregistrez avec F10.', 'Im BIOS: {0} → „{1}“: {2}. Mit F10 speichern.'],
  // Cable de la pantalla (Rig.cs)
  'Cable de la pantalla': ['Display cable', 'Cabo do monitor', 'Câble de l’écran', 'Bildschirmkabel'],
  'Enchufada a tu {0}.': ['Plugged into your {0}.', 'Ligado na sua {0}.', 'Branché sur votre {0}.', 'An deiner {0} angeschlossen.'],
  'Las {0} pantallas están enchufadas a tu {1}.': ['All {0} displays are plugged into your {1}.', 'Os {0} monitores estão ligados na sua {1}.',
    'Les {0} écrans sont branchés sur votre {1}.', 'Alle {0} Bildschirme sind an deiner {1} angeschlossen.'],
  'Apaga el PC y pasa el cable de la salida de la placa (junto a los USB) a una salida de tu {0}.': [
    'Turn off the PC and move the cable from the motherboard output (next to the USB ports) to an output on your {0}.',
    'Desligue o PC e passe o cabo da saída da placa-mãe (junto às USB) para uma saída da sua {0}.',
    'Éteignez le PC et déplacez le câble de la sortie de la carte mère (à côté des ports USB) vers une sortie de votre {0}.',
    'Schalte den PC aus und steck das Kabel vom Mainboard-Ausgang (neben den USB-Anschlüssen) an einen Ausgang deiner {0}.'],
  '{0} está enchufada a la placa': ['{0} is plugged into the motherboard', '{0} está ligado na placa-mãe', '{0} est branché sur la carte mère', '{0} ist am Mainboard angeschlossen'],
  '{0} están enchufadas a la placa': ['{0} are plugged into the motherboard', '{0} estão ligados na placa-mãe', '{0} sont branchés sur la carte mère', '{0} sind am Mainboard angeschlossen'],
  '{0}, no a tu {1}. Los juegos en esa pantalla van por la gráfica integrada o copian cada imagen a la placa: menos FPS y más retraso.': [
    '{0}, not your {1}. Games on that display run on the integrated graphics or copy every frame to the motherboard: fewer FPS and more lag.',
    '{0}, não na sua {1}. Os jogos nesse monitor vão pela gráfica integrada ou copiam cada imagem para a placa: menos FPS e mais atraso.',
    '{0}, pas sur votre {1}. Les jeux sur cet écran passent par la puce graphique intégrée ou copient chaque image vers la carte mère : moins de FPS et plus de latence.',
    '{0}, nicht an deiner {1}. Spiele auf diesem Bildschirm laufen über die integrierte Grafik oder kopieren jedes Bild zum Mainboard: weniger FPS und mehr Verzögerung.'],
  '{0}, no a tu {1}. Si juegas en esa pantalla, pásala a la tarjeta gráfica.': [
    '{0}, not your {1}. If you play on that display, move it to the graphics card.',
    '{0}, não na sua {1}. Se joga nesse monitor, passe-o para a placa de vídeo.',
    '{0}, pas sur votre {1}. Si vous jouez sur cet écran, branchez-le sur la carte graphique.',
    '{0}, nicht an deiner {1}. Wenn du auf diesem Bildschirm spielst, steck ihn an die Grafikkarte.'],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
const missing = Object.keys(T).filter(es => !known.has(es));
if (missing.length) console.log('sin uso en strings.json:', JSON.stringify(missing));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
