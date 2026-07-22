import { getCurrentProfile } from "@/lib/auth";
import { SettingsNav } from "@/components/layout/settings-nav";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getCurrentProfile();
  return (
    <div>
      <SettingsNav role={profile.role} />
      {children}
    </div>
  );
}
