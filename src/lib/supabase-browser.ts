'use client';

import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'https://gsogrvpstliezlurjsvf.supabase.co';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
  if (!anonKey) {
    return null;
  }
  return createBrowserClient(url, anonKey);
}
