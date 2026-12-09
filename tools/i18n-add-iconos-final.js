// Solo iconos de aplicaciones y motivos de bloqueo compactos; node tools/i18n-add-iconos-final.js
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Solo iconos de aplicaciones en la barra de tareas': [
    'App icons only on the taskbar', 'Somente ícones de aplicativos na barra de tarefas', 'Uniquement les icônes des applications dans la barre des tâches', 'Nur App-Symbole auf der Taskleiste'
  ],
  'Agrupa las ventanas de cada aplicación bajo su icono y oculta sus nombres, tanto en la barra principal como en otras pantallas de Windows 11. No cambia la lupa ni los iconos del escritorio. Puede que no se vea hasta que vuelvas a entrar en la sesión.': [
    'Groups each app’s windows under its icon and hides their names, on both the main taskbar and other displays in Windows 11. It does not change the search icon or desktop icons. You may need to sign out and back in to see the change.',
    'Agrupa as janelas de cada aplicativo sob seu ícone e oculta os nomes, tanto na barra principal quanto em outras telas do Windows 11. Não altera a lupa nem os ícones da área de trabalho. Talvez só apareça ao sair e entrar na sessão novamente.',
    'Regroupe les fenêtres de chaque application sous son icône et masque leurs noms, dans la barre principale et sur les autres écrans de Windows 11. Ne modifie ni la loupe ni les icônes du bureau. Il peut être nécessaire de fermer puis rouvrir la session pour voir le changement.',
    'Gruppiert die Fenster jeder App unter ihrem Symbol und blendet ihre Namen aus, auf der Haupttaskleiste und auf weiteren Bildschirmen unter Windows 11. Das Suchsymbol und die Desktopsymbole bleiben unverändert. Die Änderung wird möglicherweise erst nach erneutem Anmelden sichtbar.'
  ],
  'Las ventanas de una misma aplicación se agrupan sin etiquetas de texto. Vigia guarda los valores anteriores para Deshacer.': [
    'Windows from the same app are grouped without text labels. Vigia saves the previous values for Undo.',
    'As janelas do mesmo aplicativo são agrupadas sem rótulos de texto. O Vigia salva os valores anteriores para Desfazer.',
    'Les fenêtres d’une même application sont regroupées sans libellés de texte. Vigia enregistre les valeurs précédentes pour Annuler.',
    'Fenster derselben App werden ohne Textbeschriftungen gruppiert. Vigia speichert die vorherigen Werte zum Rückgängigmachen.'
  ],
  'Elige solo una opción: iconos agrupados o ventanas sin agrupar.': [
    'Choose just one option: grouped icons or ungrouped windows.', 'Escolha apenas uma opção: ícones agrupados ou janelas sem agrupar.', 'Choisissez une seule option : icônes regroupées ou fenêtres non regroupées.', 'Wähle nur eine Option: gruppierte Symbole oder nicht gruppierte Fenster.'
  ],
  'Por qué no se cambia': ['Why this stays unchanged', 'Por que não é alterado', 'Pourquoi ce réglage reste inchangé', 'Warum dies unverändert bleibt'],
  'Ajustes: solo iconos de aplicaciones en la barra de tareas, con copia y Deshacer. Las opciones de accesos del escritorio se retiran sin tocar tus iconos ni tus copias. Los motivos de protección quedan plegados, sin avisos naranjas repetidos.': [
    'Tweaks: app icons only on the taskbar, with backup and Undo. Desktop shortcut options are removed without changing your icons or backups. Protection reasons are collapsed, without repeated orange warnings.',
    'Ajustes: somente ícones de aplicativos na barra de tarefas, com cópia e Desfazer. As opções de atalhos da área de trabalho são removidas sem alterar seus ícones nem suas cópias. Os motivos de proteção ficam recolhidos, sem avisos laranja repetidos.',
    'Réglages : uniquement les icônes des applications dans la barre des tâches, avec sauvegarde et Annuler. Les options de raccourcis du bureau sont retirées sans modifier vos icônes ni vos sauvegardes. Les motifs de protection restent repliés, sans avertissements orange répétés.',
    'Tweaks: nur App-Symbole auf der Taskleiste, mit Sicherung und Rückgängig. Die Optionen für Desktopverknüpfungen entfallen, ohne deine Symbole oder Sicherungen zu verändern. Die Schutzgründe sind eingeklappt, ohne wiederholte orange Warnungen.'
  ]
};
for (const [i, lang] of ['en', 'pt', 'fr', 'de'].entries()) {
  const file = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(file, 'utf8'), bom = raw.startsWith('\ufeff');
  const data = JSON.parse(bom ? raw.slice(1) : raw);
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw new Error(es); data[es] = tr[i]; }
  fs.writeFileSync(file, (bom ? '\ufeff' : '') + JSON.stringify(data));
  console.log(lang, Object.keys(T).length);
}
