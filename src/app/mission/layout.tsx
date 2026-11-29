import { MissionShell } from "@/components/parent/MissionShell";

export default function MissionLayout({ children }: { children: React.ReactNode }) {
  return <MissionShell>{children}</MissionShell>;
}
