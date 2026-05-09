export type Bindings = {
// DB: D1Database // Removed as we use MongoDB
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  GEMINI_API_KEY?: string
  GROQ_API_KEY?: string
  NVIDIA_API_KEY?: string
  OPENROUTER_API_KEY?: string
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  MONGO_URI?: string
  MONGO_DATA_API_URL?: string
  MONGO_DATA_API_KEY?: string
  MONGO_DB?: string
  AI_PROVIDER_ORDER?: string
  CLOUDINARY_URL?: string
  CLOUDINARY_API_KEY?: string
  CLOUDINARY_API_SECRET?: string
  CLOUDINARY_CLOUD_NAME?: string
  NEWS_API_KEY?: string
  UPSTASH_REDIS_REST_URL?: string
  UPSTASH_REDIS_REST_TOKEN?: string
}

export type AuthUser = { id: string; username: string; display_name: string }

export type Variables = {
  userId?: string
  user?: AuthUser
}
