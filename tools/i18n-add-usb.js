'use strict';
// Textos del USB de instalación hecho solo con Vigia (sin PowerShell, PCs antiguos, aviso al conectar la memoria).
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  ', también en PCs antiguos': [', also on older PCs', ', também em PCs antigos', ', y compris sur les PC anciens', ', auch auf älteren PCs'],
  '{0} (código {1}{2}).': ['{0} (code {1}{2}).', '{0} (código {1}{2}).', '{0} (code {1}{2}).', '{0} (Code {1}{2}).'],
  'Bájala de Microsoft desde aquí o elige una que ya tengas. Si acabas de crear una, ya está puesta.': ['Download it from Microsoft right here or pick one you already have. If you just created one, it’s already set.', 'Baixe da Microsoft daqui mesmo ou escolha uma que você já tenha. Se acabou de criar uma, ela já está aqui.', 'Téléchargez-la depuis Microsoft ici même ou choisissez-en une que vous avez déjà. Si vous venez d’en créer une, elle est déjà là.', 'Lade sie hier direkt von Microsoft herunter oder wähle eine, die du schon hast. Wenn du gerade eine erstellt hast, ist sie schon eingetragen.'],
  'Bajando Windows {0} de Microsoft… Cuando termine se pone aquí sola.': ['Downloading Windows {0} from Microsoft… It will appear here by itself when done.', 'Baixando o Windows {0} da Microsoft… Quando terminar, aparece aqui sozinha.', 'Téléchargement de Windows {0} depuis Microsoft… Elle apparaîtra ici toute seule à la fin.', 'Windows {0} wird von Microsoft geladen… Wenn es fertig ist, erscheint es hier von selbst.'],
  'Conecta una memoria USB de 8 GB o más. Vigia la ve sola al conectarla.': ['Plug in a USB stick of 8 GB or more. Vigia sees it by itself when you plug it in.', 'Conecte um pendrive de 8 GB ou mais. O Vigia o vê sozinho ao conectar.', 'Branchez une clé USB de 8 Go ou plus. Vigia la détecte toute seule.', 'Stecke einen USB-Stick mit 8 GB oder mehr ein. Vigia erkennt ihn von selbst.'],
  'el disco no tiene código de arranque': ['the disk has no boot code', 'o disco não tem código de inicialização', 'le disque n’a pas de code de démarrage', 'der Datenträger hat keinen Startcode'],
  'el disco no tiene firma de arranque': ['the disk has no boot signature', 'o disco não tem assinatura de inicialização', 'le disque n’a pas de signature de démarrage', 'der Datenträger hat keine Startsignatur'],
  'Esa ISO no arranca en PCs antiguos (no trae bootmgr ni boot\\bcd). Pásala para PC moderno (UEFI).': ['That ISO doesn’t boot on older PCs (it has no bootmgr or boot\\bcd). Write it for modern PCs (UEFI).', 'Essa ISO não inicia em PCs antigos (não tem bootmgr nem boot\\bcd). Grave-a para PC moderno (UEFI).', 'Cette ISO ne démarre pas sur les PC anciens (pas de bootmgr ni de boot\\bcd). Écrivez-la pour PC moderne (UEFI).', 'Diese ISO startet nicht auf älteren PCs (kein bootmgr und kein boot\\bcd). Schreibe sie für moderne PCs (UEFI).'],
  'Esa memoria USB ya no está. Vuelve a elegirla.': ['That USB stick is gone. Pick it again.', 'Esse pendrive não está mais aqui. Escolha de novo.', 'Cette clé USB n’est plus là. Choisissez-la à nouveau.', 'Dieser USB-Stick ist nicht mehr da. Wähle ihn erneut.'],
  'La memoria no quedó con el tipo de partición pedido.': ['The stick didn’t end up with the requested partition type.', 'O pendrive não ficou com o tipo de partição pedido.', 'La clé n’a pas le type de partition demandé.', 'Der Stick hat nicht den gewünschten Partitionstyp.'],
  'la partición no es FAT32': ['the partition is not FAT32', 'a partição não é FAT32', 'la partition n’est pas en FAT32', 'die Partition ist nicht FAT32'],
  'la partición no está marcada como activa': ['the partition is not marked as active', 'a partição não está marcada como ativa', 'la partition n’est pas marquée comme active', 'die Partition ist nicht als aktiv markiert'],
  'la partición no tiene código de arranque': ['the partition has no boot code', 'a partição não tem código de inicialização', 'la partition n’a pas de code de démarrage', 'die Partition hat keinen Startcode'],
  'la partición no tiene firma de arranque': ['the partition has no boot signature', 'a partição não tem assinatura de inicialização', 'la partition n’a pas de signature de démarrage', 'die Partition hat keine Startsignatur'],
  'Listo: {0} ({1}:) ya sirve para instalar Windows{2}. Arranca el PC desde el USB (en MSI, F11 al encender).': ['Done: {0} ({1}:) is ready to install Windows{2}. Boot the PC from the USB (on MSI, F11 at power-on).', 'Pronto: {0} ({1}:) já serve para instalar o Windows{2}. Inicie o PC pelo USB (na MSI, F11 ao ligar).', 'C’est prêt : {0} ({1}:) permet d’installer Windows{2}. Démarrez le PC depuis la clé USB (sur MSI, F11 à l’allumage).', 'Fertig: {0} ({1}:) kann jetzt Windows installieren{2}. Starte den PC vom USB-Stick (bei MSI F11 beim Einschalten).'],
  'Para PCs sin UEFI. La memoria sigue arrancando en los modernos.': ['For PCs without UEFI. The stick still boots on modern ones.', 'Para PCs sem UEFI. O pendrive continua iniciando nos modernos.', 'Pour les PC sans UEFI. La clé démarre toujours sur les modernes.', 'Für PCs ohne UEFI. Der Stick startet weiterhin auf modernen PCs.'],
  'También para PCs antiguos (BIOS)': ['Also for older PCs (BIOS)', 'Também para PCs antigos (BIOS)', 'Aussi pour les PC anciens (BIOS)', 'Auch für ältere PCs (BIOS)'],
  'UEFI y PCs antiguos': ['UEFI and older PCs', 'UEFI e PCs antigos', 'UEFI et PC anciens', 'UEFI und ältere PCs'],
  'Windows no dejó borrar la memoria': ['Windows didn’t let the stick be erased', 'O Windows não deixou apagar o pendrive', 'Windows n’a pas permis d’effacer la clé', 'Windows hat das Löschen des Sticks nicht zugelassen'],
  'Windows no dejó crear la partición': ['Windows didn’t let the partition be created', 'O Windows não deixou criar a partição', 'Windows n’a pas permis de créer la partition', 'Windows hat das Anlegen der Partition nicht zugelassen'],
  'Windows no dejó formatear la memoria': ['Windows didn’t let the stick be formatted', 'O Windows não deixou formatar o pendrive', 'Windows n’a pas permis de formater la clé', 'Windows hat das Formatieren des Sticks nicht zugelassen'],
  'Windows no dejó ponerle letra a la memoria': ['Windows didn’t let the stick get a drive letter', 'O Windows não deixou dar letra ao pendrive', 'Windows n’a pas permis de donner une lettre à la clé', 'Windows hat dem Stick keinen Laufwerksbuchstaben gegeben'],
  'Windows no dejó preparar la memoria': ['Windows didn’t let the stick be prepared', 'O Windows não deixou preparar o pendrive', 'Windows n’a pas permis de préparer la clé', 'Windows hat das Vorbereiten des Sticks nicht zugelassen'],
  'Windows no encuentra la partición que acaba de crear.': ['Windows can’t find the partition it just created.', 'O Windows não encontra a partição que acabou de criar.', 'Windows ne trouve pas la partition qu’il vient de créer.', 'Windows findet die gerade angelegte Partition nicht.'],
  'Windows no le dio volumen a la partición nueva.': ['Windows didn’t give the new partition a volume.', 'O Windows não deu volume à partição nova.', 'Windows n’a pas donné de volume à la nouvelle partition.', 'Windows hat der neuen Partition kein Volume gegeben.'],
  'Windows no le puso letra a la memoria.': ['Windows didn’t give the stick a drive letter.', 'O Windows não deu letra ao pendrive.', 'Windows n’a pas donné de lettre à la clé.', 'Windows hat dem Stick keinen Laufwerksbuchstaben gegeben.'],
  'Windows ya está copiado, pero la memoria no arrancaría en un PC antiguo: {0}. En un PC con UEFI sí arranca.': ['Windows is copied, but the stick wouldn’t boot on an older PC: {0}. It does boot on a PC with UEFI.', 'O Windows já está copiado, mas o pendrive não iniciaria num PC antigo: {0}. Num PC com UEFI ele inicia.', 'Windows est copié, mais la clé ne démarrerait pas sur un PC ancien : {0}. Sur un PC avec UEFI, elle démarre.', 'Windows ist kopiert, aber der Stick würde auf einem älteren PC nicht starten: {0}. Auf einem PC mit UEFI startet er.'],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
