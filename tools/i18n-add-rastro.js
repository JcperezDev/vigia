'use strict';
// Rastro de fallos al buscar actualizaciones (0.21.14) y animación de Sugerencias. node.exe tools/i18n-add-rastro.js < /dev/null
// Las líneas de ui.log no se traducen: se dejan igual en los cuatro idiomas.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const same = (s) => [s, s, s, s];
const T = {
  "Si buscar actualizaciones falla, Vigia anota la causa (red, tiempo agotado o límite de GitHub) en su registro. Antes no quedaba rastro.": [
    "If checking for updates fails, Vigia writes the cause (network, timeout or GitHub limit) to its log. Before, nothing was left behind.",
    "Se a busca de atualizações falhar, o Vigia anota a causa (rede, tempo esgotado ou limite do GitHub) no registro. Antes não ficava rastro.",
    "Si la recherche de mises à jour échoue, Vigia note la cause (réseau, délai dépassé ou limite de GitHub) dans son journal. Avant, il ne restait aucune trace.",
    "Wenn die Suche nach Updates fehlschlägt, schreibt Vigia die Ursache (Netzwerk, Zeitüberschreitung oder GitHub-Limit) ins Protokoll. Vorher blieb keine Spur."],
  ", pide esperar {0} s": same(", pide esperar {0} s"),
  ", quedan {0}/{1} consultas": same(", quedan {0}/{1} consultas"),
  ", se renueva a las {0}": same(", se renueva a las {0}"),
  "· GitHub contestó {0}": same("· GitHub contestó {0}"),
  "(tiempo agotado o cancelado)": same("(tiempo agotado o cancelado)"),
  "actualizaciones: intento {0} falló a los {1} ms: {2}": same("actualizaciones: intento {0} falló a los {1} ms: {2}"),
  "actualizaciones: la API contestó {0}; la versión ({1}) se leyó de la página pública": same("actualizaciones: la API contestó {0}; la versión ({1}) se leyó de la página pública"),
  "actualizaciones: la pantalla esperó 90 s sin respuesta y soltó el botón": same("actualizaciones: la pantalla esperó 90 s sin respuesta y soltó el botón"),
  "HTTP {0}": same("HTTP {0}"),
  // animación de Sugerencias mientras revisa
  "Discos": ["Drives", "Discos", "Disques", "Laufwerke"],
  "Mando": ["Controller", "Controle", "Manette", "Controller"],
  "BIOS: si tu placa y versión de BIOS están en el catálogo de Vigia, ves todos tus ajustes y puedes cambiar los de opción o de encender/apagar. Lista previa, aviso de riesgos con casilla, copia para volver atrás y se aplican al reiniciar; Vigia nunca reinicia sola. Secure Boot, TPM, contraseñas, arranque y voltajes no se tocan.": ["BIOS: if your board and BIOS version are in Vigia's catalog, you see all your settings and can change the option and on/off ones. A preview list, a risk warning with a checkbox, a copy to go back, and they apply on restart; Vigia never restarts on its own. Secure Boot, TPM, passwords, boot and voltages are not touched.", "BIOS: se a sua placa e a versão da BIOS estão no catálogo do Vigia, você vê todos os seus ajustes e pode mudar os de opção ou de ligar/desligar. Lista prévia, aviso de riscos com caixa de seleção, cópia para voltar atrás e eles se aplicam ao reiniciar; o Vigia nunca reinicia sozinho. Secure Boot, TPM, senhas, inicialização e tensões não são tocados.", "BIOS : si votre carte mère et votre version de BIOS sont dans le catalogue de Vigia, vous voyez tous vos réglages et pouvez changer ceux à choix ou à activer/désactiver. Liste préalable, avertissement des risques avec case à cocher, copie pour revenir en arrière et application au redémarrage ; Vigia ne redémarre jamais seul. Secure Boot, TPM, mots de passe, démarrage et tensions ne sont pas touchés.", "BIOS: Wenn dein Mainboard und deine BIOS-Version im Katalog von Vigia sind, siehst du alle Einstellungen und kannst die mit Auswahl oder Ein/Aus ändern. Vorschauliste, Risikohinweis mit Häkchen, Kopie zum Zurückgehen, und sie gelten nach dem Neustart; Vigia startet nie von selbst neu. Secure Boot, TPM, Passwörter, Boot und Spannungen bleiben unberührt."],
  "Apps: filtro «Sin usar desde hace…» (1 mes, 3 meses, 6 meses o 1 año) con la fecha real en que Windows o Steam vieron la app abierta. Si no hay dato, no entra en la lista: no se inventan fechas. Desinstalar sigue siendo con tu botón.": ["Apps: «Not used for…» filter (1 month, 3 months, 6 months or 1 year) with the real date Windows or Steam saw the app open. If there is no data, it is left out: no dates are made up. Uninstalling still takes your button.", "Apps: filtro «Sem uso há…» (1 mês, 3 meses, 6 meses ou 1 ano) com a data real em que o Windows ou a Steam viram o app aberto. Se não há dado, ele não entra na lista: não se inventam datas. Desinstalar continua sendo com o seu botão.", "Apps : filtre « Inutilisé depuis… » (1 mois, 3 mois, 6 mois ou 1 an) avec la vraie date où Windows ou Steam ont vu l'app ouverte. Sans donnée, elle n'entre pas dans la liste : aucune date n'est inventée. La désinstallation reste à votre bouton.", "Apps: Filter «Nicht benutzt seit…» (1 Monat, 3 Monate, 6 Monate oder 1 Jahr) mit dem echten Datum, an dem Windows oder Steam die App geöffnet sah. Ohne Daten kommt sie nicht in die Liste: Es werden keine Daten erfunden. Deinstallieren geht weiterhin nur per Knopf."],
  "Sugerencias: al analizar sale una animación propia con lo que se revisa (red, CPU, GPU, memoria, discos y drivers) y la nota aparece al terminar. Ya no sale un «0» mientras revisa.": ["Suggestions: while analyzing you see its own animation with what is being checked (network, CPU, GPU, memory, drives and drivers), and the score appears at the end. A «0» no longer shows while checking.", "Sugestões: ao analisar aparece uma animação própria com o que está sendo verificado (rede, CPU, GPU, memória, discos e drivers) e a nota aparece no fim. Não aparece mais um «0» durante a verificação.", "Suggestions : pendant l'analyse, une animation propre montre ce qui est vérifié (réseau, CPU, GPU, mémoire, disques et pilotes) et la note apparaît à la fin. Plus de « 0 » pendant la vérification.", "Vorschläge: Beim Analysieren zeigt eine eigene Animation, was geprüft wird (Netzwerk, CPU, GPU, Arbeitsspeicher, Laufwerke und Treiber), und die Note erscheint am Ende. Während der Prüfung steht keine «0» mehr da."],
  "Ajustes de BIOS, apps sin usar y pantallas más limpias": ["BIOS settings, unused apps and cleaner screens", "Ajustes da BIOS, apps sem uso e telas mais limpas", "Réglages du BIOS, apps inutilisées et écrans plus clairs", "BIOS-Einstellungen, ungenutzte Apps und aufgeräumtere Ansichten"],
  "CPU": same("CPU"),
  "GPU": same("GPU"),
  "Revisando la red, la CPU, la GPU, la memoria, los discos y los drivers…": ["Checking the network, CPU, GPU, memory, drives and drivers…", "Verificando a rede, a CPU, a GPU, a memória, os discos e os drivers…", "Vérification du réseau, du CPU, du GPU, de la mémoire, des disques et des pilotes…", "Netzwerk, CPU, GPU, Arbeitsspeicher, Laufwerke und Treiber werden geprüft…"],
  // Apps: «Sin usar desde hace…» (Prefetch es el nombre de una carpeta de Windows)
  "Prefetch": same("Prefetch"),
  "Sin usar desde hace": ["Not used for", "Sem uso há", "Inutilisé depuis", "Nicht benutzt seit"],
  "Cualquier tiempo": ["Any time", "Qualquer tempo", "Peu importe", "Beliebig"],
  "1 año": ["1 year", "1 ano", "1 an", "1 Jahr"],
  "3 meses": ["3 months", "3 meses", "3 mois", "3 Monaten"],
  "6 meses": ["6 months", "6 meses", "6 mois", "6 Monaten"],
  "Usado por última vez el {0}": ["Last used on {0}", "Usado pela última vez em {0}", "Utilisé pour la dernière fois le {0}", "Zuletzt benutzt am {0}"],
  "Sin usar desde hace {0}: {1}.": ["Not used for {0}: {1}.", "Sem uso há {0}: {1}.", "Inutilisés depuis {0} : {1}.", "Nicht benutzt seit {0}: {1}."],
  "Sin dato de uso: {0}. Windows no anotó cuándo se abrieron, así que no salen aquí.": [
    "No usage data: {0}. Windows didn't record when they were opened, so they don't show up here.",
    "Sem dado de uso: {0}. O Windows não anotou quando foram abertos, então não aparecem aqui.",
    "Sans donnée d'utilisation : {0}. Windows n'a pas noté quand ils ont été ouverts, donc ils n'apparaissent pas ici.",
    "Ohne Nutzungsdaten: {0}. Windows hat nicht notiert, wann sie geöffnet wurden, daher erscheinen sie hier nicht."],
  "Nada lleva tanto tiempo sin usarse (de lo que tiene dato).": [
    "Nothing has gone unused that long (among what has data).",
    "Nada está sem uso há tanto tempo (do que tem dado).",
    "Rien n'est resté inutilisé aussi longtemps (parmi ce qui a une donnée).",
    "Nichts ist so lange unbenutzt (von dem, wofür es Daten gibt)."],
  "Este Windows no está anotando qué programas abres (lo de Inicio está apagado o parado y el servicio SysMain no actualiza su caché), así que solo se ve lo de la última semana y los juegos de Steam.": [
    "This Windows isn't recording which programs you open (Start tracking is off or stalled and the SysMain service isn't updating its cache), so only the last week and Steam games show up.",
    "Este Windows não está anotando quais programas você abre (o do Iniciar está desligado ou parado e o serviço SysMain não atualiza o cache), então só aparece a última semana e os jogos da Steam.",
    "Ce Windows ne note pas les programmes que vous ouvrez (le suivi de Démarrer est désactivé ou figé et le service SysMain ne met pas son cache à jour) : seuls la dernière semaine et les jeux Steam apparaissent.",
    "Dieses Windows notiert nicht, welche Programme du öffnest (die Start-Aufzeichnung ist aus oder steht still und der Dienst SysMain aktualisiert seinen Cache nicht), daher erscheinen nur die letzte Woche und Steam-Spiele."],
  "El menú Inicio deja de mostrar las apps que más usas, y en Apps «Sin usar desde hace» pierde ese dato.": [
    "The Start menu stops showing your most-used apps, and «Not used for» in Apps loses that data.",
    "O menu Iniciar deixa de mostrar os apps mais usados, e em Apps «Sem uso há» perde esse dado.",
    "Le menu Démarrer n'affiche plus vos applications les plus utilisées, et «Inutilisé depuis» dans Applications perd cette donnée.",
    "Das Startmenü zeigt deine meistgenutzten Apps nicht mehr, und «Nicht benutzt seit» unter Apps verliert diese Daten."],
};
const strings = JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, ''));
const known = new Set(Array.isArray(strings) ? strings : Object.keys(strings));
// las novedades (changelog.json) se traducen igual aunque no estén en strings.json
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es) && !/^Si buscar actualizaciones/.test(es)) { console.log('no está en strings.json, se salta: ' + es); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
