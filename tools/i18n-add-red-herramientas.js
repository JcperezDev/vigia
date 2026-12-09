// Textos de «Vaciar DNS» y «Renovar IP» en Red y novedades de 0.21.3. Uso: node tools/i18n-add-red-herramientas.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Vaciar DNS": [
  "Flush DNS",
  "Limpar DNS",
  "Vider le DNS",
  "DNS leeren"
 ],
 "Vaciando…": [
  "Flushing…",
  "Limpando…",
  "Vidage…",
  "Wird geleert…"
 ],
 "Renovar IP": [
  "Renew IP",
  "Renovar IP",
  "Renouveler l’IP",
  "IP erneuern"
 ],
 "Renovando…": [
  "Renewing…",
  "Renovando…",
  "Renouvellement…",
  "Wird erneuert…"
 ],
 "¿Seguro? Renovar": [
  "Sure? Renew",
  "Tem certeza? Renovar",
  "Sûr ? Renouveler",
  "Sicher? Erneuern"
 ],
 "Windows olvida las direcciones que tenía guardadas y las vuelve a buscar. Sirve si una web o un juego no carga después de cambiar el DNS. No toca nada más.": [
  "Windows forgets the addresses it had saved and looks them up again. Useful if a site or game won’t load after changing DNS. Nothing else is touched.",
  "O Windows esquece os endereços que tinha guardados e procura de novo. Útil se um site ou jogo não carrega depois de trocar o DNS. Não mexe em mais nada.",
  "Windows oublie les adresses qu’il avait gardées et les cherche à nouveau. Utile si un site ou un jeu ne charge pas après un changement de DNS. Rien d’autre n’est touché.",
  "Windows vergisst die gespeicherten Adressen und sucht sie neu. Hilft, wenn eine Seite oder ein Spiel nach dem DNS-Wechsel nicht lädt. Sonst wird nichts geändert."
 ],
 "Pide al router que confirme tu dirección. Normalmente no corta la conexión. Pide permiso de administrador.": [
  "Asks the router to confirm your address. Usually doesn’t drop the connection. Needs administrator permission.",
  "Pede ao roteador que confirme seu endereço. Normalmente não derruba a conexão. Pede permissão de administrador.",
  "Demande au routeur de confirmer ton adresse. En général, la connexion ne coupe pas. Demande l’autorisation administrateur.",
  "Bittet den Router, deine Adresse zu bestätigen. Die Verbindung bricht normalerweise nicht ab. Braucht Administratorrechte."
 ],
 "Listo: Windows olvidó las direcciones que tenía guardadas y las vuelve a buscar la próxima vez.": [
  "Done: Windows forgot the addresses it had saved and will look them up again next time.",
  "Pronto: o Windows esqueceu os endereços guardados e vai procurá-los de novo na próxima vez.",
  "C’est fait : Windows a oublié les adresses gardées et les cherchera à nouveau la prochaine fois.",
  "Fertig: Windows hat die gespeicherten Adressen vergessen und sucht sie beim nächsten Mal neu."
 ],
 "Windows no dejó vaciar la caché de DNS.": [
  "Windows didn’t allow flushing the DNS cache.",
  "O Windows não deixou limpar o cache de DNS.",
  "Windows n’a pas permis de vider le cache DNS.",
  "Windows hat das Leeren des DNS-Caches nicht erlaubt."
 ],
 "Tu dirección está puesta a mano; no la da el router, así que no hay nada que renovar.": [
  "Your address is set by hand; the router doesn’t hand it out, so there’s nothing to renew.",
  "Seu endereço foi definido à mão; não vem do roteador, então não há nada para renovar.",
  "Ton adresse est réglée à la main ; ce n’est pas le routeur qui la donne, donc rien à renouveler.",
  "Deine Adresse ist von Hand eingestellt; sie kommt nicht vom Router, also gibt es nichts zu erneuern."
 ],
 "Windows no dio la lista de conexiones.": [
  "Windows didn’t return the list of connections.",
  "O Windows não deu a lista de conexões.",
  "Windows n’a pas donné la liste des connexions.",
  "Windows hat die Liste der Verbindungen nicht geliefert."
 ],
 "Windows no encontró tu conexión para renovarla.": [
  "Windows couldn’t find your connection to renew it.",
  "O Windows não encontrou sua conexão para renová-la.",
  "Windows n’a pas trouvé ta connexion pour la renouveler.",
  "Windows hat deine Verbindung zum Erneuern nicht gefunden."
 ],
 "El router no contestó a tiempo. Tu conexión sigue como estaba.": [
  "The router didn’t answer in time. Your connection is as it was.",
  "O roteador não respondeu a tempo. Sua conexão continua como estava.",
  "Le routeur n’a pas répondu à temps. Ta connexion reste comme avant.",
  "Der Router hat nicht rechtzeitig geantwortet. Deine Verbindung bleibt, wie sie war."
 ],
 "El router no renovó la dirección (código {0}). Tu conexión sigue como estaba.": [
  "The router didn’t renew the address (code {0}). Your connection is as it was.",
  "O roteador não renovou o endereço (código {0}). Sua conexão continua como estava.",
  "Le routeur n’a pas renouvelé l’adresse (code {0}). Ta connexion reste comme avant.",
  "Der Router hat die Adresse nicht erneuert (Code {0}). Deine Verbindung bleibt, wie sie war."
 ],
 "Listo: el router confirmó tu dirección ({0}).": [
  "Done: the router confirmed your address ({0}).",
  "Pronto: o roteador confirmou seu endereço ({0}).",
  "C’est fait : le routeur a confirmé ton adresse ({0}).",
  "Fertig: Der Router hat deine Adresse bestätigt ({0})."
 ],
 "Listo: el router te dio otra dirección ({0} → {1}).": [
  "Done: the router gave you a new address ({0} → {1}).",
  "Pronto: o roteador te deu outro endereço ({0} → {1}).",
  "C’est fait : le routeur t’a donné une autre adresse ({0} → {1}).",
  "Fertig: Der Router hat dir eine neue Adresse gegeben ({0} → {1})."
 ],
 "Red, más tranquila: arriba una sola tarjeta con si hay conexión, qué DNS usas y cuál contesta más rápido, y aparte tu ping a internet, medido de verdad. El tiempo del DNS ya no se presenta como si fuera tu ping.": [
  "Network, calmer: one card on top with whether you’re online, which DNS you use and which answers fastest, plus your real, measured ping to the internet. DNS time is no longer shown as if it were your ping.",
  "Rede, mais tranquila: em cima, um só cartão com se há conexão, qual DNS você usa e qual responde mais rápido, e à parte o seu ping para a internet, medido de verdade. O tempo do DNS não aparece mais como se fosse o seu ping.",
  "Réseau, plus calme : en haut, une seule carte indique si tu es connecté, quel DNS tu utilises et lequel répond le plus vite, avec à part ton ping vers internet, mesuré pour de vrai. Le temps du DNS n’est plus présenté comme ton ping.",
  "Netzwerk, ruhiger: oben eine einzige Karte, ob du online bist, welchen DNS du nutzt und welcher am schnellsten antwortet, dazu getrennt dein echt gemessener Ping ins Internet. Die DNS-Zeit wird nicht mehr als dein Ping dargestellt."
 ],
 "Red: «Vaciar DNS» (como ipconfig /flushdns, sin permisos) y «Renovar IP» (pide al router que confirme tu dirección; pide permiso y confirmar). «Volver a automático» si el DNS está puesto a mano.": [
  "Network: «Flush DNS» (like ipconfig /flushdns, no permissions) and «Renew IP» (asks the router to confirm your address; needs permission and a confirmation). «Back to automatic» if your DNS is set by hand.",
  "Rede: «Limpar DNS» (como ipconfig /flushdns, sem permissões) e «Renovar IP» (pede ao roteador que confirme seu endereço; pede permissão e confirmação). «Voltar ao automático» se o DNS estiver definido à mão.",
  "Réseau : «Vider le DNS» (comme ipconfig /flushdns, sans autorisation) et «Renouveler l’IP» (demande au routeur de confirmer ton adresse ; demande l’autorisation et une confirmation). «Revenir en automatique» si le DNS est réglé à la main.",
  "Netzwerk: «DNS leeren» (wie ipconfig /flushdns, ohne Rechte) und «IP erneuern» (bittet den Router, deine Adresse zu bestätigen; braucht Rechte und eine Bestätigung). «Zurück auf automatisch», wenn der DNS von Hand eingestellt ist."
 ],
 "La animación de entrada sale siempre, también al volver a abrir Vigia desde minimizada o desde la bandeja. Un clic la salta.": [
  "The intro animation always plays, also when you reopen Vigia from minimized or from the tray. One click skips it.",
  "A animação de entrada sempre aparece, também ao reabrir o Vigia minimizado ou pela bandeja. Um clique pula.",
  "L’animation d’ouverture s’affiche toujours, aussi quand tu rouvres Vigia depuis la barre des tâches réduite ou la zone de notification. Un clic la passe.",
  "Die Startanimation läuft immer, auch wenn du Vigia aus dem minimierten Zustand oder aus dem Infobereich wieder öffnest. Ein Klick überspringt sie."
 ],
 "«Protecciones» pasa a Ajustes como «Lo que no se toca». Analizar tapa la sección con «Analizando…» y, tras aplicar un cambio, Vigia vuelve a leerla para que veas lo que quedó.": [
  "«Protections» moves to Tweaks as «What stays untouched». Scanning covers the section with «Analyzing…», and after you apply a change Vigia reads it again so you see what stuck.",
  "«Proteções» passa para Ajustes como «O que não se mexe». Analisar cobre a seção com «Analisando…» e, depois de aplicar uma mudança, o Vigia lê de novo para você ver o que ficou.",
  "«Protections» passe dans Réglages sous «Ce qui n'est pas touché». L’analyse couvre la section avec «Analyse…» et, après un changement, Vigia la relit pour que tu voies ce qui est resté.",
  "«Schutz» wandert zu den Tweaks als «Was unberührt bleibt». Beim Analysieren zeigt der Bereich «Analysiere…», und nach einer Änderung liest Vigia ihn neu, damit du siehst, was geblieben ist."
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
