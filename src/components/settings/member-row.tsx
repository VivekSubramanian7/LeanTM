"use client";

import { setMemberActive } from "@/lib/actions/members";
import type { Profile } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MemberRow({
  member,
  adminName,
  canManage,
}: {
  member: Profile;
  adminName: string | null;
  canManage: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3 text-sm">
      <div className="flex-1">
        <p className="font-medium">{member.full_name}</p>
        <p className="text-muted-foreground">{member.email}</p>
      </div>
      <Badge variant={member.role === "member" ? "secondary" : "default"}>
        {member.role}
      </Badge>
      {adminName && <span className="text-muted-foreground">→ {adminName}</span>}
      {!member.is_active && <Badge variant="destructive">Inactive</Badge>}
      {canManage && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setMemberActive(member.id, !member.is_active)}
        >
          {member.is_active ? "Deactivate" : "Reactivate"}
        </Button>
      )}
    </div>
  );
}
