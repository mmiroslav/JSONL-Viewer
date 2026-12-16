import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const routes = ['/', '/features', '/guides', '/changelog', '/support', '/privacy'];
  const pages = routes.map(route => '<url><loc>' + new URL(route, site) + '</loc></url>');
  return new Response('<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + pages.join('') + '</urlset>',
    {headers: {'Content-Type': 'application/xml'}});
};
