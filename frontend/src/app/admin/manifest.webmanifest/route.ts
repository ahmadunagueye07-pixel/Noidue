// GET /admin/manifest.webmanifest — pour poser l'administration sur l'écran
// d'accueil : sur iPhone, c'est la condition pour recevoir les notifications.
export const runtime = 'nodejs';

const icon = (size: number) => ({
  src: `/noidue/icon-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
});

export function GET(): Response {
  const manifest = {
    id: '/admin',
    name: 'Noidue · Administration',
    short_name: 'Noidue admin',
    start_url: '/admin',
    scope: '/admin',
    display: 'standalone',
    background_color: '#FDF7EE',
    theme_color: '#FDF7EE',
    icons: [icon(192), icon(512)],
  };
  return Response.json(manifest, { headers: { 'content-type': 'application/manifest+json' } });
}
