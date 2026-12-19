import { InjectionToken } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

export const SUPABASE_CLIENT = new InjectionToken<Promise<SupabaseClient<Database>>>(
  'SUPABASE_CLIENT',
);
