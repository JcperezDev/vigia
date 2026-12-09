'use strict';
// Cámara que Windows no ve: tecla según la marca y «Buscar la cámara otra vez». Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-camara.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Buscar la cámara otra vez": [
    "Look for the camera again",
    "Procurar a câmera de novo",
    "Rechercher la caméra à nouveau",
    "Kamera erneut suchen"
  ],
  "Después de descartar todo eso, podría ser el flex o el módulo; requiere revisión técnica.": [
    "If you've ruled all that out, it could be the ribbon cable or the module; it needs a technician.",
    "Depois de descartar tudo isso, pode ser o cabo flat ou o módulo; precisa de uma revisão técnica.",
    "Si vous avez tout écarté, ce pourrait être la nappe ou le module ; il faut une vérification technique.",
    "Wenn du das alles ausgeschlossen hast, könnte es das Flachbandkabel oder das Modul sein; das muss ein Techniker prüfen."
  ],
  "Después pulsa «Buscar la cámara otra vez».": [
    "Then press “Look for the camera again”.",
    "Depois toque em «Procurar a câmera de novo».",
    "Appuyez ensuite sur «Rechercher la caméra à nouveau».",
    "Drücke dann «Kamera erneut suchen»."
  ],
  "En los ASUS suele ser F10 o Fn + F10. Al pulsarla sale «Cámara encendida» en la pantalla.": [
    "On ASUS laptops it's usually F10 or Fn + F10. When you press it, “Camera on” shows up on screen.",
    "Nos ASUS costuma ser F10 ou Fn + F10. Ao pressioná-la, aparece «Câmera ligada» na tela.",
    "Sur les ASUS, c'est souvent F10 ou Fn + F10. Quand vous appuyez, «Caméra activée» s'affiche à l'écran.",
    "Bei ASUS ist es meist F10 oder Fn + F10. Beim Drücken erscheint «Kamera an» auf dem Bildschirm."
  ],
  "En los Lenovo suele ser F8 o Fn + F8. Algunos tienen además un interruptor en el lateral o se enciende en Lenovo Vantage.": [
    "On Lenovo laptops it's usually F8 or Fn + F8. Some also have a switch on the side, or you can turn it on in Lenovo Vantage.",
    "Nos Lenovo costuma ser F8 ou Fn + F8. Alguns também têm um interruptor na lateral ou ela se liga no Lenovo Vantage.",
    "Sur les Lenovo, c'est souvent F8 ou Fn + F8. Certains ont aussi un interrupteur sur le côté, ou on l'active dans Lenovo Vantage.",
    "Bei Lenovo ist es meist F8 oder Fn + F8. Manche haben zusätzlich einen Schalter an der Seite, oder man schaltet sie in Lenovo Vantage ein."
  ],
  "En los MSI suele ser Fn + F6 (en algunos, F4 o F6 sola). También se puede encender desde MSI Center.": [
    "On MSI laptops it's usually Fn + F6 (on some, F4 or F6 alone). You can also turn it on from MSI Center.",
    "Nos MSI costuma ser Fn + F6 (em alguns, F4 ou F6 sozinha). Também dá para ligar pelo MSI Center.",
    "Sur les MSI, c'est souvent Fn + F6 (sur certains, F4 ou F6 seule). On peut aussi l'activer depuis MSI Center.",
    "Bei MSI ist es meist Fn + F6 (bei manchen F4 oder F6 allein). Man kann sie auch im MSI Center einschalten."
  ],
  "Fabricante: {0}": [
    "Manufacturer: {0}",
    "Fabricante: {0}",
    "Fabricant : {0}",
    "Hersteller: {0}"
  ],
  "Lo más común es que esté apagada con la tecla de la cámara: así Windows deja de verla del todo. Si no la usas, no pasa nada.": [
    "Most often it's been turned off with the camera key: that way Windows stops seeing it at all. If you don't use it, that's fine.",
    "O mais comum é que esteja desligada pela tecla da câmera: assim o Windows deixa de vê-la por completo. Se você não a usa, tudo bem.",
    "Le plus souvent, elle a été coupée avec la touche de la caméra : Windows ne la voit alors plus du tout. Si vous ne l'utilisez pas, ce n'est pas grave.",
    "Meist wurde sie mit der Kamerataste ausgeschaltet: Dann sieht Windows sie gar nicht mehr. Wenn du sie nicht nutzt, ist das kein Problem."
  ],
  "Pulsa la tecla con el dibujo de una cámara.": [
    "Press the key with a camera icon on it.",
    "Pressione a tecla com o desenho de uma câmera.",
    "Appuyez sur la touche avec le dessin d'une caméra.",
    "Drücke die Taste mit dem Kamerasymbol."
  ],
  "Si sigue sin verla, revisa en la BIOS si la cámara está deshabilitada. Vigia no toca la BIOS, solo te lo dice.": [
    "If it still doesn't see it, check in the BIOS whether the camera is disabled. Vigia doesn't touch the BIOS, it just tells you.",
    "Se continuar sem vê-la, veja na BIOS se a câmera está desabilitada. O Vigia não mexe na BIOS, só avisa você.",
    "Si elle n'est toujours pas visible, vérifiez dans le BIOS si la caméra est désactivée. Vigia ne touche pas au BIOS, il vous le signale seulement.",
    "Wenn sie weiterhin fehlt, prüfe im BIOS, ob die Kamera deaktiviert ist. Vigia ändert nichts am BIOS, es sagt es dir nur."
  ],
  "Suele ser una de las teclas F, a veces junto con Fn. Algunos portátiles tienen un interruptor en el lateral.": [
    "It's usually one of the F keys, sometimes together with Fn. Some laptops have a switch on the side.",
    "Costuma ser uma das teclas F, às vezes junto com Fn. Alguns notebooks têm um interruptor na lateral.",
    "C'est souvent l'une des touches F, parfois avec Fn. Certains portables ont un interrupteur sur le côté.",
    "Meist ist es eine der F-Tasten, manchmal zusammen mit Fn. Manche Laptops haben einen Schalter an der Seite."
  ],
  "Windows sigue sin ver la cámara.": [
    "Windows still doesn't see the camera.",
    "O Windows continua sem ver a câmera.",
    "Windows ne voit toujours pas la caméra.",
    "Windows sieht die Kamera immer noch nicht."
  ],
  "Windows ya ve la cámara.": [
    "Windows now sees the camera.",
    "O Windows já vê a câmera.",
    "Windows voit maintenant la caméra.",
    "Windows sieht die Kamera jetzt."
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
  for (const [k, v] of Object.entries(T)) d[k] = v[i];
  fs.writeFileSync(f, JSON.stringify(d));   // mismo formato que los demás i18n-add (una línea)
  console.log(lang, Object.keys(T).length);
});
