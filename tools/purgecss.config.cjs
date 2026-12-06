// Recorte de Bootstrap (auditoría de velocidad 6-dic). Lo usa tools/quitar_titulo_oculto.py.
// Mira todas las páginas y scripts generados; deja intactas las clases que Bootstrap
// y Quarto agregan al vuelo (menú, buscador, tooltips).
module.exports = {
  content: ['docs/**/*.html', 'docs/*.js', 'docs/site_libs/**/*.js', 'includes/*.html'],
  fontFace: false,
  keyframes: false,
  variables: false,
  safelist: {
    standard: [/^show$/, /^showing$/, /^hiding$/, /^collapsing$/, /^collaps/, /^active$/, /^fade$/, /^disabled$/, /^open$/, /^hidden$/, /^headroom/],
    deep: [/^aa-/, /^navbar/, /^dropdown/, /^tippy/, /^tooltip/],
    greedy: [/data-bs-theme/, /aa-/]
  }
};
