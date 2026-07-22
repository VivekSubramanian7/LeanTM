import { redirect } from "next/navigation";

export default function WorkflowsRedirectPage() {
  redirect("/settings/workflows");
}
