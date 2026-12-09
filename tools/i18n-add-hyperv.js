'use strict';
// Hyper-V: la opción de que no arranque con Windows, quién lo usa y el aviso. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-hyperv.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Que Hyper-V no arranque con Windows": [
    "Stop Hyper-V from starting with Windows",
    "Que o Hyper-V não inicie com o Windows",
    "Empêcher Hyper-V de démarrer avec Windows",
    "Hyper-V nicht mit Windows starten"
  ],
  "Con Hyper-V encendido, Windows corre encima de un hipervisor y eso le resta algo de rendimiento al PC, sobre todo en juegos. Esto no desinstala nada: solo le dice al arranque que no lo cargue, y «Deshacer» lo devuelve como estaba. Hace falta reiniciar para que cambie, en los dos sentidos.": [
    "With Hyper-V on, Windows runs on top of a hypervisor and that costs the PC a bit of performance, especially in games. This doesn't uninstall anything: it only tells the boot configuration not to load it, and “Undo” puts it back as it was. A restart is needed either way.",
    "Com o Hyper-V ligado, o Windows roda sobre um hipervisor e isso tira um pouco de desempenho do PC, principalmente em jogos. Isto não desinstala nada: só diz à inicialização para não carregá-lo, e «Desfazer» devolve como estava. É preciso reiniciar para mudar, nos dois sentidos.",
    "Avec Hyper-V activé, Windows tourne au-dessus d'un hyperviseur et ça coûte un peu de performances au PC, surtout en jeu. Ça ne désinstalle rien : ça dit seulement au démarrage de ne pas le charger, et « Annuler » remet tout comme avant. Un redémarrage est nécessaire dans les deux sens.",
    "Mit eingeschaltetem Hyper-V läuft Windows auf einem Hypervisor, und das kostet den PC etwas Leistung, besonders in Spielen. Das deinstalliert nichts: Es sagt dem Start nur, ihn nicht zu laden, und „Rückgängig“ stellt alles wieder her. Ein Neustart ist in beide Richtungen nötig."
  ],
  "Si usas máquinas virtuales, WSL, Docker, Entorno aislado o el subsistema de Android, no arrancarán hasta que lo deshagas. Vigia no te deja apagarlo si ya tienes alguna de esas cosas o si la integridad de memoria de Windows está encendida.": [
    "If you use virtual machines, WSL, Docker, Windows Sandbox or the Android subsystem, they won't start until you undo this. Vigia won't let you turn it off if you already have any of those or if Windows memory integrity is on.",
    "Se você usa máquinas virtuais, WSL, Docker, Sandbox do Windows ou o subsistema do Android, eles não vão iniciar até você desfazer isto. O Vigia não deixa desligar se você já tem alguma dessas coisas ou se a integridade de memória do Windows está ligada.",
    "Si tu utilises des machines virtuelles, WSL, Docker, le bac à sable Windows ou le sous-système Android, ils ne démarreront plus jusqu'à ce que tu annules. Vigia ne te laisse pas le désactiver si tu as déjà l'une de ces choses ou si l'intégrité de la mémoire de Windows est activée.",
    "Wenn du virtuelle Maschinen, WSL, Docker, Windows Sandbox oder das Android-Subsystem nutzt, starten sie nicht mehr, bis du das rückgängig machst. Vigia lässt es nicht ausschalten, wenn du eines davon hast oder die Speicherintegrität von Windows eingeschaltet ist."
  ],
  "Activada y en uso: Hyper-V está encendido. Le resta algo de rendimiento al PC, sobre todo en juegos. Si no usas máquinas virtuales, WSL, Docker ni el emulador de Android, en Ajustes › Rendimiento puedes decirle al arranque que no lo cargue; se deshace igual y hace falta reiniciar.": [
    "On and in use: Hyper-V is running. It costs the PC a bit of performance, especially in games. If you don't use virtual machines, WSL, Docker or the Android emulator, in Settings › Performance you can tell the boot configuration not to load it; it can be undone the same way and needs a restart.",
    "Ativada e em uso: o Hyper-V está ligado. Tira um pouco de desempenho do PC, principalmente em jogos. Se você não usa máquinas virtuais, WSL, Docker nem o emulador de Android, em Ajustes › Desempenho você pode dizer à inicialização para não carregá-lo; desfaz-se igual e é preciso reiniciar.",
    "Activée et utilisée : Hyper-V est lancé. Ça coûte un peu de performances au PC, surtout en jeu. Si tu n'utilises ni machines virtuelles, ni WSL, ni Docker, ni l'émulateur Android, dans Réglages › Performances tu peux dire au démarrage de ne pas le charger ; ça s'annule pareil et il faut redémarrer.",
    "Aktiviert und in Benutzung: Hyper-V läuft. Das kostet den PC etwas Leistung, besonders in Spielen. Wenn du keine virtuellen Maschinen, kein WSL, kein Docker und keinen Android-Emulator nutzt, kannst du in Einstellungen › Leistung dem Start sagen, ihn nicht zu laden; es lässt sich genauso rückgängig machen und braucht einen Neustart."
  ],
  "Algo lo está usando: {0}.": [
    "Something is using it: {0}.",
    "Algo está usando: {0}.",
    "Quelque chose l'utilise : {0}.",
    "Etwas nutzt ihn: {0}."
  ],
  "Hay cosas que lo están usando: {0}.": [
    "Several things are using it: {0}.",
    "Há coisas usando: {0}.",
    "Plusieurs choses l'utilisent : {0}.",
    "Mehrere Dinge nutzen ihn: {0}."
  ],
  "Hyper-V está encendido y Vigia no pudo comprobar si tienes máquinas virtuales: no se apaga a ciegas.": [
    "Hyper-V is on and Vigia couldn't check whether you have virtual machines: it won't turn it off blindly.",
    "O Hyper-V está ligado e o Vigia não conseguiu verificar se você tem máquinas virtuais: não se desliga às cegas.",
    "Hyper-V est activé et Vigia n'a pas pu vérifier si tu as des machines virtuelles : il ne le désactive pas à l'aveugle.",
    "Hyper-V ist eingeschaltet und Vigia konnte nicht prüfen, ob du virtuelle Maschinen hast: Es wird nicht blind ausgeschaltet."
  ],
  "una máquina virtual de Hyper-V": [
    "one Hyper-V virtual machine",
    "uma máquina virtual do Hyper-V",
    "une machine virtuelle Hyper-V",
    "eine virtuelle Hyper-V-Maschine"
  ],
  "{0} máquinas virtuales de Hyper-V": [
    "{0} Hyper-V virtual machines",
    "{0} máquinas virtuais do Hyper-V",
    "{0} machines virtuelles Hyper-V",
    "{0} virtuelle Hyper-V-Maschinen"
  ],
  "la integridad de memoria de Windows (protege el PC de drivers maliciosos)": [
    "Windows memory integrity (it protects the PC from malicious drivers)",
    "a integridade de memória do Windows (protege o PC de drivers maliciosos)",
    "l'intégrité de la mémoire de Windows (elle protège le PC des pilotes malveillants)",
    "die Speicherintegrität von Windows (sie schützt den PC vor schädlichen Treibern)"
  ],
  "Credential Guard, que protege tus contraseñas de Windows": [
    "Credential Guard, which protects your Windows passwords",
    "o Credential Guard, que protege suas senhas do Windows",
    "Credential Guard, qui protège tes mots de passe Windows",
    "Credential Guard, der deine Windows-Passwörter schützt"
  ],
  "la seguridad basada en virtualización de Windows": [
    "Windows virtualization-based security",
    "a segurança baseada em virtualização do Windows",
    "la sécurité basée sur la virtualisation de Windows",
    "die virtualisierungsbasierte Sicherheit von Windows"
  ],
  "WSL con la distribución {0}": [
    "WSL with the {0} distribution",
    "o WSL com a distribuição {0}",
    "WSL avec la distribution {0}",
    "WSL mit der Distribution {0}"
  ],
  "WSL con {0} distribuciones de Linux": [
    "WSL with {0} Linux distributions",
    "o WSL com {0} distribuições de Linux",
    "WSL avec {0} distributions Linux",
    "WSL mit {0} Linux-Distributionen"
  ],
  "el Subsistema de Windows para Android": [
    "the Windows Subsystem for Android",
    "o Subsistema do Windows para Android",
    "le sous-système Windows pour Android",
    "das Windows-Subsystem für Android"
  ],
  "Entorno aislado de Windows (Sandbox)": [
    "Windows Sandbox",
    "o Sandbox do Windows",
    "le bac à sable Windows (Sandbox)",
    "Windows Sandbox"
  ],
  "Windows no dejó leer la opción de arranque del PC: abre Vigia como administrador.": [
    "Windows wouldn't let us read the PC's boot option: open Vigia as administrator.",
    "O Windows não deixou ler a opção de inicialização do PC: abra o Vigia como administrador.",
    "Windows n'a pas laissé lire l'option de démarrage du PC : ouvre Vigia en tant qu'administrateur.",
    "Windows ließ die Startoption des PCs nicht lesen: Öffne Vigia als Administrator."
  ],
  "Windows no dejó leer la opción de arranque: hace falta abrir Vigia como administrador.": [
    "Windows wouldn't let us read the boot option: Vigia has to be opened as administrator.",
    "O Windows não deixou ler a opção de inicialização: é preciso abrir o Vigia como administrador.",
    "Windows n'a pas laissé lire l'option de démarrage : il faut ouvrir Vigia en tant qu'administrateur.",
    "Windows ließ die Startoption nicht lesen: Vigia muss als Administrator geöffnet werden."
  ],
  "bcdedit devolvió {0}": [
    "bcdedit returned {0}",
    "o bcdedit devolveu {0}",
    "bcdedit a renvoyé {0}",
    "bcdedit hat {0} zurückgegeben"
  ]
};
// literales técnicos que no son texto de pantalla: argumentos de bcdedit, trozos de comparación y nombres propios
const SAME = [
  "/set {current} hypervisorlaunchtype {0}",
  "/deletevalue {current} hypervisorlaunchtype",
  "dés",
  "Packages",
  "Docker Desktop",
  "hypervisorlaunchtype: {0}"
];
const strings = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!strings.has(es)) { console.log('no está en strings.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
const sf = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sf, 'utf8').replace(/^\ufeff/, ''));
let add = 0;
for (const s of SAME) {
  if (!strings.has(s)) { console.log('no está en strings.json, se salta (same): ' + s.slice(0, 60)); continue; }
  if (!same.includes(s)) { same.push(s); add++; }
}
fs.writeFileSync(sf, JSON.stringify(same));
console.log('same', add);
