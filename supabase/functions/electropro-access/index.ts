import { handleAccess } from './handler.mjs';

const url = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const origin = Deno.env.get('ELECTROPRO_ORIGIN') ?? 'https://yehonatanlevi636.github.io';

if (!url || !serviceKey || !origin) throw new Error('ElectroPro deployment configuration is incomplete');

Deno.serve(request => handleAccess(request, { url, serviceKey, origin }));
