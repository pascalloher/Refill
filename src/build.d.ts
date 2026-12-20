interface BuildInfo { version: string; channel: string; commit: string; commitTime: string | null; dirty: boolean; buildTime: string; }
declare const __BUILD__: BuildInfo;
