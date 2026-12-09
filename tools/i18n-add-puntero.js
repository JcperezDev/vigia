// Puntero del ratón (0.21.9): textos de Configuración › Puntero del ratón en en/pt/fr/de. Uso: node tools/i18n-add-puntero.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Puntero del ratón": ["Mouse pointer", "Ponteiro do mouse", "Pointeur de la souris", "Mauszeiger"],
  "Cambia la flecha del ratón en todo Windows. Antes de cambiarla, Vigia guarda la que tienes para que puedas volver.": ["Changes the mouse arrow across Windows. Before changing it, Vigia saves the one you have so you can go back.", "Muda a seta do mouse em todo o Windows. Antes de mudar, o Vigia guarda a que você tem para você poder voltar.", "Change la flèche de la souris dans tout Windows. Avant de la changer, Vigia garde celle que vous avez pour que vous puissiez revenir en arrière.", "Ändert den Mauspfeil in ganz Windows. Vorher speichert Vigia deinen aktuellen, damit du zurückkannst."],
  "Vista previa del puntero": ["Pointer preview", "Prévia do ponteiro", "Aperçu du pointeur", "Zeigervorschau"],
  "Clásica": ["Classic", "Clássica", "Classique", "Klassisch"],
  "Blanco": ["White", "Branco", "Blanc", "Weiß"],
  "Negro": ["Black", "Preto", "Noir", "Schwarz"],
  "Rojo": ["Red", "Vermelho", "Rouge", "Rot"],
  "Verde neón": ["Neon green", "Verde neon", "Vert néon", "Neongrün"],
  "Azul": ["Blue", "Azul", "Bleu", "Blau"],
  "Amarillo": ["Yellow", "Amarelo", "Jaune", "Gelb"],
  "Cian": ["Cyan", "Ciano", "Cyan", "Cyan"],
  "Rosa": ["Pink", "Rosa", "Rose", "Pink"],
  "También en enlaces y botones": ["Also on links and buttons", "Também em links e botões", "Aussi sur les liens et boutons", "Auch bei Links und Schaltflächen"],
  "Cambia también la mano que sale encima de enlaces y botones.": ["Also changes the hand that shows over links and buttons.", "Muda também a mão que aparece sobre links e botões.", "Change aussi la main qui apparaît sur les liens et les boutons.", "Ändert auch die Hand, die über Links und Schaltflächen erscheint."],
  "Usar este puntero": ["Use this pointer", "Usar este ponteiro", "Utiliser ce pointeur", "Diesen Zeiger verwenden"],
  "Volver al de antes": ["Go back to the previous one", "Voltar ao anterior", "Revenir au précédent", "Zurück zum vorherigen"],
  "Poner el de Windows": ["Use the Windows one", "Usar o do Windows", "Remettre celui de Windows", "Den von Windows verwenden"],
  "El tamaño lo eliges en Windows y el puntero de Vigia lo respeta.": ["You choose the size in Windows and the Vigia pointer follows it.", "O tamanho você escolhe no Windows e o ponteiro do Vigia respeita.", "La taille se choisit dans Windows et le pointeur de Vigia la respecte.", "Die Größe wählst du in Windows, der Vigia-Zeiger hält sich daran."],
  "Cambiar el tamaño": ["Change the size", "Mudar o tamanho", "Changer la taille", "Größe ändern"],
  "Cómo hacer el puntero": ["How to make the pointer", "Como fazer o ponteiro", "Comment créer le pointeur", "Wie der Zeiger entsteht"],
  "Estilos": ["Styles", "Estilos", "Styles", "Stile"],
  "Dibujar": ["Draw", "Desenhar", "Dessiner", "Zeichnen"],
  "Subir imagen": ["Upload image", "Enviar imagem", "Importer une image", "Bild hochladen"],
  "Tipo de puntero": ["Pointer type", "Tipo de ponteiro", "Type de pointeur", "Zeigerart"],
  "Estilos de puntero": ["Pointer styles", "Estilos de ponteiro", "Styles de pointeur", "Zeigerstile"],
  "Color del lápiz": ["Pencil color", "Cor do lápis", "Couleur du crayon", "Stiftfarbe"],
  "Cuadrícula de 16 × 16 para dibujar el puntero": ["16 × 16 grid to draw the pointer", "Grade de 16 × 16 para desenhar o ponteiro", "Grille de 16 × 16 pour dessiner le pointeur", "16 × 16-Raster zum Zeichnen des Zeigers"],
  "Clic para pintar y clic derecho para borrar.": ["Click to paint and right-click to erase.", "Clique para pintar e clique direito para apagar.", "Clic pour peindre, clic droit pour effacer.", "Klicken zum Malen, Rechtsklick zum Radieren."],
  "Borrar todo": ["Clear all", "Apagar tudo", "Tout effacer", "Alles löschen"],
  "Mejor una imagen PNG con fondo transparente. La imagen no sale de tu PC: Vigia la convierte en puntero aquí mismo.": ["Best is a PNG image with a transparent background. The image doesn't leave your PC: Vigia turns it into a pointer right here.", "O melhor é uma imagem PNG com fundo transparente. A imagem não sai do seu PC: o Vigia a transforma em ponteiro aqui mesmo.", "Idéalement une image PNG à fond transparent. L’image ne quitte pas votre PC : Vigia la transforme en pointeur ici même.", "Am besten ein PNG mit transparentem Hintergrund. Das Bild verlässt deinen PC nicht: Vigia macht direkt hier einen Zeiger daraus."],
  "La punta es el centro": ["The tip is the center", "A ponta é o centro", "La pointe est au centre", "Die Spitze ist die Mitte"],
  "Para miras y círculos. Si no, la punta es la esquina de arriba a la izquierda.": ["For crosshairs and circles. Otherwise, the tip is the top-left corner.", "Para miras e círculos. Se não, a ponta é o canto superior esquerdo.", "Pour les viseurs et les cercles. Sinon, la pointe est le coin en haut à gauche.", "Für Fadenkreuze und Kreise. Sonst ist die Spitze die obere linke Ecke."],
  "Todas": ["All", "Todas", "Tous", "Alle"],
  "Clásicas": ["Classic", "Clássicas", "Classiques", "Klassisch"],
  "Filosas": ["Sharp", "Afiadas", "Pointues", "Spitz"],
  "Delgadas": ["Slim", "Finas", "Fines", "Schmal"],
  "Triángulos": ["Triangles", "Triângulos", "Triangles", "Dreiecke"],
  "Huecas": ["Hollow", "Vazadas", "Creuses", "Hohl"],
  "Pixel": ["Pixel", "Pixel", "Pixel", "Pixel"],
  "Punto y mira": ["Dot and crosshair", "Ponto e mira", "Point et viseur", "Punkt und Fadenkreuz"],
  "Filosa": ["Sharp", "Afiada", "Pointue", "Spitz"],
  "Delgada": ["Slim", "Fina", "Fine", "Schmal"],
  "Triángulo": ["Triangle", "Triângulo", "Triangle", "Dreieck"],
  "Hueca": ["Hollow", "Vazada", "Creuse", "Hohl"],
  "Punto": ["Dot", "Ponto", "Point", "Punkt"],
  "Mira": ["Crosshair", "Mira", "Viseur", "Fadenkreuz"],
  "Dibujo tuyo": ["Your drawing", "Seu desenho", "Votre dessin", "Deine Zeichnung"],
  "Tu imagen": ["Your image", "Sua imagem", "Votre image", "Dein Bild"],
  "sin elegir": ["none chosen", "nenhuma escolhida", "aucune choisie", "keins gewählt"],
  "Goma": ["Eraser", "Borracha", "Gomme", "Radierer"],
  "Esa imagen pesa más de 10 MB; elige una más pequeña.": ["That image is over 10 MB; pick a smaller one.", "Essa imagem tem mais de 10 MB; escolha uma menor.", "Cette image dépasse 10 Mo ; choisissez-en une plus petite.", "Das Bild ist größer als 10 MB; wähle ein kleineres."],
  "No pude abrir esa imagen.": ["I couldn't open that image.", "Não consegui abrir essa imagem.", "Je n’ai pas pu ouvrir cette image.", "Ich konnte das Bild nicht öffnen."],
  "Dibuja algo primero.": ["Draw something first.", "Desenhe algo primeiro.", "Dessinez d’abord quelque chose.", "Zeichne zuerst etwas."],
  "Elige una imagen primero.": ["Pick an image first.", "Escolha uma imagem primeiro.", "Choisissez d’abord une image.", "Wähle zuerst ein Bild."],
  "Esa imagen tiene demasiado detalle para un puntero; prueba con una más simple.": ["That image has too much detail for a pointer; try a simpler one.", "Essa imagem tem detalhe demais para um ponteiro; tente uma mais simples.", "Cette image a trop de détails pour un pointeur ; essayez-en une plus simple.", "Das Bild ist für einen Zeiger zu detailreich; versuch ein einfacheres."],
  "Poniendo…": ["Applying…", "Aplicando…", "Application…", "Wird gesetzt…"],
  "Puntero de antes puesto.": ["Previous pointer restored.", "Ponteiro anterior de volta.", "Pointeur précédent remis.", "Vorheriger Zeiger wiederhergestellt."],
  "Puntero puesto en todo Windows, también en enlaces y botones.": ["Pointer applied across Windows, also on links and buttons.", "Ponteiro aplicado em todo o Windows, também em links e botões.", "Pointeur appliqué dans tout Windows, aussi sur les liens et boutons.", "Zeiger in ganz Windows gesetzt, auch bei Links und Schaltflächen."],
  "Puntero puesto en todo Windows.": ["Pointer applied across Windows.", "Ponteiro aplicado em todo o Windows.", "Pointeur appliqué dans tout Windows.", "Zeiger in ganz Windows gesetzt."],
  "Ya tienes el puntero de Windows.": ["You already have the Windows pointer.", "Você já está com o ponteiro do Windows.", "Vous avez déjà le pointeur de Windows.", "Du hast schon den Windows-Zeiger."],
  "No encuentro el puntero de Windows en la carpeta Cursors; no cambié nada.": ["I can't find the Windows pointer in the Cursors folder; I didn't change anything.", "Não encontro o ponteiro do Windows na pasta Cursors; não mudei nada.", "Je ne trouve pas le pointeur de Windows dans le dossier Cursors ; je n’ai rien changé.", "Ich finde den Windows-Zeiger im Ordner Cursors nicht; ich habe nichts geändert."],
  "No pude guardar la copia de seguridad; no cambié el puntero.": ["I couldn't save the backup; I didn't change the pointer.", "Não consegui salvar a cópia de segurança; não mudei o ponteiro.", "Je n’ai pas pu enregistrer la sauvegarde ; je n’ai pas changé le pointeur.", "Ich konnte die Sicherung nicht speichern; der Zeiger bleibt unverändert."],
  "Windows no recargó el puntero (código {0}). Desde Copias puedes volver al de antes.": ["Windows didn't reload the pointer (code {0}). You can go back to the previous one from Backups.", "O Windows não recarregou o ponteiro (código {0}). Em Cópias você pode voltar ao anterior.", "Windows n’a pas rechargé le pointeur (code {0}). Depuis Sauvegardes, vous pouvez revenir au précédent.", "Windows hat den Zeiger nicht neu geladen (Code {0}). Unter Sicherungen kannst du zum vorherigen zurück."],
  "Windows no recargó el puntero (código {0}).": ["Windows didn't reload the pointer (code {0}).", "O Windows não recarregou o ponteiro (código {0}).", "Windows n’a pas rechargé le pointeur (code {0}).", "Windows hat den Zeiger nicht neu geladen (Code {0})."],
  "Windows no recargó el puntero.": ["Windows didn't reload the pointer.", "O Windows não recarregou o ponteiro.", "Windows n’a pas rechargé le pointeur.", "Windows hat den Zeiger nicht neu geladen."],
  "Puntero de Windows puesto. El que tenías queda en Copias.": ["Windows pointer applied. The one you had stays in Backups.", "Ponteiro do Windows aplicado. O que você tinha fica em Cópias.", "Pointeur de Windows remis. L’ancien reste dans Sauvegardes.", "Windows-Zeiger gesetzt. Dein bisheriger bleibt unter Sicherungen."],
  "Windows no pudo leer el puntero que hice; no cambié nada.": ["Windows couldn't read the pointer I made; I didn't change anything.", "O Windows não conseguiu ler o ponteiro que fiz; não mudei nada.", "Windows n’a pas pu lire le pointeur créé ; je n’ai rien changé.", "Windows konnte den erstellten Zeiger nicht lesen; ich habe nichts geändert."],
  "La imagen del puntero no es válida o es demasiado grande.": ["The pointer image isn't valid or is too big.", "A imagem do ponteiro não é válida ou é grande demais.", "L’image du pointeur n’est pas valide ou est trop grande.", "Das Zeigerbild ist ungültig oder zu groß."],
  "La punta del puntero no es válida.": ["The pointer tip isn't valid.", "A ponta do ponteiro não é válida.", "La pointe du pointeur n’est pas valide.", "Die Zeigerspitze ist ungültig."],
  "La imagen del puntero no es válida.": ["The pointer image isn't valid.", "A imagem do ponteiro não é válida.", "L’image du pointeur n’est pas valide.", "Das Zeigerbild ist ungültig."],
  "La imagen del puntero no es un PNG.": ["The pointer image isn't a PNG.", "A imagem do ponteiro não é um PNG.", "L’image du pointeur n’est pas un PNG.", "Das Zeigerbild ist kein PNG."],
  "La imagen del puntero está dañada.": ["The pointer image is damaged.", "A imagem do ponteiro está danificada.", "L’image du pointeur est endommagée.", "Das Zeigerbild ist beschädigt."],
  "La imagen del puntero tiene que ser cuadrada, de 16 a 256 px.": ["The pointer image has to be square, 16 to 256 px.", "A imagem do ponteiro tem que ser quadrada, de 16 a 256 px.", "L’image du pointeur doit être carrée, de 16 à 256 px.", "Das Zeigerbild muss quadratisch sein, 16 bis 256 px."],
  "El puntero está vacío: dibuja algo primero.": ["The pointer is empty: draw something first.", "O ponteiro está vazio: desenhe algo primeiro.", "Le pointeur est vide : dessinez d’abord quelque chose.", "Der Zeiger ist leer: zeichne zuerst etwas."],
  "Cambiar el puntero del ratón": ["Change the mouse pointer", "Mudar o ponteiro do mouse", "Changer le pointeur de la souris", "Mauszeiger ändern"],
  "Volver al puntero de Windows": ["Go back to the Windows pointer", "Voltar ao ponteiro do Windows", "Revenir au pointeur de Windows", "Zurück zum Windows-Zeiger"],
  "Recargar el puntero": ["Reload the pointer", "Recarregar o ponteiro", "Recharger le pointeur", "Zeiger neu laden"],
  "Puntero normal": ["Normal pointer", "Ponteiro normal", "Pointeur normal", "Normaler Zeiger"],
  "Puntero de enlaces y botones": ["Links and buttons pointer", "Ponteiro de links e botões", "Pointeur des liens et boutons", "Zeiger für Links und Schaltflächen"],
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
    if (d[es] !== tr[i]) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
