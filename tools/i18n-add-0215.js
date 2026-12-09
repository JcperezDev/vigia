// Novedades de 0.21.5 en en/pt/fr/de (mismo formato que i18n-add-0214.js). Uso: node tools/i18n-add-0215.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Más tranquila y más segura": ["Calmer and safer", "Mais calmo e mais seguro", "Plus calme et plus sûr", "Ruhiger und sicherer"],
  "Módulos más tranquilos: el ámbar queda para lo que pide atención y las explicaciones largas van plegadas en «¿Cómo funciona?».": ["Calmer modules: amber is kept for what needs attention, and long explanations are folded under «How does it work?».", "Módulos mais calmos: o âmbar fica para o que pede atenção e as explicações longas ficam recolhidas em «Como funciona?».", "Modules plus calmes : l'ambre est réservé à ce qui demande de l'attention et les longues explications sont repliées sous « Comment ça marche ? ».", "Ruhigere Module: Bernstein bleibt für das, was Aufmerksamkeit braucht, und lange Erklärungen sind unter „Wie funktioniert das?“ eingeklappt."],
  "ISO de Windows: ya no repite debajo el aviso de Windows 10 y el USB se prepara en tres pasos.": ["Windows ISO: the Windows 10 warning is no longer repeated below, and the USB is prepared in three steps.", "ISO do Windows: o aviso do Windows 10 já não se repete embaixo e o pendrive é preparado em três passos.", "ISO de Windows : l'avertissement Windows 10 n'est plus répété en dessous et la clé USB se prépare en trois étapes.", "Windows-ISO: Der Windows-10-Hinweis wird darunter nicht mehr wiederholt, und der USB-Stick wird in drei Schritten vorbereitet."],
  "Puente solo descarga por HTTPS, también después de una redirección.": ["Puente only downloads over HTTPS, also after a redirect.", "O Puente só baixa por HTTPS, também depois de um redirecionamento.", "Puente ne télécharge qu'en HTTPS, y compris après une redirection.", "Puente lädt nur über HTTPS herunter, auch nach einer Weiterleitung."],
  "Inicio de Windows: el ayudante con permisos solo cambia elementos que Vigia listó.": ["Windows startup: the elevated helper only changes items Vigia listed.", "Inicialização do Windows: o ajudante com permissões só altera itens que o Vigia listou.", "Démarrage de Windows : l'assistant avec droits ne modifie que les éléments listés par Vigia.", "Windows-Autostart: Der Helfer mit Adminrechten ändert nur Einträge, die Vigia aufgelistet hat."],
  "BIOS: la fecha ya no sale con un día menos y el reinicio a la BIOS se puede reintentar si falla.": ["BIOS: the date no longer shows one day early, and restarting into the BIOS can be retried if it fails.", "BIOS: a data já não aparece com um dia a menos e o reinício para a BIOS pode ser repetido se falhar.", "BIOS : la date n'affiche plus un jour de moins et le redémarrage vers le BIOS peut être relancé en cas d'échec.", "BIOS: Das Datum zeigt keinen Tag zu früh mehr, und der Neustart ins BIOS lässt sich wiederholen, wenn er fehlschlägt."],
  "Tras un error, los botones vuelven a su texto normal.": ["After an error, buttons go back to their normal text.", "Depois de um erro, os botões voltam ao texto normal.", "Après une erreur, les boutons retrouvent leur texte normal.", "Nach einem Fehler zeigen die Schaltflächen wieder ihren normalen Text."],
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
