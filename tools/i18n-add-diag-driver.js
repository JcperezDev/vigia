'use strict';
// Diagnóstico: cierres mientras se instala el driver de la gráfica y aviso «Varios programas» con cuenta real; mensajes de error del plan de energía y los servicios (funciones de Windows). Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-diag-driver.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Windows no dejó encender la hibernación (0x{0}).": ["Windows didn't allow turning hibernation on (0x{0}).", "O Windows não deixou ligar a hibernação (0x{0}).", "Windows n’a pas permis d’activer la mise en veille prolongée (0x{0}).", "Windows hat das Einschalten des Ruhezustands nicht erlaubt (0x{0})."],
  "Windows no dejó apagar la hibernación (0x{0}).": ["Windows didn't allow turning hibernation off (0x{0}).", "O Windows não deixou desligar a hibernação (0x{0}).", "Windows n’a pas permis de désactiver la mise en veille prolongée (0x{0}).", "Windows hat das Ausschalten des Ruhezustands nicht erlaubt (0x{0})."],
  "Windows no dejó activar el plan de energía": ["Windows didn't allow activating the power plan", "O Windows não deixou ativar o plano de energia", "Windows n’a pas permis d’activer le mode d’alimentation", "Windows hat das Aktivieren des Energiesparplans nicht erlaubt"],
  "Windows no dejó poner el nombre al plan de energía": ["Windows didn't allow naming the power plan", "O Windows não deixou dar nome ao plano de energia", "Windows n’a pas permis de nommer le mode d’alimentation", "Windows hat das Benennen des Energiesparplans nicht erlaubt"],
  "Plan de Vigia: enchufado, el procesador no baja de velocidad.": ["Vigia plan: when plugged in, the processor doesn't slow down.", "Plano do Vigia: na tomada, o processador não reduz a velocidade.", "Mode Vigia : sur secteur, le processeur ne ralentit pas.", "Vigia-Plan: am Netz wird der Prozessor nicht langsamer."],
  "No se pudo abrir el Administrador de servicios": ["Couldn't open the Service Control Manager", "Não foi possível abrir o Gerenciador de serviços", "Impossible d’ouvrir le Gestionnaire de services", "Der Dienststeuerungs-Manager konnte nicht geöffnet werden"],
  "No se pudo abrir el servicio {0}": ["Couldn't open the {0} service", "Não foi possível abrir o serviço {0}", "Impossible d’ouvrir le service {0}", "Der Dienst {0} konnte nicht geöffnet werden"],
  "No se pudo cambiar el retraso del servicio {0}": ["Couldn't change the delay of the {0} service", "Não foi possível mudar o atraso do serviço {0}", "Impossible de modifier le délai du service {0}", "Die Verzögerung des Dienstes {0} konnte nicht geändert werden"],
  "No se pudo cambiar el servicio {0}": ["Couldn't change the {0} service", "Não foi possível alterar o serviço {0}", "Impossible de modifier le service {0}", "Der Dienst {0} konnte nicht geändert werden"],
  "No se pudo configurar el plan de energía ({0}).": ["Couldn't set up the power plan ({0}).", "Não foi possível configurar o plano de energia ({0}).", "Impossible de configurer le mode d’alimentation ({0}).", "Der Energiesparplan konnte nicht eingerichtet werden ({0})."],
  "{0} cierres · el último: {1}": ["{0} crashes · last: {1}", "{0} fechamentos · o último: {1}", "{0} fermetures · la dernière : {1}", "{0} Abstürze · der letzte: {1}"],
  "{0} programas distintos fallaron con la memoria. Cuando pasa en muchos, la causa suele ser la RAM o un overclock inestable, no los programas.": ["{0} different programs crashed with memory errors. When it happens to many, the cause is usually the RAM or an unstable overclock, not the programs.", "{0} programas diferentes falharam com a memória. Quando acontece com muitos, a causa costuma ser a RAM ou um overclock instável, não os programas.", "{0} programmes différents ont planté avec la mémoire. Quand cela arrive à beaucoup, la cause est souvent la RAM ou un overclocking instable, pas les programmes.", "{0} verschiedene Programme sind mit Speicherfehlern abgestürzt. Wenn das bei vielen passiert, liegt es meist am RAM oder an einer instabilen Übertaktung, nicht an den Programmen."],
  "Se cerró mientras Windows instalaba el driver de la gráfica. Al cambiarlo, los programas que usan la gráfica pueden cerrarse a la vez.": ["It closed while Windows was installing the graphics driver. When it changes, programs that use the graphics card can close at the same time.", "Fechou enquanto o Windows instalava o driver da placa de vídeo. Ao trocá-lo, os programas que usam a placa de vídeo podem fechar ao mesmo tempo.", "Il s’est fermé pendant que Windows installait le pilote graphique. Quand il change, les programmes qui utilisent la carte graphique peuvent se fermer en même temps.", "Es wurde geschlossen, während Windows den Grafiktreiber installierte. Beim Wechsel können Programme, die die Grafikkarte nutzen, gleichzeitig schließen."],
  "Se cerró mientras Windows instalaba un driver.": ["It closed while Windows was installing a driver.", "Fechou enquanto o Windows instalava um driver.", "Il s’est fermé pendant que Windows installait un pilote.", "Es wurde geschlossen, während Windows einen Treiber installierte."],
  "No hace falta hacer nada: vuelve a abrirlo. Si se cierra otra vez sin estar instalando drivers, es otra cosa.": ["Nothing to do: just open it again. If it closes again when no drivers are being installed, it's something else.", "Não precisa fazer nada: abra de novo. Se fechar outra vez sem estar instalando drivers, é outra coisa.", "Rien à faire : rouvrez-le. S’il se ferme encore sans installation de pilote en cours, c’est autre chose.", "Nichts zu tun: einfach wieder öffnen. Wenn es erneut schließt, ohne dass Treiber installiert werden, liegt es an etwas anderem."],
  "Falta el permiso {0} (hace falta administrador)": ["Missing the {0} privilege (administrator required)", "Falta o privilégio {0} (é preciso ser administrador)", "Le privilège {0} manque (administrateur requis)", "Das Recht {0} fehlt (Administrator nötig)"],
};
const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!strings.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es] && data[es] !== es) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
