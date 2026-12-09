'use strict';
// Novedades 0.21.14 (segunda tanda: Red, Monitor, Diagnóstico, restos, ISO, Herramientas, sin PowerShell). node.exe tools/i18n-add-0.21.14.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Red: nuevo botón «Quitar DNS». Quita los DNS puestos a mano en todas las conexiones (IPv4 e IPv6) y vuelven los de tu router, como viene Windows. Antes te enseña la lista y guarda los de ahora; «Volver al DNS de antes» los pone otra vez. Los DNS de tu propia red no se tocan.": [
    "Network: new “Remove DNS” button. It removes the DNS servers set by hand on every connection (IPv4 and IPv6) and your router's come back, the way Windows ships. It shows you the list first and saves the current ones; “Back to the previous DNS” puts them back. DNS servers from your own network are left alone.",
    "Rede: novo botão «Remover DNS». Remove os DNS colocados à mão em todas as conexões (IPv4 e IPv6) e voltam os do seu roteador, como vem o Windows. Antes mostra a lista e guarda os de agora; «Voltar ao DNS anterior» os coloca de novo. Os DNS da sua própria rede não são tocados.",
    "Réseau : nouveau bouton « Retirer les DNS ». Il retire les DNS mis à la main sur toutes les connexions (IPv4 et IPv6) et ceux de votre box reviennent, comme Windows est livré. Il vous montre d'abord la liste et enregistre ceux d'aujourd'hui ; « Revenir au DNS d'avant » les remet. Les DNS de votre propre réseau ne sont pas touchés.",
    "Netzwerk: neuer Knopf „DNS entfernen“. Er entfernt die von Hand gesetzten DNS-Server auf allen Verbindungen (IPv4 und IPv6), die deines Routers kommen zurück, wie Windows ausgeliefert wird. Vorher zeigt er dir die Liste und speichert die aktuellen; „Zurück zum vorherigen DNS“ setzt sie wieder. DNS-Server deines eigenen Netzes bleiben unberührt."],
  "ISO de Windows: la cuenta local viene con el nombre «Vigia», en la ISO a medida y en la memoria USB. Lo puedes cambiar, o dejarlo vacío para que Windows te lo pida al instalar.": [
    "Windows ISO: the local account comes with the name “Vigia”, both in the custom ISO and on the USB drive. You can change it, or leave it empty so Windows asks you during setup.",
    "ISO do Windows: a conta local vem com o nome «Vigia», na ISO personalizada e no pendrive USB. Você pode mudar, ou deixar vazio para o Windows pedir na instalação.",
    "ISO de Windows : le compte local est nommé « Vigia » par défaut, dans l’ISO personnalisée et sur la clé USB. Vous pouvez le changer, ou le laisser vide pour que Windows vous le demande à l’installation.",
    "Windows-ISO: Das lokale Konto heißt standardmäßig „Vigia“, in der angepassten ISO und auf dem USB-Stick. Du kannst den Namen ändern oder leer lassen, dann fragt Windows bei der Installation."],
"Diagnóstico: los programas que se cierran justo cuando Windows instala el driver de la gráfica salen como eso, y ya no cuentan para el aviso de RAM o EXPO. Ese aviso dice cuántos programas son y enseña las fechas.": [
    "Diagnostics: programs that close right when Windows installs the graphics driver show up as that, and no longer count toward the RAM or EXPO warning. That warning says how many programs it is and shows the dates.",
    "Diagnóstico: os programas que fecham justo quando o Windows instala o driver da placa de vídeo aparecem como isso e já não contam para o aviso de RAM ou EXPO. Esse aviso diz quantos programas são e mostra as datas.",
    "Diagnostic : les programmes qui se ferment juste quand Windows installe le pilote graphique apparaissent comme tels et ne comptent plus pour l’alerte RAM ou EXPO. Cette alerte indique combien de programmes sont concernés et montre les dates.",
    "Diagnose: Programme, die genau dann schließen, wenn Windows den Grafiktreiber installiert, werden als solche angezeigt und zählen nicht mehr für die RAM- oder EXPO-Warnung. Diese Warnung sagt, wie viele Programme es sind, und zeigt die Daten."],
  "Drivers, BIOS, apps sin restos y pantallas más limpias": [
    "Drivers, BIOS, apps without leftovers and cleaner screens",
    "Drivers, BIOS, apps sem restos e telas mais limpas",
    "Pilotes, BIOS, apps sans restes et écrans plus clairs",
    "Treiber, BIOS, Apps ohne Reste und aufgeräumtere Ansichten"],
  "Drivers: sección nueva para la gráfica NVIDIA o AMD y el chipset de AMD. Al abrirla compara sola tu versión con la de la web de la marca (solo pregunta la versión) y te dice si hay algo nuevo. Con tu botón descarga el instalador oficial, comprueba la firma, crea un punto de restauración y lo abre. Intel no está incluido.": [
    "Drivers: new section for NVIDIA or AMD graphics and the AMD chipset. When you open it, it compares your version with the one on the brand’s website by itself (it only asks for the version) and tells you if there is something new. With your click it downloads the official installer, checks its signature, creates a restore point and opens it. Intel is not included.",
    "Drivers: nova seção para a placa de vídeo NVIDIA ou AMD e o chipset AMD. Ao abrir, compara sozinha a sua versão com a do site da marca (só pergunta a versão) e diz se há algo novo. Com o seu clique, baixa o instalador oficial, verifica a assinatura, cria um ponto de restauração e o abre. A Intel não está incluída.",
    "Pilotes : nouvelle section pour la carte graphique NVIDIA ou AMD et le chipset AMD. À l’ouverture, elle compare d’elle-même votre version avec celle du site de la marque (elle ne demande que la version) et vous dit s’il y a du nouveau. Sur votre clic, elle télécharge l’installateur officiel, vérifie sa signature, crée un point de restauration et l’ouvre. Intel n’est pas inclus.",
    "Treiber: neuer Bereich für NVIDIA- oder AMD-Grafik und den AMD-Chipsatz. Beim Öffnen vergleicht er von selbst deine Version mit der auf der Website der Marke (er fragt nur die Version ab) und sagt dir, ob es etwas Neues gibt. Auf deinen Klick lädt er den offiziellen Installer, prüft die Signatur, erstellt einen Wiederherstellungspunkt und öffnet ihn. Intel ist nicht dabei."],
  "BIOS: si tu placa y versión de BIOS están en el catálogo de Vigia, ves todos tus ajustes con su valor y recomendaciones. Si la placa deja escribir desde Windows, puedes cambiar los de opción o de encender/apagar, con lista previa, aviso de riesgos, copia y aplicación al reiniciar; Vigia nunca reinicia sola. La placa del catálogo de hoy (MSI MAG B650 TOMAHAWK WIFI con BIOS 1.R3) no lo deja: si lo intentas, Vigia ve que no cambió nada, te lo dice y no lo vuelve a intentar. Secure Boot, TPM, contraseñas, arranque y voltajes no se tocan.": [
    "BIOS: if your board and BIOS version are in Vigia's catalog, you see all your settings with their value and recommendations. If the board allows writing from Windows, you can change the option and on/off ones, with a preview list, a risk warning, a backup and changes applied on restart; Vigia never restarts by itself. Today's catalog board (MSI MAG B650 TOMAHAWK WIFI with BIOS 1.R3) doesn't allow it: if you try, Vigia sees that nothing changed, tells you and doesn't try again. Secure Boot, TPM, passwords, boot and voltages are not touched.",
    "BIOS: se a sua placa e a versão da BIOS estão no catálogo do Vigia, você vê todos os seus ajustes com o valor e recomendações. Se a placa deixa gravar pelo Windows, você pode mudar os de opção ou de ligar/desligar, com lista prévia, aviso de riscos, cópia e aplicação ao reiniciar; o Vigia nunca reinicia sozinho. A placa do catálogo de hoje (MSI MAG B650 TOMAHAWK WIFI com BIOS 1.R3) não deixa: se você tentar, o Vigia vê que nada mudou, avisa e não tenta de novo. Secure Boot, TPM, senhas, inicialização e tensões não são tocados.",
    "BIOS : si votre carte mère et votre version de BIOS sont dans le catalogue de Vigia, vous voyez tous vos réglages avec leur valeur et des recommandations. Si la carte permet d’écrire depuis Windows, vous pouvez changer ceux à choix ou à activer/désactiver, avec une liste préalable, un avertissement des risques, une copie et une application au redémarrage ; Vigia ne redémarre jamais tout seul. La carte du catalogue actuel (MSI MAG B650 TOMAHAWK WIFI avec BIOS 1.R3) ne le permet pas : si vous essayez, Vigia voit que rien n’a changé, vous le dit et ne réessaie pas. Secure Boot, TPM, mots de passe, démarrage et tensions ne sont pas touchés.",
    "BIOS: Wenn dein Mainboard und deine BIOS-Version im Katalog von Vigia sind, siehst du alle Einstellungen mit ihrem Wert und Empfehlungen. Wenn das Mainboard Schreiben aus Windows erlaubt, kannst du die mit Auswahl oder Ein/Aus ändern, mit Vorschau, Risikohinweis, Sicherung und Übernahme beim Neustart; Vigia startet nie von selbst neu. Das Mainboard im heutigen Katalog (MSI MAG B650 TOMAHAWK WIFI mit BIOS 1.R3) erlaubt es nicht: Wenn du es versuchst, sieht Vigia, dass sich nichts geändert hat, sagt es dir und versucht es nicht noch einmal. Secure Boot, TPM, Passwörter, Bootreihenfolge und Spannungen werden nicht angefasst."],
  "Red: al entrar mide sola tu red, como Drivers (como mucho una vez cada media hora), y también con el botón «Medir mi red». Al terminar ves cuánto tarda cada DNS en contestar y tu velocidad de internet. Ya no sale la línea de ping.": [
    "Network: when you open it, it tests your network by itself, like Drivers (at most once every half hour), and also with the “Test my network” button. When it finishes you see how long each DNS takes to answer and your internet speed. The ping line is gone.",
    "Rede: ao entrar, mede sozinha a sua rede, como Drivers (no máximo uma vez a cada meia hora), e também com o botão «Medir minha rede». Ao terminar você vê quanto cada DNS demora para responder e a sua velocidade de internet. A linha de ping não aparece mais.",
    "Réseau : à l’ouverture, il mesure votre réseau tout seul, comme Pilotes (au plus une fois par demi-heure), et aussi avec le bouton « Mesurer mon réseau ». À la fin, vous voyez combien de temps chaque DNS met à répondre et votre débit internet. La ligne du ping a disparu.",
    "Netzwerk: Beim Öffnen misst es dein Netzwerk von selbst, wie Treiber (höchstens einmal pro halbe Stunde), und auch mit dem Knopf „Netzwerk messen“. Am Ende siehst du, wie lange jeder DNS zum Antworten braucht, und deine Internetgeschwindigkeit. Die Ping-Zeile ist weg."],
  "Diagnóstico: arriba solo lo que pide atención. Lo que está bien va en una línea plegada y los detalles se abren con un clic.": [
    "Diagnostics: only what needs attention on top. What is fine goes in one folded line and the details open with a click.",
    "Diagnóstico: em cima só o que pede atenção. O que está bem fica numa linha recolhida e os detalhes abrem com um clique.",
    "Diagnostic : en haut, seulement ce qui demande votre attention. Ce qui va bien tient sur une ligne repliée et les détails s’ouvrent d’un clic.",
    "Diagnose: oben nur, was Aufmerksamkeit braucht. Was in Ordnung ist, steht in einer eingeklappten Zeile, und die Details öffnen sich per Klick."],
  "Apps: al desinstalar, Vigia quita también los restos (carpetas a la Papelera y claves del registro con copia). Los de todo el equipo se quitan en el mismo paso, con el aviso de permiso de Windows.": [
    "Apps: when you uninstall, Vigia also removes the leftovers (folders to the Recycle Bin and registry keys with a backup). The machine-wide ones are removed in the same step, with Windows' permission prompt.",
    "Apps: ao desinstalar, o Vigia também tira os restos (pastas para a Lixeira e chaves do registro com cópia). Os de todo o computador saem no mesmo passo, com o aviso de permissão do Windows.",
    "Apps : à la désinstallation, Vigia enlève aussi les restes (dossiers vers la Corbeille et clés du registre avec copie). Ceux de tout l’ordinateur partent dans la même étape, avec la demande d’autorisation de Windows.",
    "Apps: Beim Deinstallieren entfernt Vigia auch die Reste (Ordner in den Papierkorb und Registry-Schlüssel mit Sicherung). Die für den ganzen PC gehen im selben Schritt, mit der Berechtigungsabfrage von Windows."],
  "ISO de Windows: la memoria USB de instalación se hace toda desde Vigia. Opciones apagadas de fábrica para PCs sin TPM 2.0 ni Secure Boot y para cuenta local, opción para PCs antiguos (BIOS) y la memoria aparece sola al conectarla.": [
    "Windows ISO: the installation USB drive is made entirely from Vigia. Options, off by default, for PCs without TPM 2.0 or Secure Boot and for a local account, an option for older PCs (BIOS), and the drive shows up by itself when you plug it in.",
    "ISO do Windows: o pendrive de instalação é feito todo pelo Vigia. Opções desligadas de fábrica para PCs sem TPM 2.0 nem Secure Boot e para conta local, opção para PCs antigos (BIOS) e o pendrive aparece sozinho ao conectar.",
    "ISO de Windows : la clé USB d’installation se fait entièrement depuis Vigia. Options désactivées par défaut pour les PC sans TPM 2.0 ni Secure Boot et pour un compte local, une option pour les anciens PC (BIOS), et la clé apparaît d’elle-même quand vous la branchez.",
    "Windows-ISO: Der Installations-USB-Stick wird komplett in Vigia erstellt. Standardmäßig ausgeschaltete Optionen für PCs ohne TPM 2.0 und Secure Boot und für ein lokales Konto, eine Option für ältere PCs (BIOS), und der Stick erscheint von selbst, wenn du ihn ansteckst."],
  "Herramientas: cada programa conocido sale con su logo aunque no lo tengas instalado.": [
    "Tools: every known program shows its logo even if you don't have it installed.",
    "Ferramentas: cada programa conhecido aparece com o seu logo mesmo sem estar instalado.",
    "Outils : chaque programme connu s’affiche avec son logo même s’il n’est pas installé.",
    "Tools: Jedes bekannte Programm erscheint mit seinem Logo, auch wenn du es nicht installiert hast."],
  "Apps, limpieza, copias, la memoria USB, el plan de energía y los servicios usan las funciones de Windows directamente, sin PowerShell ni ventanas de consola.": [
    "Apps, cleanup, backups, the USB drive, the power plan and services use Windows functions directly, without PowerShell or console windows.",
    "Apps, limpeza, cópias, o pendrive, o plano de energia e os serviços usam as funções do Windows diretamente, sem PowerShell nem janelas de console.",
    "Apps, nettoyage, copies, clé USB, mode d’alimentation et services utilisent directement les fonctions de Windows, sans PowerShell ni fenêtres de console.",
    "Apps, Bereinigung, Sicherungen, der USB-Stick, der Energiesparplan und die Dienste nutzen die Windows-Funktionen direkt, ohne PowerShell oder Konsolenfenster."],
  "Sugerencias: «Modo juego» y el plan de energía salen como están de verdad. Antes podían salir apagados aunque estuvieran encendidos.": [
    "Suggestions: “Game Mode” and the power plan show as they really are. Before, they could show as off even when they were on.",
    "Sugestões: «Modo de jogo» e o plano de energia aparecem como estão de verdade. Antes podiam aparecer desligados mesmo estando ligados.",
    "Suggestions : « Mode Jeu » et le mode d’alimentation s’affichent tels qu’ils sont vraiment. Avant, ils pouvaient apparaître désactivés alors qu’ils étaient activés.",
    "Vorschläge: „Spielmodus“ und der Energiesparplan erscheinen so, wie sie wirklich sind. Vorher konnten sie als aus erscheinen, obwohl sie an waren."],
  "Limpieza: la caché de Optimización de distribución ahora sí se vacía.": [
    "Cleanup: the Delivery Optimization cache now really gets emptied.",
    "Limpeza: o cache da Otimização de Entrega agora é esvaziado de verdade.",
    "Nettoyage : le cache de l’Optimisation de la distribution est maintenant vraiment vidé.",
    "Bereinigung: Der Cache der Übermittlungsoptimierung wird jetzt wirklich geleert."],
};
const known = new Set();
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en changelog.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
