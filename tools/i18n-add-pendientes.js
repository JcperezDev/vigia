// 0.21.9: textos que se colaron sin traducir (errores de NVIDIA, planes, ratón) y los que no se traducen (órdenes, clases, nombres de cursor, líneas de autoprueba). Uso: node tools/i18n-add-pendientes.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "{0} · driver {1}": ["{0} · driver {1}", "{0} · driver {1}", "{0} · pilote {1}", "{0} · Treiber {1}"],
  "abrir los ajustes": ["open the settings", "abrir os ajustes", "ouvrir les réglages", "die Einstellungen öffnen"],
  "ajuste de NVIDIA no permitido": ["NVIDIA setting not allowed", "ajuste da NVIDIA não permitido", "réglage NVIDIA non autorisé", "NVIDIA-Einstellung nicht erlaubt"],
  "ajuste de NVIDIA no válido": ["invalid NVIDIA setting", "ajuste da NVIDIA inválido", "réglage NVIDIA non valide", "ungültige NVIDIA-Einstellung"],
  "cambiar un ajuste": ["change a setting", "mudar um ajuste", "modifier un réglage", "eine Einstellung ändern"],
  "El driver de NVIDIA no tiene esta función (driver demasiado viejo).": ["The NVIDIA driver doesn't have this feature (driver too old).", "O driver da NVIDIA não tem esta função (driver antigo demais).", "Le pilote NVIDIA n’a pas cette fonction (pilote trop ancien).", "Der NVIDIA-Treiber hat diese Funktion nicht (Treiber zu alt)."],
  "El driver de NVIDIA pide permiso de administrador para guardar.": ["The NVIDIA driver needs administrator permission to save.", "O driver da NVIDIA pede permissão de administrador para salvar.", "Le pilote NVIDIA demande l’autorisation administrateur pour enregistrer.", "Der NVIDIA-Treiber braucht Administratorrechte zum Speichern."],
  "Falta la copia del permiso de los ratones para despertar el PC.": ["The backup of the mice's permission to wake the PC is missing.", "Falta a cópia da permissão dos mouses para despertar o PC.", "La copie de l’autorisation des souris à réveiller le PC est introuvable.", "Die Sicherung der Weckberechtigung der Mäuse fehlt."],
  "guardar los ajustes": ["save the settings", "salvar os ajustes", "enregistrer les réglages", "die Einstellungen speichern"],
  "Hace falta ejecutar Vigia como administrador.": ["Vigia needs to run as administrator.", "É preciso executar o Vigia como administrador.", "Vigia doit être lancé en tant qu’administrateur.", "Vigia muss als Administrator laufen."],
  "iniciar NVAPI": ["start NVAPI", "iniciar a NVAPI", "démarrer NVAPI", "NVAPI starten"],
  "leer el perfil global": ["read the global profile", "ler o perfil global", "lire le profil global", "das globale Profil lesen"],
  "leer los ajustes": ["read the settings", "ler os ajustes", "lire les réglages", "die Einstellungen lesen"],
  "leer un ajuste": ["read a setting", "ler um ajuste", "lire un réglage", "eine Einstellung lesen"],
  "modo de energía desconocido": ["unknown power mode", "modo de energia desconhecido", "mode d’alimentation inconnu", "unbekannter Energiemodus"],
  "no es un puntero": ["it isn't a pointer", "não é um ponteiro", "ce n’est pas un pointeur", "das ist kein Mauszeiger"],
  "No se pudo cambiar el permiso de los ratones para despertar el PC: {0}": ["Couldn't change the mice's permission to wake the PC: {0}", "Não foi possível mudar a permissão dos mouses para despertar o PC: {0}", "Impossible de modifier l’autorisation des souris à réveiller le PC : {0}", "Die Weckberechtigung der Mäuse konnte nicht geändert werden: {0}"],
  "No se pudo leer el permiso de los ratones para despertar el PC: {0}": ["Couldn't read the mice's permission to wake the PC: {0}", "Não foi possível ler a permissão dos mouses para despertar o PC: {0}", "Impossible de lire l’autorisation des souris à réveiller le PC : {0}", "Die Weckberechtigung der Mäuse konnte nicht gelesen werden: {0}"],
  "No se pudo leer el permiso del ratón para despertar el PC.": ["Couldn't read the mouse's permission to wake the PC.", "Não foi possível ler a permissão do mouse para despertar o PC.", "Impossible de lire l’autorisation de la souris à réveiller le PC.", "Die Weckberechtigung der Maus konnte nicht gelesen werden."],
  "NVIDIA no dejó {0} (código {1}).": ["NVIDIA didn't allow it to {0} (code {1}).", "A NVIDIA não deixou {0} (código {1}).", "NVIDIA n’a pas permis de {0} (code {1}).", "NVIDIA hat nicht erlaubt, {0} (Code {1})."],
  "opción de arranque no permitida": ["boot option not allowed", "opção de inicialização não permitida", "option de démarrage non autorisée", "Startoption nicht erlaubt"],
  "permisos de ratones no válidos": ["invalid mouse permissions", "permissões de mouses inválidas", "autorisations de souris non valides", "ungültige Mausberechtigungen"],
  "plan de energía desconocido": ["unknown power plan", "plano de energia desconhecido", "mode de gestion de l’alimentation inconnu", "unbekannter Energiesparplan"],
  "tarjetas de red no válidas": ["invalid network adapters", "placas de rede inválidas", "cartes réseau non valides", "ungültige Netzwerkadapter"],
  "valor de NetBIOS no válido": ["invalid NetBIOS value", "valor de NetBIOS inválido", "valeur NetBIOS non valide", "ungültiger NetBIOS-Wert"],
  "valor de NVIDIA no permitido": ["NVIDIA value not allowed", "valor da NVIDIA não permitido", "valeur NVIDIA non autorisée", "NVIDIA-Wert nicht erlaubt"],
  "valor de NVIDIA no válido": ["invalid NVIDIA value", "valor da NVIDIA inválido", "valeur NVIDIA non valide", "ungültiger NVIDIA-Wert"],
  "valor de prioridad no permitido": ["priority value not allowed", "valor de prioridade não permitido", "valeur de priorité non autorisée", "Prioritätswert nicht erlaubt"],
  "volver un ajuste a de fábrica": ["reset a setting to default", "voltar um ajuste ao padrão", "remettre un réglage par défaut", "eine Einstellung auf Standard zurücksetzen"],
  "lectura: {0} planes, en uso «{1}»": ["read: {0} plans, in use «{1}»", "leitura: {0} planos, em uso «{1}»", "lecture : {0} modes, utilisé « {1} »", "gelesen: {0} Pläne, aktiv „{1}“"],
};
const SAME = ["/Online /Cleanup-Image /StartComponentCleanup /Quiet /NoRestart", "10 GB", "100 GB", "Arrow", "Hand", "Mouse", "después:", "div > p", "findings sugs", "net-tw-msg {0}", "net-tw-state on", "ptr-sw erase", "result ok", "riot games", "riot games|easy anti-cheat|battleye", "riot vanguard", "LoadImage {0}", "Vigia · {0} · {1}", "Windows (WinSxS)", "FAIL sin NVIDIA o sin leer: {0}", "poner el mismo plan: Windows acepta y sigue igual", "nvidia (real): «de fábrica» en los que ya estaban de fábrica ({0}) los deja igual", "nvidia (real): aplicar lo que ya tienes no escribe nada ({0})", "nvidia (real): cambiar FXAA y deshacerlo desde Copias lo deja como estaba ({0} / {1})", "nvidia (real): restaurar por Copias el mismo valor deja todo igual"];
const langs = ['en', 'pt', 'fr', 'de'];
langs.forEach((l, i) => {
  const f = path.join(dir, l + '.json');
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) if (j[es] !== tr[i]) { j[es] = tr[i]; n++; }
  fs.writeFileSync(f, JSON.stringify(j));
  console.log(l, n);
});
const sf = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sf, 'utf8'));
let s = 0;
for (const k of SAME) if (!same.includes(k)) { same.push(k); s++; }
fs.writeFileSync(sf, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log('same: +' + s);
