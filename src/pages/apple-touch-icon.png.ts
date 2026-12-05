import type { APIRoute } from 'astro';
import { faviconPng } from '../lib/icons';

export const GET: APIRoute = async () =>
  new Response(await faviconPng(180), { headers: { 'Content-Type': 'image/png' } });
