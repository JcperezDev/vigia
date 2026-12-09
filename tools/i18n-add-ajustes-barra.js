// Ajustes y alineación de la barra; uso: node tools/i18n-add-ajustes-barra.js
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Seleccionar': ['Select', 'Selecionar', 'Sélectionner', 'Auswählen'],
  'Seleccionado': ['Selected', 'Selecionado', 'Sélectionné', 'Ausgewählt'],
  'Centrar Inicio y las aplicaciones': ['Center Start and apps', 'Centralizar Iniciar e os aplicativos', 'Centrer Démarrer et les applications', 'Start und Apps zentrieren'],
  'El botón de Inicio y los iconos de las aplicaciones van al centro de la barra de tareas de Windows 11. Es la opción «Alineación de la barra de tareas» de Configuración. Puede que no se vea hasta que vuelvas a entrar en la sesión.': [
    'The Start button and app icons move to the center of the Windows 11 taskbar. This is the «Taskbar alignment» option in Settings. You may need to sign out and back in to see the change.',
    'O botão Iniciar e os ícones dos aplicativos vão para o centro da barra de tarefas do Windows 11. É a opção «Alinhamento da barra de tarefas» nas Configurações. Talvez só apareça ao sair e entrar na sessão novamente.',
    'Le bouton Démarrer et les icônes des applications passent au centre de la barre des tâches de Windows 11. C’est l’option « Alignement de la barre des tâches » des Paramètres. Il peut être nécessaire de fermer puis rouvrir la session pour voir le changement.',
    'Die Start-Schaltfläche und die App-Symbole werden auf der Windows-11-Taskleiste zentriert. Das ist die Option «Taskleistenausrichtung» in den Einstellungen. Die Änderung wird möglicherweise erst nach erneutem Anmelden sichtbar.'
  ],
  'El botón de Inicio y los iconos cambian de sitio. Vigia guarda la alineación anterior para Deshacer.': [
    'The Start button and icons move. Vigia saves the previous alignment for Undo.',
    'O botão Iniciar e os ícones mudam de lugar. O Vigia salva o alinhamento anterior para Desfazer.',
    'Le bouton Démarrer et les icônes changent de place. Vigia enregistre l’alignement précédent pour Annuler.',
    'Die Start-Schaltfläche und die Symbole ändern ihre Position. Vigia speichert die vorherige Ausrichtung zum Rückgängigmachen.'
  ],
  'Marca lo que Vigia no debe tocar. Estas protecciones se guardan al empezar; Windows Update siempre está protegido.': [
    'Select what Vigia must not change. These protections are saved when you start; Windows Update is always protected.',
    'Marque o que o Vigia não deve alterar. Essas proteções são salvas ao começar; o Windows Update está sempre protegido.',
    'Cochez ce que Vigia ne doit pas modifier. Ces protections sont enregistrées au démarrage ; Windows Update est toujours protégé.',
    'Markiere, was Vigia nicht ändern darf. Diese Schutzoptionen werden beim Start gespeichert; Windows Update bleibt immer geschützt.'
  ],
  'No se toca: «{0}» está protegido.': ['Left unchanged: «{0}» is protected.', 'Não é alterado: «{0}» está protegido.', 'Inchangé : « {0} » est protégé.', 'Unverändert: «{0}» ist geschützt.'],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(file, 'utf8'), bom = raw.startsWith('\ufeff');
  const data = JSON.parse(bom ? raw.slice(1) : raw);
  for (const [es, tr] of Object.entries(T)) { if (tr.length !== 4) throw new Error(es); data[es] = tr[i]; }
  fs.writeFileSync(file, (bom ? '\ufeff' : '') + JSON.stringify(data));
  console.log(lang, Object.keys(T).length);
});
