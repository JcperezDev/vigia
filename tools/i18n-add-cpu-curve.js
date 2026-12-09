'use strict';
// Textos de Curve Optimizer (CpuCurve.cs). node.exe tools/i18n-add-cpu-curve.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "{0} cálculos salieron mal: el procesador no aguanta −10.": [
    "{0} calculations came out wrong: the processor can’t handle −10.",
    "{0} cálculos deram errado: o processador não aguenta −10.",
    "{0} calculs sont faux : le processeur ne tient pas −10.",
    "{0} Berechnungen waren falsch: Der Prozessor verträgt −10 nicht."
  ],
  "a ratos": [
    "on and off",
    "de vez em quando",
    "par moments",
    "zeitweise"
  ],
  "BIOS con su propio CO → quitado": [
    "BIOS has its own CO → removed",
    "BIOS com CO próprio → removido",
    "BIOS avec son propre CO → retiré",
    "BIOS mit eigenem CO → entfernt"
  ],
  "Cambió el procesador o la BIOS: hay que volver a probarlo.": [
    "The processor or the BIOS changed: it needs testing again.",
    "O processador ou a BIOS mudou: é preciso testar de novo.",
    "Le processeur ou le BIOS a changé : il faut le retester.",
    "Prozessor oder BIOS haben sich geändert: Es muss neu getestet werden."
  ],
  "casi en reposo": [
    "almost idle",
    "quase em repouso",
    "presque au repos",
    "fast im Leerlauf"
  ],
  "con −10": [
    "at −10",
    "com −10",
    "à −10",
    "mit −10"
  ],
  "El PC se reinició durante la prueba: se quitó.": [
    "The PC restarted during the test: it was removed.",
    "O PC reiniciou durante o teste: foi removido.",
    "Le PC a redémarré pendant le test : il a été retiré.",
    "Der PC hat während des Tests neu gestartet: Es wurde entfernt."
  ],
  "El procesador avisó de errores (WHEA) desde que se puso: se quitó.": [
    "The processor reported errors (WHEA) since it was applied: it was removed.",
    "O processador relatou erros (WHEA) desde que foi aplicado: foi removido.",
    "Le processeur a signalé des erreurs (WHEA) depuis son application : il a été retiré.",
    "Der Prozessor hat seit dem Anwenden Fehler (WHEA) gemeldet: Es wurde entfernt."
  ],
  "El procesador avisó de errores (WHEA).": [
    "The processor reported errors (WHEA).",
    "O processador relatou erros (WHEA).",
    "Le processeur a signalé des erreurs (WHEA).",
    "Der Prozessor hat Fehler (WHEA) gemeldet."
  ],
  "El procesador no aceptó el cambio.": [
    "The processor didn’t accept the change.",
    "O processador não aceitou a alteração.",
    "Le processeur n’a pas accepté le changement.",
    "Der Prozessor hat die Änderung nicht angenommen."
  ],
  "El procesador no confirmó el cambio.": [
    "The processor didn’t confirm the change.",
    "O processador não confirmou a alteração.",
    "Le processeur n’a pas confirmé le changement.",
    "Der Prozessor hat die Änderung nicht bestätigt."
  ],
  "El procesador no contestó al leer el Curve Optimizer.": [
    "The processor didn’t respond when reading Curve Optimizer.",
    "O processador não respondeu ao ler o Curve Optimizer.",
    "Le processeur n’a pas répondu à la lecture du Curve Optimizer.",
    "Der Prozessor hat beim Lesen des Curve Optimizer nicht geantwortet."
  ],
  "el SMU no aceptó": [
    "the SMU didn’t accept",
    "o SMU não aceitou",
    "le SMU n’a pas accepté",
    "die SMU hat nicht angenommen"
  ],
  "El SMU no aceptó el cambio.": [
    "The SMU didn’t accept the change.",
    "O SMU não aceitou a alteração.",
    "Le SMU n’a pas accepté le changement.",
    "Die SMU hat die Änderung nicht angenommen."
  ],
  "En portátiles no: el fabricante fija los límites del procesador.": [
    "Not on laptops: the manufacturer sets the processor’s limits.",
    "Em notebooks não: o fabricante define os limites do processador.",
    "Pas sur les portables : le fabricant fixe les limites du processeur.",
    "Nicht auf Laptops: Der Hersteller legt die Grenzen des Prozessors fest."
  ],
  "Error en la prueba:": [
    "Test error:",
    "Erro no teste:",
    "Erreur pendant le test :",
    "Fehler im Test:"
  ],
  "Estable: se pone solo al iniciar Windows.": [
    "Stable: it’s applied on its own when Windows starts.",
    "Estável: é aplicado sozinho ao iniciar o Windows.",
    "Stable : il s’applique tout seul au démarrage de Windows.",
    "Stabil: Es wird beim Start von Windows automatisch angewendet."
  ],
  "Este procesador no acepta el módulo del SMU (0x{0}).": [
    "This processor doesn’t accept the SMU module (0x{0}).",
    "Este processador não aceita o módulo do SMU (0x{0}).",
    "Ce processeur n’accepte pas le module SMU (0x{0}).",
    "Dieser Prozessor akzeptiert das SMU-Modul nicht (0x{0})."
  ],
  "fallo → quitado": [
    "failure → removed",
    "falha → removido",
    "échec → retiré",
    "Fehler → entfernt"
  ],
  "Falta el módulo RyzenSMU.": [
    "The RyzenSMU module is missing.",
    "Falta o módulo RyzenSMU.",
    "Le module RyzenSMU est manquant.",
    "Das Modul RyzenSMU fehlt."
  ],
  "Falta PawnIO (el driver de sensores).": [
    "PawnIO (the sensor driver) is missing.",
    "Falta o PawnIO (o driver de sensores).",
    "PawnIO (le pilote des capteurs) est manquant.",
    "PawnIO (der Sensortreiber) fehlt."
  ],
  "Hay un juego o algo a pantalla completa: la prueba espera a que lo cierres.": [
    "A game or something is full screen: the test waits until you close it.",
    "Há um jogo ou algo em tela cheia: o teste espera você fechar.",
    "Un jeu ou autre chose est en plein écran : le test attend que vous le fermiez.",
    "Ein Spiel oder etwas anderes läuft im Vollbild: Der Test wartet, bis du es schließt."
  ],
  "inicio: {0} min": [
    "start: {0} min",
    "início: {0} min",
    "début : {0} min",
    "Start: {0} Min."
  ],
  "La BIOS ya trae otro Curve Optimizer: Vigia no lo pisa.": [
    "The BIOS already has another Curve Optimizer: Vigia won’t override it.",
    "A BIOS já tem outro Curve Optimizer: o Vigia não o substitui.",
    "Le BIOS a déjà un autre Curve Optimizer : Vigia ne l’écrase pas.",
    "Das BIOS hat bereits einen anderen Curve Optimizer: Vigia überschreibt ihn nicht."
  ],
  "La BIOS ya trae un Curve Optimizer propio: Vigia no lo pisa.": [
    "The BIOS already has its own Curve Optimizer: Vigia won’t override it.",
    "A BIOS já tem um Curve Optimizer próprio: o Vigia não o substitui.",
    "Le BIOS a déjà son propre Curve Optimizer : Vigia ne l’écrase pas.",
    "Das BIOS hat bereits einen eigenen Curve Optimizer: Vigia überschreibt ihn nicht."
  ],
  "Las placas A620 y A520 no permiten Curve Optimizer.": [
    "A620 and A520 boards don’t allow Curve Optimizer.",
    "As placas A620 e A520 não permitem Curve Optimizer.",
    "Les cartes A620 et A520 ne permettent pas le Curve Optimizer.",
    "A620- und A520-Boards erlauben keinen Curve Optimizer."
  ],
  "Midiendo cómo va de fábrica…": [
    "Measuring how it runs at stock…",
    "Medindo como funciona de fábrica…",
    "Mesure du comportement d’origine…",
    "Messe, wie er ab Werk läuft…"
  ],
  "Midiendo con −10…": [
    "Measuring at −10…",
    "Medindo com −10…",
    "Mesure à −10…",
    "Messe mit −10…"
  ],
  "no estable": [
    "not stable",
    "não estável",
    "pas stable",
    "nicht stabil"
  ],
  "No se pudo comprobar al iniciar.": [
    "It couldn’t be checked at startup.",
    "Não foi possível verificar ao iniciar.",
    "Impossible de vérifier au démarrage.",
    "Beim Start konnte es nicht geprüft werden."
  ],
  "No se pudo confirmar al quitarlo: reinicia y queda de fábrica.": [
    "Removal couldn’t be confirmed: restart and it’s back to stock.",
    "Não foi possível confirmar ao remover: reinicie e volta ao de fábrica.",
    "Le retrait n’a pas pu être confirmé : redémarrez et il revient d’origine.",
    "Das Entfernen konnte nicht bestätigt werden: Starte neu, dann ist er wieder ab Werk."
  ],
  "núcleo por núcleo": [
    "core by core",
    "núcleo por núcleo",
    "cœur par cœur",
    "Kern für Kern"
  ],
  "otro hardware → quitado": [
    "different hardware → removed",
    "outro hardware → removido",
    "autre matériel → retiré",
    "andere Hardware → entfernt"
  ],
  "PawnIO no abrió (0x{0}).": [
    "PawnIO didn’t open (0x{0}).",
    "O PawnIO não abriu (0x{0}).",
    "PawnIO ne s’est pas ouvert (0x{0}).",
    "PawnIO wurde nicht geöffnet (0x{0})."
  ],
  "pendiente → quitado": [
    "pending → removed",
    "pendente → removido",
    "en attente → retiré",
    "ausstehend → entfernt"
  ],
  "Prueba {0} %: carga a ratos": [
    "Test {0} %: on-and-off load",
    "Teste {0} %: carga de vez em quando",
    "Test {0} % : charge par moments",
    "Test {0} %: zeitweise Last"
  ],
  "Prueba {0} %: casi en reposo": [
    "Test {0} %: almost idle",
    "Teste {0} %: quase em repouso",
    "Test {0} % : presque au repos",
    "Test {0} %: fast im Leerlauf"
  ],
  "Prueba {0} %: núcleo por núcleo": [
    "Test {0} %: core by core",
    "Teste {0} %: núcleo por núcleo",
    "Test {0} % : cœur par cœur",
    "Test {0} %: Kern für Kern"
  ],
  "Prueba {0} %: todos los núcleos": [
    "Test {0} %: all cores",
    "Teste {0} %: todos os núcleos",
    "Test {0} % : tous les cœurs",
    "Test {0} %: alle Kerne"
  ],
  "Prueba cancelada.": [
    "Test cancelled.",
    "Teste cancelado.",
    "Test annulé.",
    "Test abgebrochen."
  ],
  "Prueba incompleta.": [
    "Test incomplete.",
    "Teste incompleto.",
    "Test incomplet.",
    "Test unvollständig."
  ],
  "Puesto al iniciar Windows.": [
    "Applied when Windows started.",
    "Aplicado ao iniciar o Windows.",
    "Appliqué au démarrage de Windows.",
    "Beim Start von Windows angewendet."
  ],
  "Quitado: el procesador vuelve a como venía.": [
    "Removed: the processor is back to how it came.",
    "Removido: o processador volta a como vinha.",
    "Retiré : le processeur revient à son état d’origine.",
    "Entfernt: Der Prozessor ist wieder wie ab Werk."
  ],
  "Reinicia y queda de fábrica.": [
    "Restart and it’s back to stock.",
    "Reinicie e volta ao de fábrica.",
    "Redémarrez et il revient d’origine.",
    "Starte neu, dann ist er wieder ab Werk."
  ],
  "Se calentó demasiado (95 °C).": [
    "It got too hot (95 °C).",
    "Esquentou demais (95 °C).",
    "Il a trop chauffé (95 °C).",
    "Er wurde zu heiß (95 °C)."
  ],
  "sin confirmar": [
    "unconfirmed",
    "sem confirmar",
    "non confirmé",
    "unbestätigt"
  ],
  "sin SMU": [
    "no SMU",
    "sem SMU",
    "sans SMU",
    "ohne SMU"
  ],
  "sin SMU:": [
    "no SMU:",
    "sem SMU:",
    "sans SMU :",
    "ohne SMU:"
  ],
  "Solo para procesadores AMD Ryzen.": [
    "Only for AMD Ryzen processors.",
    "Só para processadores AMD Ryzen.",
    "Uniquement pour les processeurs AMD Ryzen.",
    "Nur für AMD-Ryzen-Prozessoren."
  ],
  "Solo Ryzen 7000 y 9000 de escritorio.": [
    "Only desktop Ryzen 7000 and 9000.",
    "Só Ryzen 7000 e 9000 de desktop.",
    "Uniquement les Ryzen 7000 et 9000 de bureau.",
    "Nur Desktop-Ryzen 7000 und 9000."
  ],
  "Windows se apagó mal desde que se puso: se quitó por si fue esto.": [
    "Windows shut down badly since it was applied: it was removed in case this was the cause.",
    "O Windows desligou mal desde que foi aplicado: foi removido caso tenha sido isso.",
    "Windows s’est mal éteint depuis son application : il a été retiré au cas où ce serait la cause.",
    "Windows wurde seit dem Anwenden nicht sauber beendet: Es wurde entfernt, falls das die Ursache war."
  ],
  "Ya de fábrica salieron cálculos mal: no se toca nada.": [
    "Calculations were already wrong at stock: nothing is changed.",
    "Já de fábrica deram cálculos errados: nada é alterado.",
    "Des calculs étaient déjà faux d’origine : rien n’est modifié.",
    "Schon ab Werk waren Berechnungen falsch: Es wird nichts geändert."
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw Error(es); data[es] = tr[i]; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, Object.keys(T).length);
});
