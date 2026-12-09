// Tarjetas de la sección ISO (oficial, sin relleno, USB). Uso: node tools/i18n-add-iso-tarjetas.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "64 bits": [
  "64-bit",
  "64 bits",
  "64 bits",
  "64 Bit"
 ],
 "Borra la memoria": [
  "Wipes the drive",
  "Apaga o pendrive",
  "Efface la clé",
  "Löscht den Stick"
 ],
 "Crear la ISO sin relleno": [
  "Build the ISO without the extras",
  "Criar a ISO sem tralha",
  "Créer l'ISO sans superflu",
  "ISO ohne Ballast erstellen"
 ],
 "Cuenta local": [
  "Local account",
  "Conta local",
  "Compte local",
  "Lokales Konto"
 ],
 "De microsoft.com": [
  "From microsoft.com",
  "Do microsoft.com",
  "Depuis microsoft.com",
  "Von microsoft.com"
 ],
 "Elegir qué cambia": [
  "Choose what changes",
  "Escolher o que muda",
  "Choisir ce qui change",
  "Auswählen, was sich ändert"
 ],
 "La imagen de Microsoft, tal cual. Se baja desde su web dentro de Vigia y trae Home, Pro y las demás ediciones.": [
  "Microsoft's image, untouched. It downloads from their site inside Vigia and includes Home, Pro and the other editions.",
  "A imagem da Microsoft, sem mexer. É baixada do site deles dentro do Vigia e traz Home, Pro e as outras edições.",
  "L'image de Microsoft, telle quelle. Elle se télécharge depuis leur site dans Vigia et contient Home, Pro et les autres éditions.",
  "Das Image von Microsoft, unverändert. Es wird in Vigia von deren Website geladen und enthält Home, Pro und die übrigen Editionen."
 ],
 "Pide TPM 2.0": [
  "Needs TPM 2.0",
  "Exige TPM 2.0",
  "Demande TPM 2.0",
  "Braucht TPM 2.0"
 ],
 "Preparar el USB": [
  "Prepare the USB",
  "Preparar o pendrive",
  "Préparer la clé USB",
  "USB-Stick vorbereiten"
 ],
 "Primero baja o elige la ISO oficial.": [
  "First download or pick the official ISO.",
  "Primeiro baixe ou escolha a ISO oficial.",
  "Télécharge ou choisis d'abord l'ISO officielle.",
  "Lade zuerst die offizielle ISO herunter oder wähle sie aus."
 ],
 "Qué cambia": [
  "What changes",
  "O que muda",
  "Ce qui change",
  "Was sich ändert"
 ],
 "Sin anuncios": [
  "No ads",
  "Sem anúncios",
  "Sans pubs",
  "Ohne Werbung"
 ],
 "Sin BitLocker automático": [
  "No automatic BitLocker",
  "Sem BitLocker automático",
  "Sans BitLocker automatique",
  "Kein automatisches BitLocker"
 ],
 "USB de 8 GB o más": [
  "USB of 8 GB or more",
  "Pendrive de 8 GB ou mais",
  "Clé de 8 Go ou plus",
  "USB-Stick ab 8 GB"
 ],
 "Vigia parte de la ISO oficial y la arma en tu PC: sin apps de relleno ni anuncios, y con cuenta local si quieres.": [
  "Vigia starts from the official ISO and builds it on your PC: no filler apps or ads, and a local account if you want.",
  "O Vigia parte da ISO oficial e monta no seu PC: sem apps de enchimento nem anúncios, e com conta local se quiser.",
  "Vigia part de l'ISO officielle et la prépare sur ton PC : sans applis superflues ni pubs, et avec un compte local si tu veux.",
  "Vigia geht von der offiziellen ISO aus und baut sie auf deinem PC: ohne Füll-Apps und Werbung, auf Wunsch mit lokalem Konto."
 ],
 "Windows 11 oficial": [
  "Official Windows 11",
  "Windows 11 oficial",
  "Windows 11 officiel",
  "Offizielles Windows 11"
 ],
 "Windows 11 sin relleno": [
  "Windows 11 without the extras",
  "Windows 11 sem tralha",
  "Windows 11 sans superflu",
  "Windows 11 ohne Ballast"
 ],
 "Ya la tengo": [
  "I already have it",
  "Já tenho",
  "Je l'ai déjà",
  "Habe ich schon"
 ],
 "Vigia pasa la ISO a una memoria USB para instalar Windows desde ella, sin programas aparte.": [
  "Vigia puts the ISO on a USB stick so you can install Windows from it, no extra programs.",
  "O Vigia passa a ISO para um pendrive para instalar o Windows a partir dele, sem programas extras.",
  "Vigia copie l'ISO sur une clé USB pour installer Windows depuis celle-ci, sans autre programme.",
  "Vigia bringt die ISO auf einen USB-Stick, um Windows davon zu installieren, ohne Zusatzprogramme."
 ],
 "Arranca en UEFI": [
  "Boots in UEFI",
  "Dá boot em UEFI",
  "Démarre en UEFI",
  "Startet per UEFI"
 ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(f, 'utf8'); const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (d[es] !== tr[i]) { d[es] = tr[i]; n++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: ${n} textos puestos`);
});
