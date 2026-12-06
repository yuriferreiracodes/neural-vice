/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Default game language, set from GAME_LANGUAGE in the project's .env (see docker-compose.yml). */
  readonly VITE_GAME_LANGUAGE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
