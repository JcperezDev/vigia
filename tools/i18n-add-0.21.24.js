'use strict';
// Novedades 0.21.24 (código abierto, datos de uso al instalar, actualizar sin atascos, web nueva).
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.24.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Vigia pasa a código abierto, el instalador pregunta por los datos de uso y actualizar ya no se atasca": [
    "Vigia goes open source, the installer asks about usage data, and updating no longer gets stuck",
    "O Vigia vira código aberto, o instalador pergunta sobre os dados de uso e atualizar não trava mais",
    "Vigia passe en open source, l'installateur demande pour les données d'usage et la mise à jour ne bloque plus",
    "Vigia wird Open Source, das Installationsprogramm fragt nach den Nutzungsdaten und das Aktualisieren hängt nicht mehr"
  ],
  "Vigia ahora es software libre (GPL-3.0) y su código está en GitHub. Por eso, al abrir esta versión vuelve a salir la bienvenida para aceptar la licencia nueva.": [
    "Vigia is now free software (GPL-3.0) and its code is on GitHub. That's why the welcome screen shows up again when you open this version, so you can accept the new license.",
    "O Vigia agora é software livre (GPL-3.0) e o código está no GitHub. Por isso, ao abrir esta versão, as boas-vindas aparecem de novo para você aceitar a nova licença.",
    "Vigia est maintenant un logiciel libre (GPL-3.0) et son code est sur GitHub. C'est pourquoi l'accueil réapparaît à l'ouverture de cette version, pour accepter la nouvelle licence.",
    "Vigia ist jetzt freie Software (GPL-3.0) und der Code liegt auf GitHub. Deshalb erscheint beim Öffnen dieser Version die Begrüßung erneut, damit du die neue Lizenz annimmst."
  ],
  "Instalador: la primera vez que instalas Vigia te pregunta por los datos de uso anónimos, con «Seguir», «No mandar datos» y «Ver privacidad». Al actualizar no vuelve a preguntar, y lo que elijas lo cambias luego en Configuración.": [
    "Installer: the first time you install Vigia it asks about anonymous usage data, with “Continue”, “Don't send data” and “See privacy”. Updates don't ask again, and you can change your choice later in Settings.",
    "Instalador: na primeira vez que você instala o Vigia, ele pergunta sobre os dados de uso anônimos, com «Continuar», «Não enviar dados» e «Ver privacidade». Ao atualizar não pergunta de novo, e o que você escolher dá para mudar depois em Configurações.",
    "Installateur : la première fois que tu installes Vigia, il te demande pour les données d'usage anonymes, avec « Continuer », « Ne pas envoyer de données » et « Voir la confidentialité ». Les mises à jour ne redemandent pas, et tu changes ton choix plus tard dans Paramètres.",
    "Installationsprogramm: Bei der ersten Installation von Vigia fragt es nach den anonymen Nutzungsdaten, mit „Weiter“, „Keine Daten senden“ und „Datenschutz ansehen“. Updates fragen nicht erneut, und deine Wahl änderst du später in den Einstellungen."
  ],
  "Actualizar: si la carpeta de Vigia tenía permisos que el instalador no acepta, cada intento se paraba sin avanzar. Ahora Vigia lo ve antes y baja el instalador publicado, que repara la carpeta.": [
    "Update: if the Vigia folder had permissions the installer doesn't accept, every attempt stopped without getting anywhere. Now Vigia spots it first and downloads the published installer, which repairs the folder.",
    "Atualizar: se a pasta do Vigia tinha permissões que o instalador não aceita, cada tentativa parava sem avançar. Agora o Vigia percebe antes e baixa o instalador publicado, que conserta a pasta.",
    "Mise à jour : si le dossier de Vigia avait des autorisations que l'installateur n'accepte pas, chaque tentative s'arrêtait sans avancer. Maintenant Vigia le voit avant et télécharge l'installateur publié, qui répare le dossier.",
    "Aktualisieren: Wenn der Vigia-Ordner Berechtigungen hatte, die das Installationsprogramm nicht akzeptiert, blieb jeder Versuch stehen. Jetzt erkennt Vigia das vorher und lädt das veröffentlichte Installationsprogramm herunter, das den Ordner repariert."
  ],
  "Instalador: si GitHub no contesta al preguntar por la versión nueva, sigue por la página pública de descargas en vez de quedarse sin actualizar.": [
    "Installer: if GitHub doesn't answer when it checks for the new version, it carries on through the public download page instead of being unable to update.",
    "Instalador: se o GitHub não responde ao perguntar pela versão nova, ele segue pela página pública de downloads em vez de ficar sem atualizar.",
    "Installateur : si GitHub ne répond pas quand il cherche la nouvelle version, il passe par la page publique de téléchargement au lieu de rester sans mise à jour.",
    "Installationsprogramm: Wenn GitHub bei der Suche nach der neuen Version nicht antwortet, macht es über die öffentliche Download-Seite weiter, statt ohne Update zu bleiben."
  ],
  "La web de Vigia pasa a vigiaos.vercel.app, y es la dirección que copia «Copiar enlace». La de antes sigue funcionando.": [
    "Vigia's website moves to vigiaos.vercel.app, and that's the address “Copy link” copies. The old one still works.",
    "O site do Vigia passa para vigiaos.vercel.app, e é esse endereço que «Copiar link» copia. O antigo continua funcionando.",
    "Le site de Vigia passe à vigiaos.vercel.app, et c'est l'adresse que copie « Copier le lien ». L'ancienne marche toujours.",
    "Die Website von Vigia zieht nach vigiaos.vercel.app um, und diese Adresse kopiert „Link kopieren“. Die alte funktioniert weiter."
  ]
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
