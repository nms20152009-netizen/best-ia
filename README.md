# BEST-IA — Periodismo en Tiempo Real 24/7 (Acapulco · Guerrero · México)

Plataforma informativa en tiempo real para **Acapulco, Guerrero y México**, operada 100% en la nube (**Vercel Serverless + GitHub Actions 24/7**), con mapa 3D WebGL interactivo, verificación criptográfica **Ed25519 + SHA-256**, escudo Zero-Trust **Aegis-IA**, verificación multi-fuente **TruthShield™** y ambientación automática por festividades mexicanas.

## Arquitectura 100% Cloud 24/7

- **Frontend Espacial (`public/`)**: Portada editorial estilo newsroom de 3 columnas, radar 3D WebGL (`Three.js` auto-hospedado en `/vendor/`), filtro por cobertura (`Acapulco`, `Guerrero`, `México`) y 6 secciones editoriales, tarjetas limpias sin imágenes falsas, modo móvil responsivo y tema estacional automático.
- **API Serverless (`api/index.js`, `vercel.json`)**: Funciones Node.js en Vercel con caché Edge de 20 minutos (`s-maxage=1200, stale-while-revalidate=300`) y almacenamiento efímero seguro en `/tmp/best-ia/`.
- **Motor Editorial & Festividades (`server/agents/`)**: 15 agentes autónomos en la nube (invisibles en la UI pública) con frescura estricta (`<=72h`), cero duplicación global y detección automática de festividades mexicanas en `/api/theme`.
- **Automatización 24/7 en GitHub Cloud (`.github/workflows/`)**:
  - `cloud-agents-24-7.yml`: Ejecuta cada 20 minutos (`*/20 * * * *`) el barrido en vivo en Vercel, verifica frescura (`0` notas >72h) y el tema estacional activo sin requerir PC encendida.
  - `deploy-vercel-cloud.yml`: Valida, compila y despliega automáticamente en cada `push` a `main`.
- **Seguridad Zero-Trust (`server/security/aegis.js`)**: Cabeceras CSP estrictas, WAF Anti-SQLi/XSS/Prompt-Injection, protección SSRF con validación DNS, trampas honeypot y firma Ed25519 por artículo.

## Comandos Locales

```bash
npm install
npm run build
npm start
```

## Producción

- **URL en vivo**: `https://best-ia-ten.vercel.app`
