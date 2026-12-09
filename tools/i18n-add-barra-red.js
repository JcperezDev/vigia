'use strict';
// Textos de la barra translúcida y de la Red con menos texto (0.21.14). node.exe tools/i18n-add-barra-red.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Barra de tareas translúcida": ["Translucent taskbar", "Barra de tarefas translúcida", "Barre des tâches translucide", "Durchscheinende Taskleiste"],
  "Enciende los efectos de transparencia de Windows y quita el color sólido de la barra: detrás se ve tu fondo difuminado. Invisible del todo no se puede: Windows no lo trae.": [
    "Turns on Windows transparency effects and removes the solid color from the taskbar: your wallpaper shows through, blurred. Fully invisible isn’t possible: Windows doesn’t offer it.",
    "Liga os efeitos de transparência do Windows e tira a cor sólida da barra: atrás aparece o seu fundo desfocado. Totalmente invisível não dá: o Windows não oferece isso.",
    "Active les effets de transparence de Windows et retire la couleur unie de la barre : on voit votre fond d’écran flouté derrière. Totalement invisible, ce n’est pas possible : Windows ne le propose pas.",
    "Schaltet die Transparenzeffekte von Windows ein und entfernt die feste Farbe der Taskleiste: Dahinter scheint dein Hintergrund verschwommen durch. Ganz unsichtbar geht nicht: Windows bietet das nicht an."],
  "La barra de tareas, Inicio y algunos menús dejan ver el fondo difuminado. Si la barra tenía tu color de énfasis, se quita.": [
    "The taskbar, Start and some menus let the blurred wallpaper show through. If the taskbar had your accent color, it’s removed.",
    "A barra de tarefas, o Iniciar e alguns menus deixam ver o fundo desfocado. Se a barra tinha a sua cor de destaque, ela sai.",
    "La barre des tâches, Démarrer et certains menus laissent voir le fond flouté. Si la barre avait votre couleur d’accentuation, elle est retirée.",
    "Taskleiste, Start und einige Menüs lassen den verschwommenen Hintergrund durchscheinen. Hatte die Taskleiste deine Akzentfarbe, wird sie entfernt."],
  "Elige solo una opción: la barra translúcida o sin transparencia.": [
    "Pick just one: translucent taskbar or no transparency.", "Escolha só uma opção: barra translúcida ou sem transparência.",
    "Choisissez une seule option : barre translucide ou sans transparence.", "Wähle nur eine Option: durchscheinende Taskleiste oder ohne Transparenz."],
  "Elige solo una opción: la barra translúcida o con tu color de énfasis.": [
    "Pick just one: translucent taskbar or with your accent color.", "Escolha só uma opção: barra translúcida ou com a sua cor de destaque.",
    "Choisissez une seule option : barre translucide ou avec votre couleur d’accentuation.", "Wähle nur eine Option: durchscheinende Taskleiste oder mit deiner Akzentfarbe."],
  "Puertas viejas de Windows que en una Wi‑Fi pública se usan para engañarte. No cambian tu ping; todo se deshace.": [
    "Old Windows doors that are used to trick you on public Wi‑Fi. They don’t change your ping; everything can be undone.",
    "Portas antigas do Windows usadas para te enganar em Wi‑Fi público. Não mudam seu ping; tudo se desfaz.",
    "De vieilles portes de Windows utilisées pour vous piéger sur un Wi‑Fi public. Elles ne changent pas votre ping ; tout s’annule.",
    "Alte Windows-Türen, mit denen man dich in öffentlichem WLAN täuscht. Sie ändern deinen Ping nicht; alles lässt sich rückgängig machen."],
  "Cambiados, sin efecto": ["Changed, no effect", "Alterados, sem efeito", "Modifiés, sans effet", "Geändert, ohne Wirkung"],
  "Con la línea ocupada: el ping no sube": ["Under load: ping doesn’t go up", "Com a linha ocupada: o ping não sobe", "Ligne chargée : le ping ne monte pas", "Unter Last: der Ping steigt nicht"],
  "Con la línea ocupada: +{0} ms, bien": ["Under load: +{0} ms, fine", "Com a linha ocupada: +{0} ms, bem", "Ligne chargée : +{0} ms, bien", "Unter Last: +{0} ms, gut"],
  "Con la línea ocupada: +{0} ms, algo": ["Under load: +{0} ms, some", "Com a linha ocupada: +{0} ms, um pouco", "Ligne chargée : +{0} ms, un peu", "Unter Last: +{0} ms, etwas"],
  "Con la línea ocupada: +{0} ms, mucho": ["Under load: +{0} ms, a lot", "Com a linha ocupada: +{0} ms, muito", "Ligne chargée : +{0} ms, beaucoup", "Unter Last: +{0} ms, viel"],
  "en reposo": ["idle", "em repouso", "au repos", "im Leerlauf"],
  "bajando": ["downloading", "baixando", "en téléchargement", "beim Download"],
  "subiendo": ["uploading", "enviando", "en envoi", "beim Upload"],
  "Se perdieron {0} de {1} pings.": ["{0} of {1} pings were lost.", "Perderam-se {0} de {1} pings.", "{0} pings sur {1} perdus.", "{0} von {1} Pings gingen verloren."],
  "El atasco está en tu casa o en el Wi‑Fi: por cable o en 5 GHz suele mejorar.": [
    "The jam is at home or on the Wi‑Fi: a cable or 5 GHz usually helps.", "O congestionamento está na sua casa ou no Wi‑Fi: por cabo ou em 5 GHz costuma melhorar.",
    "L’embouteillage est chez vous ou sur le Wi‑Fi : en filaire ou en 5 GHz, ça s’améliore souvent.", "Der Stau ist bei dir zu Hause oder im WLAN: per Kabel oder mit 5 GHz wird es meist besser."],
  "El atasco está en el router o en la línea: si tu router tiene SQM o «QoS adaptativo», actívalo.": [
    "The jam is in the router or the line: if your router has SQM or “adaptive QoS”, turn it on.", "O congestionamento está no roteador ou na linha: se o seu roteador tem SQM ou «QoS adaptativo», ative.",
    "L’embouteillage est dans le routeur ou la ligne : si votre routeur a SQM ou « QoS adaptative », activez-le.", "Der Stau ist im Router oder in der Leitung: Hat dein Router SQM oder „adaptives QoS“, schalte es ein."],
  "Listo: caché de DNS limpia.": ["Done: DNS cache cleared.", "Pronto: cache de DNS limpo.", "C’est fait : cache DNS vidé.", "Fertig: DNS-Cache geleert."],
  "Salud de discos: los detalles SMART van plegados y se abren con un clic. Si un disco pide vigilarlo, salen abiertos.": ["Drive health: SMART details are collapsed and open with a click. If a drive needs watching, they show open.", "Saúde dos discos: os detalhes SMART ficam recolhidos e abrem com um clique. Se um disco precisar de atenção, aparecem abertos.", "Santé des disques : les détails SMART sont repliés et s’ouvrent d’un clic. Si un disque est à surveiller, ils s’affichent ouverts.", "Laufwerkszustand: Die SMART-Details sind eingeklappt und öffnen sich per Klick. Muss ein Laufwerk beobachtet werden, sind sie offen."],
  "Juegos y Red, más limpios: tu PC para jugar en fichas, opciones de cada juego como botones que se encienden, ajustes de NVIDIA en una línea y ranking de DNS con las barras alineadas.": ["Games and Network, cleaner: your gaming PC as cards, per-game options as toggle buttons, NVIDIA settings on one line and a DNS ranking with aligned bars.", "Jogos e Rede, mais limpos: seu PC para jogar em cartões, opções de cada jogo como botões que acendem, ajustes da NVIDIA numa linha e ranking de DNS com as barras alinhadas.", "Jeux et Réseau, plus clairs : ton PC de jeu en fiches, options de chaque jeu en boutons qui s’allument, réglages NVIDIA sur une ligne et classement DNS aux barres alignées.", "Spiele und Netzwerk, aufgeräumter: dein Gaming-PC als Karten, Optionen pro Spiel als Schalter, NVIDIA-Einstellungen in einer Zeile und DNS-Rangliste mit ausgerichteten Balken."],
  "Marcar los valores para jugar": ["Select the gaming values", "Marcar os valores para jogar", "Cocher les valeurs pour jouer", "Werte fürs Spielen auswählen"],
  "Sugerencias: los avisos que no afectan (historial CRC, servicios, dispositivos apagados, driver estándar, DNS) van plegados al final; «Todo bien» queda a la vista.": ["Suggestions: notices that don’t affect anything (CRC history, services, disabled devices, standard driver, DNS) are collapsed at the end; “All good” stays in view.", "Sugestões: os avisos que não afetam nada (histórico CRC, serviços, dispositivos desativados, driver padrão, DNS) ficam recolhidos no fim; «Tudo bem» fica à vista.", "Suggestions : les avis sans effet (historique CRC, services, périphériques désactivés, pilote standard, DNS) sont repliés à la fin ; « Tout va bien » reste visible.", "Vorschläge: Hinweise ohne Auswirkung (CRC-Verlauf, Dienste, deaktivierte Geräte, Standardtreiber, DNS) sind am Ende eingeklappt; „Alles gut“ bleibt sichtbar."],
  "Avisos sin efecto": ["Notices with no effect", "Avisos sem efeito", "Avis sans effet", "Hinweise ohne Auswirkung"],
  "1 aviso sin efecto": ["1 notice with no effect", "1 aviso sem efeito", "1 avis sans effet", "1 Hinweis ohne Auswirkung"],
  "{0} avisos sin efecto": ["{0} notices with no effect", "{0} avisos sem efeito", "{0} avis sans effet", "{0} Hinweise ohne Auswirkung"],
  "No restan salud y no hace falta hacer nada. Ábrelo si quieres ver el detalle.": ["They don’t lower health and there’s nothing to do. Open it if you want the details.", "Não reduzem a saúde e não é preciso fazer nada. Abra se quiser ver os detalhes.", "Ils ne baissent pas la santé et il n’y a rien à faire. Ouvre-le si tu veux voir le détail.", "Sie senken die Gesundheit nicht und es ist nichts zu tun. Öffne es, wenn du die Details sehen willst."],
  "Cambias solo lo que elijas; Vigia guarda antes cómo estaba.": ["You only change what you pick; Vigia saves how it was first.", "Você muda só o que escolher; o Vigia guarda antes como estava.", "Tu ne changes que ce que tu choisis ; Vigia garde d’abord l’état d’origine.", "Du änderst nur, was du auswählst; Vigia speichert vorher den alten Zustand."],
  "Barra translúcida y pantallas más limpias": ["Translucent taskbar and cleaner screens", "Barra translúcida e telas mais limpas", "Barre translucide et écrans plus clairs", "Durchscheinende Taskleiste und aufgeräumtere Ansichten"],
  "El instalador cambia el Puente instalado por el publicado aunque tengan el mismo número. Con un Puente de prueba que se quedaba, el inicio con Windows no se creaba.": ["The installer now replaces the installed Puente with the published one even when they share the same number. With a leftover test Puente, starting with Windows wasn’t being set up.", "O instalador troca o Puente instalado pelo publicado mesmo quando têm o mesmo número. Com um Puente de teste que ficava, o início com o Windows não era criado.", "L’installateur remplace le Puente installé par celui publié même s’ils ont le même numéro. Avec un Puente de test resté en place, le démarrage avec Windows n’était pas créé.", "Der Installer ersetzt den installierten Puente durch den veröffentlichten, auch bei gleicher Nummer. Mit einem zurückgebliebenen Test-Puente wurde der Start mit Windows nicht eingerichtet."],
  "Detalles SMART": ["SMART details", "Detalhes SMART", "Détails SMART", "SMART-Details"],
  "1 cambio por aplicar: rendimiento, fluidez y una barra translúcida con solo iconos. Antes te enseña la lista; todo con copia para deshacer.": [
    "1 change to apply: performance, smoothness and a translucent, icons-only taskbar. You see the list first; everything is backed up so you can undo it.",
    "1 alteração para aplicar: desempenho, fluidez e uma barra translúcida só com ícones. Antes você vê a lista; tudo com cópia para desfazer.",
    "1 changement à appliquer : performances, fluidité et une barre translucide avec seulement les icônes. Vous voyez d’abord la liste ; tout est sauvegardé pour annuler.",
    "1 Änderung anzuwenden: Leistung, flüssiger Lauf und eine durchscheinende Taskleiste nur mit Symbolen. Du siehst zuerst die Liste; alles wird gesichert, damit du es rückgängig machen kannst."],
  "{0} cambios por aplicar: rendimiento, fluidez y una barra translúcida con solo iconos. Antes te enseña la lista; todo con copia para deshacer.": [
    "{0} changes to apply: performance, smoothness and a translucent, icons-only taskbar. You see the list first; everything is backed up so you can undo it.",
    "{0} alterações para aplicar: desempenho, fluidez e uma barra translúcida só com ícones. Antes você vê a lista; tudo com cópia para desfazer.",
    "{0} changements à appliquer : performances, fluidité et une barre translucide avec seulement les icônes. Vous voyez d’abord la liste ; tout est sauvegardé pour annuler.",
    "{0} Änderungen anzuwenden: Leistung, flüssiger Lauf und eine durchscheinende Taskleiste nur mit Symbolen. Du siehst zuerst die Liste; alles wird gesichert, damit du es rückgängig machen kannst."],
  "Barra translúcida y una Red más limpia": ["Translucent taskbar and a cleaner Network page", "Barra translúcida e uma Rede mais limpa", "Barre translucide et un Réseau plus clair", "Durchscheinende Taskleiste und ein aufgeräumteres Netzwerk"],
  "Personalizar tiene «Barra de tareas translúcida»: enciende la transparencia de Windows y quita el color sólido de la barra. Entra en «Aplicar la mejor configuración»; se deshace con un clic.": ["Personalize has “Translucent taskbar”: it turns on Windows transparency and removes the solid color from the taskbar. It’s part of “Apply the best configuration”; one click undoes it.", "Personalizar tem «Barra de tarefas translúcida»: liga a transparência do Windows e tira a cor sólida da barra. Entra em «Aplicar a melhor configuração»; desfaz com um clique.", "Personnaliser propose « Barre des tâches translucide » : active la transparence de Windows et retire la couleur unie de la barre. Elle fait partie de « Appliquer la meilleure configuration » ; un clic l’annule.", "Personalisieren hat „Durchscheinende Taskleiste“: schaltet die Windows-Transparenz ein und entfernt die feste Farbe der Taskleiste. Sie gehört zu „Beste Konfiguration anwenden“; ein Klick macht sie rückgängig."],
  "«Aplicar la mejor configuración» y el modo simple ya no quitan la transparencia de Windows.": ["“Apply the best configuration” and Simple mode no longer turn off Windows transparency.", "«Aplicar a melhor configuração» e o modo simples já não desligam a transparência do Windows.", "« Appliquer la meilleure configuration » et le mode simple ne désactivent plus la transparence de Windows.", "„Beste Konfiguration anwenden“ und der einfache Modus schalten die Windows-Transparenz nicht mehr aus."],
  "Red, más limpia: menos texto, el ping en grande con color y los detalles al pasar el ratón.": ["A cleaner Network page: less text, a big color-coded ping and the details on hover.", "Rede mais limpa: menos texto, o ping grande e com cor, e os detalhes ao passar o mouse.", "Réseau plus clair : moins de texte, le ping en grand et en couleur, et les détails au survol.", "Netzwerk aufgeräumter: weniger Text, der Ping groß und farbig, die Details beim Darüberfahren."],
  "«Arreglar lo posible» ya no lanza TRIM ni activa la optimización semanal de discos: eso queda solo con su botón propio.": ["“Fix what's possible” no longer runs TRIM or turns on the weekly disk optimization: those stay on their own button only.", "«Corrigir o possível» já não executa o TRIM nem liga a otimização semanal dos discos: isso fica só no botão próprio.", "« Corriger le possible » ne lance plus TRIM ni l’optimisation hebdomadaire des disques : uniquement avec leur propre bouton.", "„Mögliches beheben“ startet kein TRIM mehr und schaltet die wöchentliche Laufwerksoptimierung nicht mehr ein: das nur noch über den eigenen Knopf."],
  "{0} pings": ["{0} pings", "{0} pings", "{0} pings", "{0} Pings"],
  "{0} es el más rápido desde tu conexión: las webs abren antes; el ping no cambia.": [
    "{0} is the fastest from your connection: websites open sooner; ping doesn’t change.", "{0} é o mais rápido na sua conexão: os sites abrem antes; o ping não muda.",
    "{0} est le plus rapide depuis votre connexion : les sites s’ouvrent plus vite ; le ping ne change pas.", "{0} ist von deiner Verbindung aus der schnellste: Webseiten öffnen schneller; der Ping ändert sich nicht."],
  "Tu DNS ya es de los más rápidos. No hace falta cambiarlo.": [
    "Your DNS is already one of the fastest. No need to change it.", "Seu DNS já é dos mais rápidos. Não precisa mudar.",
    "Votre DNS est déjà parmi les plus rapides. Inutile de le changer.", "Dein DNS gehört schon zu den schnellsten. Kein Wechsel nötig."],
  "Usas un DNS de tu red (por ejemplo un bloqueador de anuncios): mejor no cambiarlo.": [
    "You use a DNS on your network (for example an ad blocker): better not to change it.", "Você usa um DNS da sua rede (por exemplo um bloqueador de anúncios): melhor não mudar.",
    "Vous utilisez un DNS de votre réseau (par exemple un bloqueur de pubs) : mieux vaut ne pas le changer.", "Du nutzt einen DNS in deinem Netz (zum Beispiel einen Werbeblocker): besser nicht ändern."],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  for (const [es, translations] of Object.entries(T)) { if (translations.length !== 4) throw Error(es); data[es] = translations[i]; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, Object.keys(T).length);
});
