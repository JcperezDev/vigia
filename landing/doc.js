// Vigia · páginas de privacidad y aviso legal: muestra el idioma elegido en la portada o el del navegador,
// y traduce el pie (los mismos textos que la portada, en una tabla aparte porque estas páginas no cargan main.js).
(() => {
  'use strict';
  const LANGS = ['es', 'en', 'pt', 'fr', 'de'];
  const F = {
    es: { fTag: 'Optimiza tu PC de verdad. Nada a\u00a0tus\u00a0espaldas.', fLic: 'Licencia GPL-3.0', fOpen: ', con el código a la vista',
      fcProd: 'Programa', fInst: 'Instalar', fLast: 'Última versión', fRel: 'Todas las versiones', fWhat: 'Qué cambia en tu PC',
      fcLearn: 'Saber más', fSafe: '¿Es seguro?', fBack: 'Copias de seguridad', fPriv: 'Privacidad', fLegal: 'Aviso legal',
      fcComm: 'Gente', fBug: 'Contar un fallo', fIdea: 'Pedir algo', fDon: 'Apoyar el proyecto' },
    en: { fTag: 'Really optimize your PC. Nothing behind your back.', fLic: 'GPL-3.0 license', fOpen: ', with the code in plain sight',
      fcProd: 'Program', fInst: 'Install', fLast: 'Latest version', fRel: 'All versions', fWhat: 'What it changes on your PC',
      fcLearn: 'Learn more', fSafe: 'Is it safe?', fBack: 'Backups', fPriv: 'Privacy', fLegal: 'Legal notice',
      fcComm: 'People', fBug: 'Report a bug', fIdea: 'Ask for something', fDon: 'Support the project' },
    pt: { fTag: 'Otimize o seu PC de verdade. Nada pelas suas costas.', fLic: 'Licença GPL-3.0', fOpen: ', com o código à vista',
      fcProd: 'Programa', fInst: 'Instalar', fLast: 'Última versão', fRel: 'Todas as versões', fWhat: 'O que muda no seu PC',
      fcLearn: 'Saber mais', fSafe: 'É seguro?', fBack: 'Cópias de segurança', fPriv: 'Privacidade', fLegal: 'Aviso legal',
      fcComm: 'Gente', fBug: 'Contar um erro', fIdea: 'Pedir algo', fDon: 'Apoiar o projeto' },
    fr: { fTag: 'Optimisez vraiment votre PC. Rien dans votre dos.', fLic: 'Licence GPL-3.0', fOpen: ', avec le code à la vue de tous',
      fcProd: 'Programme', fInst: 'Installer', fLast: 'Dernière version', fRel: 'Toutes les versions', fWhat: 'Ce qu’il change sur votre PC',
      fcLearn: 'En savoir plus', fSafe: 'Est-ce sûr ?', fBack: 'Sauvegardes', fPriv: 'Confidentialité', fLegal: 'Mentions légales',
      fcComm: 'Les gens', fBug: 'Signaler un bug', fIdea: 'Demander quelque chose', fDon: 'Soutenir le projet' },
    de: { fTag: 'Optimiere deinen PC wirklich. Nichts hinter deinem Rücken.', fLic: 'GPL-3.0-Lizenz', fOpen: ', mit offenem Quellcode',
      fcProd: 'Programm', fInst: 'Installieren', fLast: 'Neueste Version', fRel: 'Alle Versionen', fWhat: 'Was es an deinem PC ändert',
      fcLearn: 'Mehr erfahren', fSafe: 'Ist es sicher?', fBack: 'Sicherungen', fPriv: 'Datenschutz', fLegal: 'Rechtliches',
      fcComm: 'Leute', fBug: 'Fehler melden', fIdea: 'Etwas wünschen', fDon: 'Projekt unterstützen' },
  };
  function pick() {
    try { const s = localStorage.getItem('vigia-lang'); if (LANGS.includes(s)) return s; } catch { /* modo privado */ }
    for (const l of navigator.languages || [navigator.language || 'es']) {
      const p = String(l).slice(0, 2).toLowerCase();
      if (LANGS.includes(p)) return p;
    }
    return 'en';
  }
  const sel = document.getElementById('lang');
  function show(lang) {
    document.documentElement.lang = lang;
    document.querySelectorAll('article.doc').forEach((a) => {
      a.hidden = a.lang !== lang;
      if (!a.hidden) document.title = a.dataset.title;
    });
    const t = F[lang] || F.es;
    document.querySelectorAll('footer [data-f]').forEach((e) => { const v = t[e.dataset.f]; if (v) e.textContent = v; });
    sel.value = lang;
  }
  sel.addEventListener('change', () => {
    try { localStorage.setItem('vigia-lang', sel.value); } catch { /* sin almacenamiento */ }
    show(sel.value);
  });
  show(pick());
})();
