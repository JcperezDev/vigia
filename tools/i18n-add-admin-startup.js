// Autorización explícita del dueño: app pública completa elevada y logon en bandeja; no certifica UAC real.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Vigia se ejecuta completa como administrador. Al iniciar Windows queda en la bandeja, sin abrir la ventana. Si apagas esta opción, se queda apagada.': [
    'All of Vigia runs as administrator. When Windows starts, it stays in the system tray without opening a window. If you turn this option off, it stays off.',
    'O Vigia inteiro é executado como administrador. Ao iniciar o Windows, fica na bandeja, sem abrir a janela. Se você desativar esta opção, ela permanece desativada.',
    'Vigia s’exécute entièrement en tant qu’administrateur. Au démarrage de Windows, il reste dans la zone de notification, sans ouvrir de fenêtre. Si vous désactivez cette option, elle reste désactivée.',
    'Vigia wird vollständig als Administrator ausgeführt. Beim Windows-Start bleibt es im Infobereich, ohne ein Fenster zu öffnen. Wenn du diese Option ausschaltest, bleibt sie ausgeschaltet.'
  ],
  'No se pudo confirmar el inicio como administrador. Usa Vigia instalada en Archivos de programa con permisos protegidos y tu misma sesión de Windows.': [
    'Administrator startup could not be confirmed. Use Vigia installed in Program Files with protected permissions and in your own Windows session.',
    'Não foi possível confirmar a inicialização como administrador. Use o Vigia instalado em Arquivos de Programas com permissões protegidas e na sua própria sessão do Windows.',
    'Le démarrage en tant qu’administrateur n’a pas pu être confirmé. Utilisez Vigia installé dans Program Files avec des autorisations protégées et dans votre propre session Windows.',
    'Der Start als Administrator konnte nicht bestätigt werden. Verwende Vigia aus einer geschützten Installation unter Programme in deiner eigenen Windows-Sitzung.'
  ],
  'Vigia se abre completa como administrador; Windows puede mostrar el escudo y pedir UAC. Al iniciar Windows queda en la bandeja, con inicio protegido y respetando si lo apagaste.': [
    'All of Vigia opens as administrator; Windows may display the shield and ask for UAC approval. At Windows startup it stays in the system tray, using protected startup and respecting your choice to turn it off.',
    'O Vigia inteiro abre como administrador; o Windows pode mostrar o escudo e pedir autorização do UAC. Ao iniciar o Windows, fica na bandeja, com inicialização protegida e respeitando sua escolha de desativá-la.',
    'Vigia s’ouvre entièrement en tant qu’administrateur ; Windows peut afficher le bouclier et demander une autorisation UAC. Au démarrage de Windows, il reste dans la zone de notification, avec un démarrage protégé qui respecte votre choix de le désactiver.',
    'Vigia öffnet sich vollständig als Administrator; Windows kann das Schild anzeigen und eine UAC-Bestätigung verlangen. Beim Windows-Start bleibt es im Infobereich, mit geschütztem Autostart und unter Beachtung deiner Entscheidung, ihn auszuschalten.'
  ],
  'Puente 2.0.8 conserva la corrección al actualizarse e incorpora el inicio elevado protegido.': [
    'Puente 2.0.8 keeps the self-update fix and adds protected elevated startup.',
    'O Puente 2.0.8 mantém a correção da atualização própria e adiciona a inicialização elevada protegida.',
    'Puente 2.0.8 conserve la correction de mise à jour et ajoute le démarrage élevé protégé.',
    'Puente 2.0.8 behält die Korrektur der Selbstaktualisierung bei und ergänzt den geschützten Autostart mit Administratorrechten.'
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json'); const raw = fs.readFileSync(file, 'utf8');
  const bom = raw.startsWith('\ufeff') ? '\ufeff' : ''; const obj = JSON.parse(raw.replace(/^\ufeff/, ''));
  for (const [es, values] of Object.entries(T)) { if (values.length !== 4) throw Error(es); obj[es] = values[i]; }
  fs.writeFileSync(file, bom + JSON.stringify(obj));
  console.log(lang + ': ' + Object.keys(T).length + ' textos');
});
