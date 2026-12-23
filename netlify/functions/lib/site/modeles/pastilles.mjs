/** Pastilles posées sur la photo du haut : le point vert va toujours à la première affichée. */
export const pastilles = l => { const p = l.filter(Boolean); return p.length ? `<div class="fs-chp">${p.map((t, i) => `<span class="fs-chip">${i ? '' : '<span class="fs-dt" aria-hidden="true"></span>'}${t}</span>`).join('')}</div>` : ''; };
