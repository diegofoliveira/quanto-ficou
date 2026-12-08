// Tipa o process.env injetado pelo Metro (variáveis EXPO_PUBLIC_* chegam ao bundle).
declare const process: { env: Record<string, string | undefined> };
