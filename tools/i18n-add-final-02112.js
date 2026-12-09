'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  '{0} {1} de {2} revisados.{3}': ['{0} {1} of {2} checked.{3}', '{0} {1} de {2} revisados.{3}', '{0} {1} sur {2} vérifiés.{3}', '{0} {1} von {2} geprüft.{3}'],
  'Abrir Copias': ['Open Backups', 'Abrir Cópias', 'Ouvrir les sauvegardes', 'Sicherungen öffnen'],
  'Aplicar lote seguro': ['Apply safe batch', 'Aplicar lote seguro', 'Appliquer le lot sûr', 'Sichere Auswahl anwenden'],
  'Contador de transmisión (CRC)': ['Transmission counter (CRC)', 'Contador de transmissão (CRC)', 'Compteur de transmission (CRC)', 'Übertragungszähler (CRC)'],
  'Contador histórico CRC del disco {0}': ['Historical CRC counter for drive {0}', 'Contador histórico CRC do disco {0}', 'Compteur CRC historique du disque {0}', 'Historischer CRC-Zähler für Laufwerk {0}'],
  'Contador histórico de transmisión SATA. No demuestra daño, desgaste ni una causa por sí solo.': [
    'Historical SATA transmission counter. Alone, it does not prove damage, wear or a cause.',
    'Contador histórico de transmissão SATA. Isoladamente, não demonstra dano, desgaste nem uma causa.',
    'Compteur historique de transmission SATA. Seul, il ne prouve ni dommage, ni usure, ni cause.',
    'Historischer SATA-Übertragungszähler. Allein belegt er weder Schaden noch Verschleiß oder eine Ursache.'],
  'En lote': ['In batch', 'No lote', 'Dans le lot', 'In der Auswahl'],
  'Es un contador histórico de transmisión; por sí solo no demuestra daño ni desgaste del disco.': [
    'This is a historical transmission counter; alone, it does not prove drive damage or wear.',
    'É um contador histórico de transmissão; isoladamente, não demonstra dano nem desgaste do disco.',
    'Il s’agit d’un compteur historique de transmission ; seul, il ne prouve ni dommage ni usure du disque.',
    'Dies ist ein historischer Übertragungszähler; allein belegt er weder Laufwerksschäden noch Verschleiß.'],
  'Esperando respuesta de Vigia…': ['Waiting for Vigia to respond…', 'Aguardando resposta do Vigia…', 'En attente de la réponse de Vigia…', 'Auf Antwort von Vigia warten…'],
  'Este ajuste requiere una decisión individual; no entra en el lote seguro.': [
    'This setting requires an individual decision and is excluded from the safe batch.',
    'Este ajuste requer uma decisão individual; não entra no lote seguro.',
    'Ce réglage nécessite une décision individuelle et est exclu du lot sûr.',
    'Diese Einstellung erfordert eine einzelne Entscheidung und gehört nicht zur sicheren Auswahl.'],
  'Seleccionar para lote': ['Select for batch', 'Selecionar para o lote', 'Sélectionner pour le lot', 'Für Auswahl markieren'],
  'Si hay nuevos errores confirmados, revisa la conexión con ayuda técnica.': [
    'If new errors are confirmed, have the connection checked by a technician.',
    'Se houver novos erros confirmados, revise a conexão com ajuda técnica.',
    'Si de nouvelles erreurs sont confirmées, faites vérifier la connexion par un technicien.',
    'Wenn neue Fehler bestätigt sind, lasse die Verbindung fachkundig prüfen.'],
  'Sin respaldo de Vigia. Abre Copias para revisar tus opciones.': [
    'No Vigia backup. Open Backups to review your options.',
    'Sem cópia do Vigia. Abra Cópias para revisar suas opções.',
    'Aucune sauvegarde Vigia. Ouvrez les sauvegardes pour consulter vos options.',
    'Keine Vigia-Sicherung. Öffne Sicherungen, um deine Möglichkeiten zu prüfen.'],
  'Sin respaldo verificable del valor original. Abre Copias de seguridad.': [
    'No verifiable backup of the original value. Open Backups.',
    'Sem cópia verificável do valor original. Abra Cópias de segurança.',
    'Aucune sauvegarde vérifiable de la valeur initiale. Ouvrez les sauvegardes.',
    'Keine überprüfbare Sicherung des ursprünglichen Werts. Öffne Sicherungen.'],
  'Sin respaldo verificable del valor original. Vigia conserva el estado leído.': [
    'No verifiable backup of the original value. Vigia keeps the state it read.',
    'Sem cópia verificável do valor original. O Vigia mantém o estado lido.',
    'Aucune sauvegarde vérifiable de la valeur initiale. Vigia conserve l’état lu.',
    'Keine überprüfbare Sicherung des ursprünglichen Werts. Vigia behält den gelesenen Zustand bei.'],
  'Sin un historial comparable no se puede saber si aumentó ni atribuir una causa.': [
    'Without comparable history, an increase or a cause cannot be established.',
    'Sem um histórico comparável, não é possível saber se aumentou nem atribuir uma causa.',
    'Sans historique comparable, il est impossible de confirmer une hausse ou d’attribuer une cause.',
    'Ohne vergleichbaren Verlauf lässt sich weder ein Anstieg feststellen noch eine Ursache zuordnen.'],
  'Discos, Ajustes reversibles y sugerencias prudentes': ['Drives, reversible settings and cautious suggestions', 'Discos, ajustes reversíveis e sugestões prudentes', 'Disques, réglages réversibles et suggestions prudentes', 'Laufwerke, umkehrbare Einstellungen und vorsichtige Vorschläge'],
  'Sugerencias retira la recomendación persistente de DNS y no penaliza el contador histórico CRC; Red conserva sus mediciones.': [
    'Suggestions removes the persistent DNS recommendation and does not penalize historical CRC counts; Network keeps its measurements.',
    'Sugestões remove a recomendação persistente de DNS e não penaliza o contador histórico CRC; Rede mantém suas medições.',
    'Suggestions retire la recommandation DNS persistante et ne pénalise pas le compteur CRC historique ; Réseau conserve ses mesures.',
    'Vorschläge entfernt die dauerhafte DNS-Empfehlung und wertet historische CRC-Zähler nicht ab; Netzwerk behält seine Messungen.'],
  'Ajustes: casillas interactivas, selección de lote separada, personalización individual y progreso real del motor. Deshacer requiere respaldo verificable.': [
    'Settings: interactive checkboxes, separate batch selection, individual customization and actual engine progress. Undo requires a verifiable backup.',
    'Ajustes: caixas interativas, seleção de lote separada, personalização individual e progresso real do motor. Desfazer exige cópia verificável.',
    'Réglages : cases interactives, sélection de lot séparée, personnalisation individuelle et progression réelle du moteur. Annuler nécessite une sauvegarde vérifiable.',
    'Einstellungen: interaktive Kontrollkästchen, getrennte Auswahl, einzelne Anpassungen und tatsächlicher Fortschritt. Rückgängig erfordert eine überprüfbare Sicherung.'],
  'Centrar Inicio y las aplicaciones en Windows 11 guarda la alineación anterior para Deshacer y pide confirmar.': [
    'Centering Start and apps in Windows 11 saves the previous alignment for Undo and asks for confirmation.',
    'Centralizar Iniciar e aplicativos no Windows 11 salva o alinhamento anterior para Desfazer e pede confirmação.',
    'Centrer Démarrer et les applications dans Windows 11 conserve l’alignement précédent pour Annuler et demande confirmation.',
    'Das Zentrieren von Start und Apps in Windows 11 speichert die vorherige Ausrichtung und erfordert eine Bestätigung.'],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  for (const [es, translations] of Object.entries(T)) { if (translations.length !== 4) throw Error(es); data[es] = translations[i]; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, Object.keys(T).length);
});
