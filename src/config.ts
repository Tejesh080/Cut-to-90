// Where the app's own server lives. Both values are public by design: the key only identifies the project,
// and every table and function behind it checks who is asking. Secrets never go here.
export const SUPABASE_URL = 'https://yqgvnqeexiytedrwjkzw.supabase.co';
export const SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxZ3ZucWVleGl5dGVkcndqa3p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1Mzc1MDUsImV4cCI6MjExMTExMzUwNX0.kOKDT-U0rGHfhUyn7-50ROAlxT6qVTjk0_mN1sUlEYE';
export const AI_FN = `${SUPABASE_URL}/functions/v1/ai-food`;
