// «FPS» pasa a «rendimiento» en los textos que lee todo el mundo. Uso: node tools/i18n-add-rendimiento.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Apagada: otro programa la desactivó. Sin ella, un programa malicioso puede leer memoria de otros programas, contraseñas incluidas. Apagarla casi no mejora el rendimiento. Vigia puede volver a encenderla (guarda copia y pide reiniciar).": [
  "Off: another program turned it off. Without it, a malicious program can read other programs' memory, passwords included. Turning it off barely improves performance. Vigia can turn it back on (it saves a backup and asks you to restart).",
  "Desligada: outro programa a desativou. Sem ela, um programa malicioso pode ler a memória de outros programas, senhas incluídas. Desligá-la quase não melhora o desempenho. O Vigia pode ligá-la de novo (guarda cópia e pede para reiniciar).",
  "Désactivée : un autre programme l'a coupée. Sans elle, un programme malveillant peut lire la mémoire d'autres programmes, mots de passe compris. La couper n'améliore presque pas les performances. Vigia peut la réactiver (il garde une copie et demande de redémarrer).",
  "Aus: Ein anderes Programm hat ihn abgeschaltet. Ohne ihn kann ein Schadprogramm den Speicher anderer Programme lesen, Passwörter eingeschlossen. Abschalten bringt kaum mehr Leistung. Vigia kann ihn wieder einschalten (mit Sicherung, danach Neustart)."
 ],
 "Activada y en uso: Hyper-V está encendido. Le resta algo de rendimiento al PC, sobre todo en juegos; si no usas máquinas virtuales, WSL ni el emulador de Android, puedes apagar Hyper-V.": [
  "On and in use: Hyper-V is running. It takes a bit of performance from the PC, mostly in games; if you don’t use virtual machines, WSL or the Android emulator, you can turn Hyper-V off.",
  "Ativada e em uso: o Hyper-V está ligado. Tira um pouco de desempenho do PC, sobretudo nos jogos; se não usa máquinas virtuais, WSL nem emulador de Android, pode desligar o Hyper-V.",
  "Activée et utilisée : Hyper-V est lancé. Ça coûte un peu de performances au PC, surtout en jeu ; si tu n’utilises ni machines virtuelles, ni WSL, ni émulateur Android, tu peux couper Hyper-V.",
  "An und in Benutzung: Hyper-V läuft. Das kostet den PC etwas Leistung, vor allem in Spielen; wenn du keine VMs, kein WSL und keinen Android-Emulator nutzt, kannst du Hyper-V ausschalten."
 ],
 "Activada en la BIOS. Sirve para máquinas virtuales, WSL y emuladores de Android; no resta rendimiento mientras no la uses.": [
  "On in the BIOS. It’s for virtual machines, WSL and Android emulators; it costs no performance while unused.",
  "Ativada na BIOS. Serve para máquinas virtuais, WSL e emuladores de Android; não tira desempenho enquanto não for usada.",
  "Activée dans le BIOS. Elle sert aux machines virtuelles, à WSL et aux émulateurs Android ; elle ne coûte rien en performances tant qu’elle ne sert pas.",
  "Im BIOS an. Sie ist für VMs, WSL und Android-Emulatoren; ungenutzt kostet sie keine Leistung."
 ],
 "useplatformclock: obliga a usar el reloj HPET, más lento. Suele bajar el rendimiento.": [
  "useplatformclock: forces the slower HPET clock. Usually lowers performance.",
  "useplatformclock: obriga a usar o relógio HPET, mais lento. Costuma baixar o desempenho.",
  "useplatformclock : force l'horloge HPET, plus lente. Fait souvent baisser les performances.",
  "useplatformclock: erzwingt die langsamere HPET-Uhr. Kostet meist Leistung."
 ],
 "En juegos en línea eso es lag y saltos aunque el PC vaya fluido.": [
  "In online games that means lag and rubber-banding even if the PC runs smoothly.",
  "Em jogos online isso é lag e saltos mesmo com o PC rodando liso.",
  "Dans les jeux en ligne, cela donne du lag et des sauts même si le PC tourne bien.",
  "In Online-Spielen bedeutet das Lag und Sprünge, auch wenn der PC flüssig läuft."
 ],
 "Por eso rinde menos y va a tirones.": [
  "That's why it performs worse and stutters.",
  "Por isso rende menos e trava.",
  "C'est pour ça qu'il est moins performant et saccade.",
  "Deshalb läuft er schlechter und ruckelt."
 ],
 "Algunas guías mandan a apagar la integridad de memoria para ganar rendimiento: quita una protección contra drivers maliciosos. Vigia no lo recomienda.": [
  "Some guides tell you to turn off Memory Integrity for performance: it removes a protection against malicious drivers. Vigia doesn't recommend it.",
  "Alguns guias mandam desligar a integridade de memória para ganhar desempenho: isso tira uma proteção contra drivers maliciosos. O Vigia não recomenda.",
  "Certains guides conseillent de désactiver l’intégrité de la mémoire pour gagner en performances : cela retire une protection contre les pilotes malveillants. Vigia ne le recommande pas.",
  "Manche Anleitungen raten, die Speicherintegrität für mehr Leistung abzuschalten: Das entfernt einen Schutz gegen bösartige Treiber. Vigia rät davon ab."
 ],
 "Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra": [
  "Careful: it rebuilds itself, so it doesn't make anything faster; the game compiles the shaders again and the first matches may stutter. It isn't deleted while a game is open",
  "Com cuidado: regenera-se sozinha, por isso não dá mais desempenho; o jogo volta a compilar os shaders e as primeiras partidas podem dar soluços. Com um jogo aberto não se apaga",
  "Prudence : il se régénère tout seul, donc pas de performances en plus ; le jeu recompile les shaders et les premières parties peuvent saccader. Pas supprimé avec un jeu ouvert",
  "Vorsicht: Er baut sich von selbst neu auf, bringt also keine Leistung; das Spiel kompiliert die Shader neu und die ersten Runden können ruckeln. Bei offenem Spiel wird nichts gelöscht"
 ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(f, 'utf8'); const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; n++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: ${n} textos puestos`);
});
