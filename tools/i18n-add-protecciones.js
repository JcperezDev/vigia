// Licencia y protecciones al empezar (en/pt/fr/de). Uso: node tools/i18n-add-protecciones.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Antes de empezar": ["Before you start", "Antes de começar", "Avant de commencer", "Bevor du anfängst"],
  "Vigia es gratis, no pide cuenta y no manda tus datos a ningún lado. Cada cambio se puede deshacer y nunca toca la BIOS ni el antivirus.": ["Vigia is free, needs no account and doesn't send your data anywhere. Every change can be undone and it never touches the BIOS or the antivirus.", "O Vigia é grátis, não pede conta e não envia seus dados para lugar nenhum. Cada mudança pode ser desfeita e ele nunca mexe na BIOS nem no antivírus.", "Vigia est gratuit, ne demande aucun compte et n'envoie vos données nulle part. Chaque changement peut être annulé et il ne touche jamais au BIOS ni à l'antivirus.", "Vigia ist kostenlos, braucht kein Konto und schickt deine Daten nirgendwohin. Jede Änderung lässt sich rückgängig machen, und BIOS und Virenschutz bleiben unangetastet."],
  "Se usa con la licencia PolyForm Noncommercial 1.0.0: puedes usarla, copiarla y modificarla sin fines comerciales. Se entrega tal cual, sin garantía.": ["It's used under the PolyForm Noncommercial 1.0.0 license: you can use, copy and modify it for non-commercial purposes. It's provided as is, without warranty.", "É usado sob a licença PolyForm Noncommercial 1.0.0: você pode usar, copiar e modificar sem fins comerciais. É fornecido como está, sem garantia.", "Il s'utilise sous la licence PolyForm Noncommercial 1.0.0 : vous pouvez l'utiliser, le copier et le modifier à des fins non commerciales. Il est fourni tel quel, sans garantie.", "Es steht unter der Lizenz PolyForm Noncommercial 1.0.0: Du darfst es nicht-kommerziell nutzen, kopieren und ändern. Es wird ohne Gewähr bereitgestellt, so wie es ist."],
  "Protecciones": ["Protections", "Proteções", "Protections", "Schutz"],
  "Marca lo que Vigia no debe tocar. Lo cambias cuando quieras en Configuración.": ["Tick what Vigia must not touch. You can change it any time in Settings.", "Marque o que o Vigia não deve mexer. Você muda quando quiser em Configurações.", "Cochez ce que Vigia ne doit pas toucher. Vous pouvez le changer à tout moment dans Paramètres.", "Hake an, was Vigia nicht anfassen soll. Du kannst es jederzeit in den Einstellungen ändern."],
  "Acepto la licencia de uso": ["I accept the license", "Aceito a licença de uso", "J'accepte la licence d'utilisation", "Ich akzeptiere die Lizenz"],
  "Leer la licencia": ["Read the license", "Ler a licença", "Lire la licence", "Lizenz lesen"],
  "Empezar": ["Start", "Começar", "Commencer", "Loslegen"],
  "Zonas de Windows que los ajustes no tocan mientras estén marcadas. Lo que ya cambiaste se queda como está; lo deshaces en Ajustes.": ["Areas of Windows the settings don't touch while they're ticked. What you already changed stays as it is; you undo it in Tweaks.", "Áreas do Windows que os ajustes não mexem enquanto estiverem marcadas. O que você já mudou fica como está; você desfaz em Ajustes.", "Zones de Windows que les réglages ne touchent pas tant qu'elles sont cochées. Ce que vous avez déjà changé reste tel quel ; vous l'annulez dans Réglages.", "Bereiche von Windows, die die Einstellungen nicht anfassen, solange sie angehakt sind. Was du schon geändert hast, bleibt so; rückgängig machst du es unter Optimierungen."],
  "Windows Update": ["Windows Update", "Windows Update", "Windows Update", "Windows Update"],
  "Batería y suspensión": ["Battery and sleep", "Bateria e suspensão", "Batterie et veille", "Akku und Energiesparen"],
  "Impresora": ["Printer", "Impressora", "Imprimante", "Drucker"],
  "No se cambia cuándo ni cómo se instalan las actualizaciones de Windows ni de los drivers.": ["When and how Windows and driver updates install isn't changed.", "Não se muda quando nem como as atualizações do Windows e dos drivers são instaladas.", "On ne change ni quand ni comment s'installent les mises à jour de Windows et des pilotes.", "Wann und wie Windows- und Treiberupdates installiert werden, bleibt unverändert."],
  "No se cambia el plan de energía, la hibernación ni el ahorro de USB y PCIe. Pensada para portátiles.": ["The power plan, hibernation and USB/PCIe power saving aren't changed. Meant for laptops.", "Não se muda o plano de energia, a hibernação nem a economia de USB e PCIe. Pensada para notebooks.", "On ne change ni le mode d'alimentation, ni la mise en veille prolongée, ni l'économie d'énergie USB et PCIe. Pensé pour les portables.", "Energiesparplan, Ruhezustand und USB-/PCIe-Energiesparen bleiben unverändert. Gedacht für Laptops."],
  "No se apaga el servicio de impresión.": ["The print service isn't turned off.", "O serviço de impressão não é desligado.", "Le service d'impression n'est pas désactivé.", "Der Druckdienst wird nicht abgeschaltet."],
  "Lo bloquea tu protección «{0}». La cambias en Configuración › Protecciones.": ["Blocked by your \"{0}\" protection. You can change it in Settings › Protections.", "Bloqueado pela sua proteção «{0}». Você muda em Configurações › Proteções.", "Bloqué par votre protection « {0} ». Vous la changez dans Paramètres › Protections.", "Von deinem Schutz „{0}“ blockiert. Ändern kannst du das unter Einstellungen › Schutz."],
  "de fábrica: «Batería y suspensión» solo si tiene batería": ["default: \"Battery and sleep\" only with a battery", "padrão: «Bateria e suspensão» só com bateria", "par défaut : « Batterie et veille » seulement avec batterie", "Standard: „Akku und Energiesparen“ nur mit Akku"],
  "Antes de empezar, Vigia te muestra la licencia y te deja marcar «Protecciones»: Windows Update, batería y suspensión o la impresora. Lo marcado no se toca; lo cambias en Configuración.": ["Before you start, Vigia shows you the license and lets you tick \"Protections\": Windows Update, battery and sleep, or the printer. What's ticked isn't touched; you change it in Settings.", "Antes de começar, o Vigia mostra a licença e deixa você marcar «Proteções»: Windows Update, bateria e suspensão ou a impressora. O que estiver marcado não é mexido; você muda em Configurações.", "Avant de commencer, Vigia vous montre la licence et vous laisse cocher « Protections » : Windows Update, batterie et veille ou l'imprimante. Ce qui est coché n'est pas touché ; vous le changez dans Paramètres.", "Bevor es losgeht, zeigt dir Vigia die Lizenz und lässt dich „Schutz“ anhaken: Windows Update, Akku und Energiesparen oder den Drucker. Was angehakt ist, wird nicht angefasst; ändern kannst du es in den Einstellungen."],
  "«Tus juegos» encuentra también los juegos de EA app, Origin, GOG Galaxy, Ubisoft Connect y Battle.net.": ["\"Your games\" now also finds games from the EA app, Origin, GOG Galaxy, Ubisoft Connect and Battle.net.", "«Seus jogos» agora também encontra os jogos do EA app, Origin, GOG Galaxy, Ubisoft Connect e Battle.net.", "« Vos jeux » trouve aussi les jeux de l'EA app, d'Origin, de GOG Galaxy, d'Ubisoft Connect et de Battle.net.", "„Deine Spiele“ findet jetzt auch Spiele aus der EA app, Origin, GOG Galaxy, Ubisoft Connect und Battle.net."],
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
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
