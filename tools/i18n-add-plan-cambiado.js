// Plan «Vigia» creado pero Windows usa otro: no se dice «prueba el plan» como si nunca lo hubiera puesto.
// Uso: node tools/i18n-add-plan-cambiado.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Tienes el plan «Vigia» creado, pero Windows está usando «{plan}», que deja bajar el procesador cuando no hace nada. Otro programa o un cambio en Configuración lo pudo cambiar.": [
  "You have the «Vigia» plan, but Windows is using «{plan}», which lets the processor slow down when idle. Another program or a change in Settings may have switched it.",
  "Você tem o plano «Vigia» criado, mas o Windows está usando «{plan}», que deixa o processador reduzir a velocidade quando está ocioso. Outro programa ou uma mudança nas Configurações pode tê-lo trocado.",
  "Tu as le mode « Vigia », mais Windows utilise « {plan} », qui laisse ralentir le processeur quand il ne fait rien. Un autre programme ou un changement dans les Paramètres a pu le remplacer.",
  "Du hast den Plan „Vigia“, aber Windows nutzt „{plan}“, der den Prozessor im Leerlauf heruntertaktet. Ein anderes Programm oder eine Änderung in den Einstellungen hat ihn wohl gewechselt."
 ],
 "Volver al plan de Vigia": [
  "Switch back to the Vigia plan",
  "Voltar ao plano do Vigia",
  "Revenir au mode Vigia",
  "Zurück zum Vigia-Plan"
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
