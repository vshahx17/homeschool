import { LogoMark } from "@/components/Logo";

export function Splash({ message }: { message?: string }) {
  return (
    <main className="kid-sky flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center text-pearl">
      <LogoMark className="h-16 w-16 animate-pulse" />
      {message && <p className="max-w-sm text-pearl/80">{message}</p>}
    </main>
  );
}
