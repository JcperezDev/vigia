// Novedades y sugerencia del modo de energía en laptops (0.21.7) en en/pt/fr/de. Uso: node tools/i18n-add-0217.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Tu laptop está en máxima eficiencia energética": [
    "Your laptop is set to best power efficiency",
    "Seu laptop está em máxima eficiência energética",
    "Votre portable est en efficacité énergétique maximale",
    "Dein Laptop steht auf maximale Energieeffizienz"
  ],
  "Aunque esté enchufada, Windows baja la velocidad del procesador para gastar lo mínimo.": [
    "Even when plugged in, Windows slows the processor down to use as little power as possible.",
    "Mesmo ligado na tomada, o Windows reduz a velocidade do processador para gastar o mínimo.",
    "Même branché, Windows réduit la vitesse du processeur pour consommer le moins possible.",
    "Auch am Netzteil drosselt Windows den Prozessor, um möglichst wenig Strom zu verbrauchen."
  ],
  "Eso se nota al jugar.": [
    "You notice it when gaming.",
    "Isso se nota ao jogar.",
    "Ça se sent en jeu.",
    "Das merkt man beim Spielen."
  ],
  "Abre Configuración › Sistema › Energía y batería › Modo de energía y elige otro con el cargador puesto.": [
    "Open Settings › System › Power & battery › Power mode and pick another one while plugged in.",
    "Abra Configurações › Sistema › Energia e bateria › Modo de energia e escolha outro com o carregador ligado.",
    "Ouvrez Paramètres › Système › Alimentation et batterie › Mode d'alimentation et choisissez-en un autre sur secteur.",
    "Öffne Einstellungen › System › Netzbetrieb und Akku › Energiemodus und wähle am Netzteil einen anderen."
  ],
  "Modo de energía enchufada: máxima eficiencia": [
    "Power mode when plugged in: best power efficiency",
    "Modo de energia na tomada: máxima eficiência",
    "Mode d'alimentation sur secteur : efficacité maximale",
    "Energiemodus am Netzteil: maximale Effizienz"
  ],
  "Tu laptop está en modo de energía equilibrado": [
    "Your laptop is on the balanced power mode",
    "Seu laptop está no modo de energia equilibrado",
    "Votre portable est en mode d'alimentation équilibré",
    "Dein Laptop steht auf dem ausbalancierten Energiemodus"
  ],
  "Enchufada, el modo de más rendimiento deja que el procesador suba antes y aguante más tiempo a tope.": [
    "Plugged in, the best performance mode lets the processor speed up sooner and stay at full speed longer.",
    "Na tomada, o modo de melhor desempenho deixa o processador acelerar antes e ficar mais tempo no máximo.",
    "Sur secteur, le mode le plus performant laisse le processeur accélérer plus tôt et rester plus longtemps à fond.",
    "Am Netzteil lässt der Modus mit der höchsten Leistung den Prozessor früher hochtakten und länger auf vollem Tempo bleiben."
  ],
  "Para jugar, abre Configuración › Sistema › Energía y batería › Modo de energía y elige el de más rendimiento.": [
    "For gaming, open Settings › System › Power & battery › Power mode and pick the best performance one.",
    "Para jogar, abra Configurações › Sistema › Energia e bateria › Modo de energia e escolha o de melhor desempenho.",
    "Pour jouer, ouvrez Paramètres › Système › Alimentation et batterie › Mode d'alimentation et choisissez le plus performant.",
    "Zum Spielen öffne Einstellungen › System › Netzbetrieb und Akku › Energiemodus und wähle den mit der höchsten Leistung."
  ],
  "La laptop se calentará y hará más ruido.": [
    "The laptop will run hotter and louder.",
    "O laptop vai esquentar e fazer mais barulho.",
    "Le portable chauffera et fera plus de bruit.",
    "Der Laptop wird wärmer und lauter."
  ],
  "Modo de energía enchufada: equilibrado": [
    "Power mode when plugged in: balanced",
    "Modo de energia na tomada: equilibrado",
    "Mode d'alimentation sur secteur : équilibré",
    "Energiemodus am Netzteil: ausbalanciert"
  ],
  "Avisos más tranquilos y laptops": [
    "Calmer notices and laptops",
    "Avisos mais tranquilos e laptops",
    "Avis plus discrets et portables",
    "Ruhigere Hinweise und Laptops"
  ],
  "Novedades ya no se abre sola al pulsar «Buscar actualizaciones»: la versión nueva sale en Configuración y el botón Novedades la marca.": [
    "What's new no longer opens by itself when you press “Check for updates”: the new version shows in Settings and the What's new button marks it.",
    "As novidades não abrem mais sozinhas ao clicar em «Procurar atualizações»: a versão nova aparece em Configurações e o botão Novidades a marca.",
    "Les nouveautés ne s'ouvrent plus toutes seules quand vous appuyez sur « Rechercher des mises à jour » : la nouvelle version apparaît dans Paramètres et le bouton Nouveautés la signale.",
    "Neuigkeiten öffnen sich nicht mehr von selbst, wenn du „Nach Updates suchen“ drückst: Die neue Version erscheint in den Einstellungen und die Schaltfläche Neuigkeiten markiert sie."
  ],
  "Sugerencias: en laptops enchufadas avisa si Windows está en el modo de energía de máxima eficiencia o en equilibrado, y dice dónde cambiarlo. Solo lee; no cambia nada.": [
    "Suggestions: on plugged-in laptops it tells you if Windows is on the best power efficiency or balanced power mode, and where to change it. It only reads; it changes nothing.",
    "Sugestões: em laptops na tomada avisa se o Windows está no modo de energia de máxima eficiência ou equilibrado, e diz onde mudar. Só lê; não muda nada.",
    "Suggestions : sur les portables branchés, signale si Windows est en mode d'alimentation efficacité maximale ou équilibré, et indique où le changer. Lecture seule ; rien n'est modifié.",
    "Vorschläge: Bei Laptops am Netzteil weist es darauf hin, wenn Windows im Energiemodus maximale Effizienz oder ausbalanciert läuft, und sagt, wo man das ändert. Liest nur; ändert nichts."
  ]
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
