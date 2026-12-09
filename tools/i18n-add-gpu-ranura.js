'use strict';
// «Tu PC para jugar»: ranura de la tarjeta gráfica (ancho PCIe) (0.21.20). Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-gpu-ranura.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Juegos: «Tu PC para jugar» revisa también la ranura de la tarjeta gráfica. Si la tarjeta trabaja con menos líneas de las que admite (x8 o x4 en vez de x16), te lo dice y te explica por qué suele pasar: está en otra ranura, un SSD M.2 comparte líneas con ella o no está bien encajada. Solo lee: no cambia nada.": [
    "Games: “Your PC for gaming” now also checks the graphics card slot. If the card is running on fewer lanes than it supports (x8 or x4 instead of x16), it tells you and explains the usual causes: it is in another slot, an M.2 SSD shares lanes with it, or it is not fully seated. It only reads: nothing is changed.",
    "Jogos: «Seu PC para jogar» também verifica o slot da placa de vídeo. Se a placa trabalha com menos pistas do que suporta (x8 ou x4 em vez de x16), ele avisa e explica por que costuma acontecer: está em outro slot, um SSD M.2 compartilha pistas com ela ou não está bem encaixada. Só lê: não muda nada.",
    "Jeux : « Votre PC pour jouer » vérifie aussi l’emplacement de la carte graphique. Si la carte fonctionne avec moins de lignes qu’elle n’en accepte (x8 ou x4 au lieu de x16), il vous le dit et explique les causes habituelles : elle est dans un autre emplacement, un SSD M.2 partage des lignes avec elle ou elle est mal enfoncée. Lecture seule : rien n’est modifié.",
    "Spiele: „Dein PC zum Spielen“ prüft jetzt auch den Steckplatz der Grafikkarte. Läuft die Karte mit weniger Lanes, als sie unterstützt (x8 oder x4 statt x16), wird das angezeigt und erklärt, woran es meist liegt: Sie steckt in einem anderen Steckplatz, eine M.2-SSD teilt sich Lanes mit ihr oder sie sitzt nicht richtig. Es wird nur gelesen: nichts wird geändert."
  ],
  "Ranura de la tarjeta gráfica": [
    "Graphics card slot",
    "Slot da placa de vídeo",
    "Emplacement de la carte graphique",
    "Steckplatz der Grafikkarte"
  ],
  "Tu {0} usa todas las líneas que admite (x{1}).": [
    "Your {0} is using all the lanes it supports (x{1}).",
    "Sua {0} usa todas as pistas que suporta (x{1}).",
    "Votre {0} utilise toutes les lignes qu’elle accepte (x{1}).",
    "Deine {0} nutzt alle Lanes, die sie unterstützt (x{1})."
  ],
  "Tu {0} trabaja a x{1} y admite x{2}: usa la mitad de las líneas. En la mayoría de juegos se nota poco.": [
    "Your {0} is running at x{1} and supports x{2}: it is using half the lanes. In most games the difference is small.",
    "Sua {0} trabalha a x{1} e suporta x{2}: usa metade das pistas. Na maioria dos jogos quase não se nota.",
    "Votre {0} fonctionne en x{1} et accepte x{2} : elle utilise la moitié des lignes. Dans la plupart des jeux, la différence est faible.",
    "Deine {0} läuft mit x{1} und unterstützt x{2}: Sie nutzt die Hälfte der Lanes. In den meisten Spielen merkt man das kaum."
  ],
  "Tu {0} trabaja a x{1} y admite x{2}: le llega una parte pequeña de las líneas y pierdes FPS.": [
    "Your {0} is running at x{1} and supports x{2}: it gets only a small share of the lanes and you lose FPS.",
    "Sua {0} trabalha a x{1} e suporta x{2}: recebe só uma pequena parte das pistas e você perde FPS.",
    "Votre {0} fonctionne en x{1} et accepte x{2} : elle ne reçoit qu’une petite partie des lignes et vous perdez des FPS.",
    "Deine {0} läuft mit x{1} und unterstützt x{2}: Sie bekommt nur einen kleinen Teil der Lanes und du verlierst FPS."
  ],
  "Suele pasar si está en la segunda ranura larga, si un SSD M.2 comparte líneas con la primera (lo dice el manual de la placa) o si va con un cable alargador. Con el PC apagado y desenchufado, pásala a la ranura larga más cercana al procesador.": [
    "This usually happens when it is in the second long slot, when an M.2 SSD shares lanes with the first one (the motherboard manual says so) or when it is on a riser cable. With the PC off and unplugged, move it to the long slot closest to the processor.",
    "Costuma acontecer se ela está no segundo slot longo, se um SSD M.2 compartilha pistas com o primeiro (o manual da placa-mãe diz) ou se usa um cabo extensor. Com o PC desligado e fora da tomada, passe-a para o slot longo mais próximo do processador.",
    "Cela arrive souvent si elle est dans le deuxième emplacement long, si un SSD M.2 partage des lignes avec le premier (le manuel de la carte mère l’indique) ou si elle est sur un câble riser. PC éteint et débranché, mettez-la dans l’emplacement long le plus proche du processeur.",
    "Das passiert meist, wenn sie im zweiten langen Steckplatz steckt, wenn sich eine M.2-SSD Lanes mit dem ersten teilt (steht im Handbuch des Mainboards) oder wenn sie an einem Riser-Kabel hängt. PC ausschalten und vom Strom trennen, dann die Karte in den langen Steckplatz direkt beim Prozessor setzen."
  ],
  "Apaga el PC y desenchúfalo, saca la tarjeta y encájala hasta que haga clic en la ranura larga más cercana al procesador. Si sigue igual, mira en el manual de la placa si un SSD M.2 u otra tarjeta comparte líneas con esa ranura.": [
    "Turn the PC off and unplug it, take the card out and seat it until it clicks in the long slot closest to the processor. If nothing changes, check the motherboard manual to see whether an M.2 SSD or another card shares lanes with that slot.",
    "Desligue o PC e tire-o da tomada, retire a placa e encaixe-a até fazer clique no slot longo mais próximo do processador. Se continuar igual, veja no manual da placa-mãe se um SSD M.2 ou outra placa compartilha pistas com esse slot.",
    "Éteignez le PC et débranchez-le, retirez la carte et enfoncez-la jusqu’au clic dans l’emplacement long le plus proche du processeur. Si rien ne change, vérifiez dans le manuel de la carte mère si un SSD M.2 ou une autre carte partage des lignes avec cet emplacement.",
    "PC ausschalten und vom Strom trennen, die Karte herausnehmen und im langen Steckplatz direkt beim Prozessor einsetzen, bis sie einrastet. Bleibt es gleich, im Handbuch des Mainboards nachsehen, ob sich eine M.2-SSD oder eine andere Karte Lanes mit diesem Steckplatz teilt."
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
