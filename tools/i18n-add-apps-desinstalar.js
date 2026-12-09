// Apps de Windows: pestañas Programas/Apps y botón Desinstalar (en/pt/fr/de). Uso: node tools/i18n-add-apps-desinstalar.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Desinstala programas y quita apps que no usas. Lo que Windows necesita no se puede quitar y queda aparte.": ["Uninstall programs and remove apps you don't use. What Windows needs can't be removed and is kept aside.", "Desinstale programas e remova apps que você não usa. O que o Windows precisa não pode ser removido e fica à parte.", "Désinstalle des programmes et retire les apps que tu n'utilises pas. Ce dont Windows a besoin ne peut pas être retiré et reste à part.", "Deinstalliere Programme und entferne Apps, die du nicht nutzt. Was Windows braucht, lässt sich nicht entfernen und bleibt beiseite."],
 "Qué ver": ["What to show", "O que ver", "Quoi afficher", "Was anzeigen"],
 "Buscar": ["Search", "Pesquisar", "Rechercher", "Suchen"],
 "Mostrar": ["Show", "Mostrar", "Afficher", "Anzeigen"],
 "Desinstalar": ["Uninstall", "Desinstalar", "Désinstaller", "Deinstallieren"],
 "Protegido": ["Protected", "Protegido", "Protégé", "Geschützt"],
 "Para todo el equipo": ["For the whole PC", "Para o PC inteiro", "Pour tout le PC", "Für den ganzen PC"],
 "En su ventana…": ["In its window…", "Na janela dele…", "Dans sa fenêtre…", "In seinem Fenster…"],
 "Cada programa se desinstala con su propio desinstalador: tú confirmas en su ventana.": ["Each program is uninstalled with its own uninstaller: you confirm in its window.", "Cada programa é desinstalado com o próprio desinstalador: você confirma na janela dele.", "Chaque programme se désinstalle avec son propre désinstalleur : tu confirmes dans sa fenêtre.", "Jedes Programm wird mit seinem eigenen Deinstallationsprogramm entfernt: Du bestätigst in dessen Fenster."],
 "Marca las que no uses y revisa el plan antes de quitarlas. Solo se quitan de tu usuario.": ["Tick the ones you don't use and review the plan before removing them. They're only removed from your user.", "Marque as que você não usa e revise o plano antes de removê-las. Só são removidas do seu usuário.", "Coche celles que tu n'utilises pas et vérifie le plan avant de les retirer. Elles ne sont retirées que de ton utilisateur.", "Markiere die, die du nicht nutzt, und prüfe den Plan, bevor du sie entfernst. Sie werden nur aus deinem Benutzer entfernt."],
 "Lo necesita Windows o un juego: no se puede quitar.": ["Windows or a game needs it: it can't be removed.", "O Windows ou um jogo precisa dele: não pode ser removido.", "Windows ou un jeu en a besoin : il ne peut pas être retiré.", "Windows oder ein Spiel braucht es: Es lässt sich nicht entfernen."],
 "Solo está para usuarios nuevos": ["Only set up for new users", "Só está para usuários novos", "Seulement prévue pour les nouveaux utilisateurs", "Nur für neue Benutzer vorgesehen"],
 "Desinstalar {0}": ["Uninstall {0}", "Desinstalar {0}", "Désinstaller {0}", "{0} deinstallieren"],
 "Se abre su desinstalador y tú confirmas en esa ventana; Vigia no lo hace en silencio. Si pide permiso de administrador, lo pide Windows.": ["Its uninstaller opens and you confirm in that window; Vigia doesn't do it silently. If it asks for administrator permission, Windows is the one asking.", "O desinstalador dele abre e você confirma nessa janela; o Vigia não faz isso em silêncio. Se pedir permissão de administrador, quem pede é o Windows.", "Son désinstalleur s'ouvre et tu confirmes dans cette fenêtre ; Vigia ne le fait pas en silence. S'il demande l'autorisation administrateur, c'est Windows qui la demande.", "Sein Deinstallationsprogramm öffnet sich und du bestätigst in diesem Fenster; Vigia macht das nicht still. Wenn es Administratorrechte verlangt, fragt Windows danach."],
 "{0}: desinstalado.": ["{0}: uninstalled.", "{0}: desinstalado.", "{0} : désinstallé.", "{0}: deinstalliert."],
 "No hay programas que se puedan desinstalar.": ["There are no programs that can be uninstalled.", "Não há programas que possam ser desinstalados.", "Il n'y a aucun programme à désinstaller.", "Es gibt keine Programme, die sich deinstallieren lassen."],
 "Tu Windows ya no trae apps de sobra: lo que queda lo necesita Windows.": ["Your Windows no longer has extra apps: what's left is needed by Windows.", "Seu Windows já não tem apps sobrando: o que resta o Windows precisa.", "Ton Windows n'a plus d'apps en trop : ce qui reste, Windows en a besoin.", "Dein Windows hat keine überflüssigen Apps mehr: Was übrig ist, braucht Windows."],
 "No se pueden quitar ({0}): partes de Windows, drivers, runtimes y antitrampas.": ["Can't be removed ({0}): parts of Windows, drivers, runtimes and anti-cheats.", "Não podem ser removidos ({0}): partes do Windows, drivers, runtimes e anticheats.", "Ne peuvent pas être retirés ({0}) : parties de Windows, pilotes, runtimes et anti-triche.", "Nicht entfernbar ({0}): Teile von Windows, Treiber, Laufzeitumgebungen und Anti-Cheats."],
 "Sigue instalado. Si cerraste el desinstalador sin terminar, no pasó nada.": ["Still installed. If you closed the uninstaller without finishing, nothing happened.", "Continua instalado. Se você fechou o desinstalador sem terminar, nada aconteceu.", "Toujours installé. Si tu as fermé le désinstalleur sans terminer, rien ne s'est passé.", "Noch installiert. Wenn du das Deinstallationsprogramm ohne Abschluss geschlossen hast, ist nichts passiert."],
 "Ya hay un desinstalador abierto: termina con ese primero.": ["An uninstaller is already open: finish that one first.", "Já há um desinstalador aberto: termine esse primeiro.", "Un désinstalleur est déjà ouvert : termine d'abord celui-là.", "Ein Deinstallationsprogramm ist schon offen: Schließ das zuerst ab."],
 "Ya no está instalado.": ["It's no longer installed.", "Já não está instalado.", "Il n'est plus installé.", "Es ist nicht mehr installiert."],
 "No diste permiso en el aviso de Windows.": ["You didn't give permission in the Windows prompt.", "Você não deu permissão no aviso do Windows.", "Tu n'as pas donné l'autorisation dans l'invite de Windows.", "Du hast in der Windows-Abfrage keine Erlaubnis gegeben."],
 "Lo cancelaste en el desinstalador.": ["You cancelled it in the uninstaller.", "Você cancelou no desinstalador.", "Tu l'as annulé dans le désinstalleur.", "Du hast es im Deinstallationsprogramm abgebrochen."],
 "Se abrió Configuración: búscalo ahí y desinstálalo.": ["Settings opened: find it there and uninstall it.", "As Configurações abriram: procure ali e desinstale.", "Les Paramètres se sont ouverts : cherche-le là et désinstalle-le.", "Die Einstellungen sind offen: Such es dort und deinstalliere es."],
 "Se abre su desinstalador (Windows Installer); confirmas tú en su ventana.": ["Its uninstaller opens (Windows Installer); you confirm in its window.", "O desinstalador dele abre (Windows Installer); você confirma na janela dele.", "Son désinstalleur s'ouvre (Windows Installer) ; tu confirmes dans sa fenêtre.", "Sein Deinstallationsprogramm öffnet sich (Windows Installer); du bestätigst in dessen Fenster."],
 "Se abre su propio desinstalador; confirmas tú en su ventana.": ["Its own uninstaller opens; you confirm in its window.", "O próprio desinstalador abre; você confirma na janela dele.", "Son propre désinstalleur s'ouvre ; tu confirmes dans sa fenêtre.", "Sein eigenes Deinstallationsprogramm öffnet sich; du bestätigst in dessen Fenster."],
 "Vigia abre Configuración de Windows y ahí lo desinstalas tú.": ["Vigia opens Windows Settings and you uninstall it there.", "O Vigia abre as Configurações do Windows e você desinstala ali.", "Vigia ouvre les Paramètres de Windows et tu le désinstalles là.", "Vigia öffnet die Windows-Einstellungen und dort deinstallierst du es."],
};

const SAME = [];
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
// textos iguales en todos los idiomas (nombres y patrones)
{
  const f = path.join(dir, 'same.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const crlf = raw.includes('\r\n');
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  const add = SAME.filter((s) => !d.includes(s));
  d.push(...add);
  let out = JSON.stringify(d, null, 1);
  if (crlf) out = out.replace(/\n/g, '\r\n');
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + out + (raw.endsWith('\n') ? (crlf ? '\r\n' : '\n') : ''));
  console.log(`same: +${add.length}`);
}
