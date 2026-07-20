"use client";

import { deleteClientRecord } from "@/lib/actions/clients";
import type { Client } from "@/lib/types/database";
import { Button } from "@/components/ui/button";

export function ClientRow({ client }: { client: Client }) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3 text-sm">
      <div className="flex-1">
        <p className="font-medium">{client.name}</p>
        {client.contact_email && (
          <p className="text-muted-foreground">{client.contact_email}</p>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="text-red-600"
        onClick={async () => {
          const res = await deleteClientRecord(client.id);
          if (res.error) alert(res.error);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
