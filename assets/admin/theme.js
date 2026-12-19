// Thème de l'admin choisi sur cet appareil, appliqué avant l'affichage (pas de flash sombre → clair).
try { if (localStorage.getItem('mk-admin-theme') === 'clair') document.documentElement.dataset.adTheme = 'clair'; } catch (e) { /* stockage bloqué : thème sombre */ }
