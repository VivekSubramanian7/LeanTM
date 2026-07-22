"use client";

import { addTeamMember, removeTeamMember, deleteTeam } from "@/lib/actions/teams";
import type { Profile, Team } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function TeamCard({
  team,
  members,
  candidates,
}: {
  team: Team;
  members: Profile[];
  candidates: Profile[]; // org profiles not yet on this team
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">{team.name}</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600"
          onClick={() => deleteTeam(team.id)}
        >
          Delete department
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between text-sm">
            <span>{m.full_name}</span>
            <Button variant="ghost" size="sm" onClick={() => removeTeamMember(team.id, m.id)}>
              Remove
            </Button>
          </div>
        ))}
        {candidates.length > 0 && (
          <select
            className="w-full rounded-md border p-2 text-sm"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) addTeamMember(team.id, e.target.value);
              e.target.value = "";
            }}
          >
            <option value="" disabled>Add a member…</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name}</option>
            ))}
          </select>
        )}
      </CardContent>
    </Card>
  );
}
